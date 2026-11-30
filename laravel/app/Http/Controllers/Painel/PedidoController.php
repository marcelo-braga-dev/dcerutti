<?php

namespace App\Http\Controllers\Painel;

use App\Http\Controllers\Controller;
use App\Models\Cliente;
use App\Models\Pedido;
use App\Models\PedidoItem;
use App\Models\User;
use App\Services\Config;
use App\Support\Canal;
use App\Support\Escopo;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Pedidos da equipe (src/app/(painel)/painel/pedidos e src/server/consultas/pedidos.ts). */
class PedidoController extends Controller
{
    public const POR_PAGINA = 50;

    private const STATUS = ['pendente', 'confirmado', 'cancelado', 'todos'];

    public function index(Request $request, Config $config): Response
    {
        /** @var User $u */
        $u = $request->user();
        $status = in_array($request->query('status'), self::STATUS, true) ? $request->query('status') : 'pendente';
        $q = trim((string) $request->query('q'));
        $pagina = min(50, max(1, (int) $request->query('pagina', 1)));
        $cliente = $this->clienteDoFiltro($u, $request->query('cliente'));
        $vendedores = $u->ehGestor() ? User::query()->where('papel', 'vendedor')->orderByDesc('ativo')->orderBy('name')->get(['id', 'name', 'ativo']) : collect();
        $vendedor = $u->ehGestor() ? $vendedores->firstWhere('id', $request->query('vendedor')) : null;

        $canal = Canal::doRequest($request);
        $filtros = fn () => Canal::pedidos(Escopo::vendedor(Pedido::query(), $u), $canal)
            ->when($vendedor, fn ($x) => $x->where('vendedorId', $vendedor->id))
            ->when($cliente, fn ($x) => $x->where('clienteId', $cliente->id))
            ->when($q !== '', fn ($x) => $x->where(fn ($y) => $y->where('codigo', 'like', "%{$q}%")->orWhere('nomeCliente', 'like', "%{$q}%")));
        $lista = $filtros()->when($status !== 'todos', fn ($x) => $x->where('status', $status));
        $total = (clone $lista)->count();
        $pedidos = $lista->with(['vendedor:id,name', 'itens:id,pedidoId,produtoId,imagem,nome,quantidade,situacao,precoUnitario,descontoCupom'])
            ->orderByDesc('criadoEm')->limit(self::POR_PAGINA * $pagina)->get();
        PedidoItem::trocarPelaFotoAtual($pedidos->flatMap->itens);
        $contagens = $filtros()->selectRaw('status, count(*) as n')->groupBy('status')->pluck('n', 'status');

        return Inertia::render('Painel/Pedidos/Index', [
            'pedidos' => $pedidos->map(fn (Pedido $p) => self::resumo($p))->all(),
            'contagens' => ['pendente' => (int) ($contagens['pendente'] ?? 0), 'confirmado' => (int) ($contagens['confirmado'] ?? 0), 'cancelado' => (int) ($contagens['cancelado'] ?? 0)],
            'total' => $total,
            'filtros' => ['status' => $status, 'q' => $q ?: null, 'vendedor' => $vendedor?->id, 'cliente' => $cliente?->id, 'pagina' => $pagina, 'canal' => $canal],
            'cliente' => $cliente ? ['id' => $cliente->id, 'nome' => $cliente->nome] : null,
            'vendedores' => $vendedores->where('ativo', true)->map(fn ($v) => ['id' => $v->id, 'nome' => $v->name])->values()->all(),
            'diasExpiracao' => (int) $config->get('diasExpiracao'),
        ]);
    }

