<?php

namespace App\Http\Controllers\Painel;

use App\Http\Controllers\Controller;
use App\Models\Pagamento;
use App\Models\PedidoItem;
use App\Models\User;
use App\Models\Venda;
use App\Queries\Equipe as EquipeQ;
use App\Queries\Relatorios;
use App\Services\Equipe;
use App\Support\Canal;
use App\Support\Datas;
use App\Support\Escopo;
use App\Support\Periodo;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Vendas do mês (src/app/(painel)/painel/vendas e src/server/consultas/vendas.ts). */
class VendaController extends Controller
{
    public function index(Request $request, EquipeQ $equipeQ): Response
    {
        /** @var User $u */
        $u = $request->user();
        $atual = Datas::mes();
        // Histórico de vendas (docs/31): dia, mês (padrão), ano ou intervalo.
        $per = Periodo::doRequest($request);
        $canal = Canal::doRequest($request);
        $mes = $per['mes'] ?? $atual;
        $vendedores = $u->ehGestor() ? User::query()->where('papel', 'vendedor')->orderByDesc('ativo')->orderBy('name')->get(['id', 'name', 'ativo']) : collect();
        $vendedor = $vendedores->firstWhere('id', $request->query('vendedor'));
        [$de, $ate] = $per['intervalo'];
        $doMes = fn () => Canal::vendas(Escopo::vendedor(Venda::query(), $u), $canal)->where('data', '>=', $de)->where('data', '<', $ate);
        $vendas = $doMes()->when($vendedor, fn ($q) => $q->where('vendedorId', $vendedor->id))
            ->with(['cliente:id,nome', 'pedido:id,codigo,origem,tipo', 'vendedor:id,name'])->orderByDesc('data')->get();
        $porVendedor = $u->ehGestor() ? $doMes()->selectRaw('vendedorId, sum(valor) as total, count(*) as n')->groupBy('vendedorId')->get()->keyBy('vendedorId') : collect();

        // Resumos do mês (docs/31): série por dia, meta, peças, formas de pagamento e origem. Nada de custo ou lucro aqui.
        $quem = $vendedor?->id ?? ($u->ehGestor() ? null : $u->id);
        $semLucro = fn (array $l) => array_map(fn ($d) => ['dia' => $d['dia'], 'valor' => $d['valor'], 'lucro' => 0], $l);
        $idsMeta = $quem ? [$quem] : User::query()->where('papel', 'vendedor')->where('ativo', true)->pluck('id')->all();
        $pedidoIds = $vendas->pluck('pedidoId')->filter()->unique()->values()->all();
        $pecas = $pedidoIds ? (int) PedidoItem::query()->whereIn('pedidoId', $pedidoIds)->where('situacao', 'vendido')->sum('quantidade') : 0;
        $formas = $pedidoIds ? Pagamento::query()->whereIn('pedidoId', $pedidoIds)->selectRaw('forma, sum(valor) as total, count(*) as n')->groupBy('forma')->get()
            ->map(fn ($f) => ['forma' => $f->forma->value ?? $f->forma, 'total' => (float) $f->total, 'n' => (int) $f->n])->sortByDesc('total')->values()->all() : [];

        return Inertia::render('Painel/Vendas/Index', [
            'mes' => $mes, 'atual' => $atual,
            'vendas' => $vendas->map(fn (Venda $v) => [
                'id' => $v->id, 'data' => $v->data->toIso8601String(), 'valor' => (float) $v->valor, 'observacao' => $v->observacao, 'pedidoId' => $v->pedidoId,
                'cliente' => $v->cliente ? ['id' => $v->cliente->id, 'nome' => $v->cliente->nome] : null,
                'pedido' => $v->pedido ? ['id' => $v->pedido->id, 'codigo' => $v->pedido->codigo, 'origem' => $v->pedido->origem->value, 'tipo' => $v->pedido->tipo->value] : null,
                'vendedor' => ['id' => $v->vendedor->id, 'nome' => $v->vendedor->name],
            ])->all(),
            'vendedores' => $vendedores->filter(fn ($v) => $v->ativo || isset($porVendedor[$v->id]))
                ->map(fn ($v) => ['id' => $v->id, 'nome' => $v->name, 'total' => (float) ($porVendedor[$v->id]->total ?? 0), 'n' => (int) ($porVendedor[$v->id]->n ?? 0)])->values()->all(),
            'vendedor' => $vendedor ? ['id' => $vendedor->id, 'nome' => $vendedor->name] : null,
            'periodo' => Periodo::paraTela($per), 'canal' => $canal,
            // Gráfico contra o mês anterior e a meta só fazem sentido no mês.
            'serie' => $per['tipo'] === 'mes' ? ['atual' => $semLucro(Relatorios::serieDoMes($mes, $quem, $canal)), 'anterior' => $semLucro(Relatorios::serieDoMes(Datas::somarMeses($mes, -1), $quem, $canal))] : null,
            'meta' => $per['tipo'] === 'mes' ? array_sum($equipeQ->metasDoMes($idsMeta, $mes)) : 0,
            'pecas' => $pecas,
            'formas' => $formas,
        ]);
    }

    /** Só venda manual (sem pedido); a de pedido se desfaz pelo pedido. */
    public function destroy(Request $request, string $id, Equipe $equipe): RedirectResponse
    {
        $v = Venda::query()->find($id);
        if (! $v || ! Escopo::podeAcessar($request->user(), $v->vendedorId)) {
            $this->falhar('Venda não encontrada.');
        }
        if ($v->pedidoId) {
            $this->falhar('Venda de pedido não se exclui por aqui.');
        }
        $v->delete();
        $equipe->registrar($request->user()->id, 'venda_excluida', ['clienteId' => $v->clienteId, 'valor' => $v->valor, 'descricao' => $v->observacao]);

        return back()->with('sucesso', 'Venda excluída.');
    }
}
