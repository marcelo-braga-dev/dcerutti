<?php

namespace App\Http\Controllers\Painel;

use App\Http\Controllers\Controller;
use App\Models\Atendimento;
use App\Models\AtividadeEquipe;
use App\Models\Pedido;
use App\Models\RodizioEncaminhamento;
use App\Models\RodizioVendedor;
use App\Models\Venda;
use App\Services\Config;
use App\Services\Rodizio;
use App\Support\Datas;
use App\Support\Periodo;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Rodízio de clientes (docs/31), só o gestor: a fila (quem recebe a próxima), as regras (ligar, tirar da fila, pausar,
 * passar a vez) e o desempenho de cada vendedora com as clientes que recebeu: contato, tempo até o primeiro contato,
 * pedidos, compras, conversão e valor vendido.
 */
class RodizioController extends Controller
{
    public function index(Request $request, Rodizio $rodizio, Config $config): Response
    {
        $per = Periodo::doRequest($request);
        [$de, $ate] = $per['intervalo'];
        $fila = $rodizio->fila();
        $encs = RodizioEncaminhamento::query()->where('criadoEm', '>=', $de)->where('criadoEm', '<', $ate)->with('vendedor:id,name')->orderByDesc('criadoEm')->limit(2000)->get();

        // O que aconteceu com cada cliente depois de chegar (por cliente ou pelo atendimento, para quem ainda não tem ficha).
        $clientes = $encs->pluck('clienteId')->filter()->unique()->values();
        $primeiroContato = AtividadeEquipe::query()->whereIn('clienteId', $clientes)->where('criadoEm', '>=', $de)
            ->whereNotIn('tipo', ['login', 'cliente_cadastrado'])->selectRaw('clienteId, usuarioId, min(criadoEm) as em')->groupBy('clienteId', 'usuarioId')->get();
        $atendidos = Atendimento::query()->whereIn('id', $encs->pluck('atendimentoId')->filter())->whereNotNull('primeiroContatoEm')->pluck('primeiroContatoEm', 'id');
        $pedidos = Pedido::query()->whereIn('clienteId', $clientes)->where('criadoEm', '>=', $de)->selectRaw('clienteId, min(criadoEm) as em')->groupBy('clienteId')->pluck('em', 'clienteId');
        $vendas = Venda::query()->whereIn('clienteId', $clientes)->where('data', '>=', $de)->selectRaw('clienteId, min(data) as em, sum(valor) as total')->groupBy('clienteId')->get()->keyBy('clienteId');

        $linhas = $encs->map(function (RodizioEncaminhamento $e) use ($primeiroContato, $atendidos, $pedidos, $vendas) {
            $contato = $primeiroContato->first(fn ($x) => $x->clienteId === $e->clienteId && $x->usuarioId === $e->vendedorId && $x->em >= $e->criadoEm->format('Y-m-d H:i:s.v'))?->em
                ?? ($e->atendimentoId ? $atendidos[$e->atendimentoId] ?? null : null);
            $contatoEm = $contato ? CarbonImmutable::parse($contato) : null;
            $venda = $e->clienteId ? $vendas->get($e->clienteId) : null;
            $comprou = $venda && $venda->em >= $e->criadoEm->format('Y-m-d H:i:s.v');

            return [
                'id' => $e->id, 'criadoEm' => $e->criadoEm->toIso8601String(), 'nome' => $e->nome, 'clienteId' => $e->clienteId, 'atendimentoId' => $e->atendimentoId,
                'origem' => $e->origem, 'motivo' => $e->motivo, 'vendedor' => ['id' => $e->vendedorId, 'nome' => $e->vendedor?->name],
                'contatoEm' => $contatoEm?->toIso8601String(), 'minutosAteContato' => $contatoEm ? max(0, (int) round($e->criadoEm->diffInMinutes($contatoEm))) : null,
                'pedido' => $e->clienteId && isset($pedidos[$e->clienteId]) && $pedidos[$e->clienteId] >= $e->criadoEm->format('Y-m-d H:i:s.v'),
                'comprou' => (bool) $comprou, 'valor' => $comprou ? (float) $venda->total : 0,
            ];
        });

        $porVendedor = $linhas->groupBy('vendedor.id')->map(function ($l, $id) {
            $tempos = $l->pluck('minutosAteContato')->filter(fn ($m) => $m !== null)->sort()->values();

            return [
                'id' => $id, 'nome' => $l->first()['vendedor']['nome'], 'recebidos' => $l->count(), 'peloRodizio' => $l->where('motivo', 'rodizio')->count(),
                'contatados' => $tempos->count(), 'comPedido' => $l->where('pedido', true)->count(), 'compraram' => $l->where('comprou', true)->count(),
                'valor' => round($l->sum('valor'), 2), 'medianaMinutos' => $tempos->count() ? $tempos[(int) floor(($tempos->count() - 1) / 2)] : null,
            ];
        })->sortByDesc('recebidos')->values();

        return Inertia::render('Painel/Rodizio', [
            'periodo' => Periodo::paraTela($per),
            'ligado' => $rodizio->ligado(),
            'fila' => $fila->map(fn (RodizioVendedor $r, $i) => [
                'id' => $r->vendedorId, 'nome' => $r->vendedor?->name, 'ativo' => (bool) $r->vendedor?->ativo, 'participa' => $r->participa,
                'pausadoAte' => $r->pausadoAte?->toIso8601String(), 'ultimoEm' => $r->ultimoEm?->toIso8601String(), 'recebidos' => $r->recebidos, 'podeReceber' => $rodizio->podeReceber($r),
            ])->values(),
            'porVendedor' => $porVendedor,
            'encaminhamentos' => $linhas->take(200)->values(),
            'totais' => [
                'recebidos' => $linhas->count(), 'peloRodizio' => $linhas->where('motivo', 'rodizio')->count(), 'contatados' => $linhas->whereNotNull('contatoEm')->count(),
                'comPedido' => $linhas->where('pedido', true)->count(), 'compraram' => $linhas->where('comprou', true)->count(), 'valor' => round($linhas->sum('valor'), 2),
                'semContato24h' => $linhas->whereNull('contatoEm')->filter(fn ($x) => strtotime($x['criadoEm']) < time() - 86400)->count(),
            ],
            'motivos' => Rodizio::MOTIVOS, 'origens' => Rodizio::ORIGENS,
        ]);
    }