    /**
     * Quadro (kanban) dos pedidos: todos os em aberto, e os confirmados e cancelados dos últimos 7 dias. A coluna de cada
     * cartão sai do status, do tipo e da situação do pagamento (resources/js/lib/etapa-pedido.ts).
     */
    public function quadro(Request $request, Config $config): Response
    {
        /** @var User $u */
        $u = $request->user();
        $vendedores = $u->ehGestor() ? User::query()->where('papel', 'vendedor')->where('ativo', true)->orderBy('name')->get(['id', 'name']) : collect();
        $vendedor = $u->ehGestor() ? $vendedores->firstWhere('id', $request->query('vendedor')) : null;
        $base = fn () => Escopo::vendedor(Pedido::query(), $u)->when($vendedor, fn ($x) => $x->where('vendedorId', $vendedor->id))
            ->with(['vendedor:id,name', 'itens:id,pedidoId,produtoId,imagem,nome,quantidade,situacao,precoUnitario,descontoCupom']);
        $semana = now()->subDays(7);
        // Envio (docs/31): toda compra confirmada que ainda não chegou à cliente fica em A enviar ou Enviado, de qualquer data.
        $comEnvio = fn ($x) => $x->where('tipo', 'compra')->where('origem', '<>', 'balcao');
        $pedidos = $base()->where('status', 'pendente')->orderBy('criadoEm')->limit(300)->get()
            ->concat($base()->where('status', 'confirmado')->where($comEnvio)->where('entregaSituacao', '<>', 'entregue')->orderBy('confirmadoEm')->limit(200)->get())
            ->concat($base()->where('status', 'confirmado')->where('confirmadoEm', '>=', $semana)
                ->where(fn ($x) => $x->where('entregaSituacao', 'entregue')->orWhere('tipo', 'condicional')->orWhere('origem', 'balcao'))->orderByDesc('confirmadoEm')->limit(60)->get())
            ->concat($base()->where('status', 'cancelado')->where('canceladoEm', '>=', $semana)->orderByDesc('canceladoEm')->limit(60)->get());
        PedidoItem::trocarPelaFotoAtual($pedidos->flatMap->itens);

        return Inertia::render('Painel/Pedidos/Quadro', [
            'pedidos' => $pedidos->map(fn (Pedido $p) => self::resumo($p))->values()->all(),
            'vendedores' => $vendedores->map(fn ($v) => ['id' => $v->id, 'nome' => $v->name])->values()->all(),
            'filtros' => ['vendedor' => $vendedor?->id],
            'diasExpiracao' => (int) $config->get('diasExpiracao'),
        ]);
    }

    private function clienteDoFiltro(User $u, ?string $id): ?Cliente
    {
        if (! $id) {
            return null;
        }
        $c = Cliente::query()->find($id, ['id', 'nome', 'vendedorId']);

        return $c && Escopo::podeAcessar($u, $c->vendedorId) ? $c : null;
    }

    /** @return array<string, mixed> */
    public static function resumo(Pedido $p): array
    {
        return [
            'id' => $p->id, 'codigo' => $p->codigo, 'tipo' => $p->tipo->value, 'status' => $p->status->value, 'origem' => $p->origem->value,
            'nomeCliente' => $p->nomeCliente, 'telefoneCliente' => $p->telefoneCliente, 'criadoEm' => $p->criadoEm?->toIso8601String(),
            'total' => (float) $p->total, 'frete' => $p->frete === null ? null : (float) $p->frete, 'descontoCupom' => (float) $p->descontoCupom,
            'codigoCupom' => $p->codigoCupom, 'freteCupom' => $p->freteCupom, 'pagamentoSituacao' => $p->pagamentoSituacao->value, 'entregaSituacao' => $p->entregaSituacao->value,
            'motivoCancelamento' => $p->motivoCancelamento, 'vendedor' => ['id' => $p->vendedor?->id, 'nome' => $p->vendedor?->name],
            'itens' => $p->itens->map(fn ($i) => [
                'id' => $i->id, 'imagem' => $i->imagem, 'nome' => $i->nome, 'quantidade' => $i->quantidade, 'situacao' => $i->situacao->value,
                'precoUnitario' => (float) $i->precoUnitario, 'descontoCupom' => (float) $i->descontoCupom,
            ])->all(),
        ];
    }
}