    public function configurar(Request $request, Config $config): RedirectResponse
    {
        $config->salvar(['rodizio' => ['ligado' => $request->boolean('ligado')]]);

        return back()->with('sucesso', $request->boolean('ligado') ? 'Rodízio ligado.' : 'Rodízio desligado: as clientes novas vão para a vendedora padrão.');
    }

    public function vendedor(Request $request, string $id, Rodizio $rodizio): RedirectResponse
    {
        $rodizio->sincronizar();
        $r = RodizioVendedor::query()->findOrFail($id);
        $d = $request->validate(['participa' => ['nullable', 'boolean'], 'pausadoAte' => ['nullable', 'date_format:Y-m-d'], 'pausar' => ['nullable', 'boolean']]);
        if ($request->has('participa')) {
            $r->update(['participa' => $request->boolean('participa')]);
        }
        if ($request->has('pausar')) {
            $r->update(['pausadoAte' => $request->boolean('pausar') && ! empty($d['pausadoAte']) ? Datas::inicioDoDia($d['pausadoAte'])->addDay() : null]);
        }

        return back()->with('sucesso', 'Rodízio atualizado.');
    }

    public function passar(string $id, Rodizio $rodizio): RedirectResponse
    {
        $rodizio->passarAVez($id);

        return back()->with('sucesso', 'Vez passada: ela foi para o fim da fila.');
    }
}
