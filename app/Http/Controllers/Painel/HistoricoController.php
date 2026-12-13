<?php

namespace App\Http\Controllers\Painel;

use App\Enums\AreaAlteracao;
use App\Http\Controllers\Controller;
use App\Models\Alteracao;
use App\Models\Produto;
use App\Models\User;
use App\Support\Periodo;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Histórico de alterações do catálogo, para conferência (gerente e gestor; custo e configurações, só o gestor). */
class HistoricoController extends Controller
{
    private const POR_PAGINA = 50;

    public function __invoke(Request $request): Response
    {
        $areas = array_values(array_filter(AreaAlteracao::cases(), fn (AreaAlteracao $a) => ! $a->soGestor() || $request->user()->ehGestor()));
        $area = AreaAlteracao::tryFrom((string) $request->query('area'));
        $area = in_array($area, $areas, true) ? $area : null;
        $pagina = min(40, max(1, (int) $request->query('pagina', 1)));
        $periodo = Periodo::doRequest($request, true);
        $q = mb_substr(trim((string) $request->query('q')), 0, 60);
        $pessoa = (string) $request->query('pessoa');
        $produtoId = (int) $request->query('produto');

        $base = Alteracao::query()->whereIn('area', array_column($areas, 'value'))
            ->when($periodo['intervalo'], fn ($x, $i) => $x->where('criadoEm', '>=', $i[0])->where('criadoEm', '<', $i[1]))
            ->when($q !== '', fn ($x) => $x->where(fn ($y) => $y->where('titulo', 'like', '%'.addcslashes($q, '%_\\').'%')->orWhere('detalhe', 'like', '%'.addcslashes($q, '%_\\').'%')))
            ->when($pessoa !== '', fn ($x) => $x->where('usuarioId', $pessoa))
            ->when($produtoId, fn ($x) => $x->where('produtoId', $produtoId));
        $contagem = (clone $base)->groupBy('area')->selectRaw('area, count(*) n')->toBase()->pluck('n', 'area');
        $linhas = (clone $base)->when($area, fn ($x) => $x->where('area', $area))->orderByDesc('criadoEm')->orderByDesc('id')->limit(self::POR_PAGINA * $pagina)->get();
        $existem = Produto::query()->whereIn('id', $linhas->pluck('produtoId')->filter()->unique())->pluck('id')->flip();

        return Inertia::render('Painel/Historico', [
            'linhas' => $linhas->map(fn (Alteracao $a) => [
                'id' => $a->id, 'area' => $a->area->value, 'areaNome' => $a->area->rotulo(), 'acao' => $a->acao, 'titulo' => $a->titulo, 'campos' => $a->campos, 'detalhe' => $a->detalhe,
                'produtoId' => isset($existem[$a->produtoId]) ? $a->produtoId : null, 'quem' => $a->quem, 'em' => $a->criadoEm->toIso8601String(),
            ])->all(),
            'total' => (int) ($area ? ($contagem[$area->value] ?? 0) : $contagem->sum()), 'pagina' => $pagina, 'limite' => self::POR_PAGINA * 40,
            'areas' => array_map(fn (AreaAlteracao $a) => ['valor' => $a->value, 'nome' => $a->rotulo(), 'n' => (int) ($contagem[$a->value] ?? 0)], $areas),
            'periodo' => Periodo::paraTela($periodo),
            'pessoas' => User::query()->whereIn('id', Alteracao::query()->whereNotNull('usuarioId')->distinct()->select('usuarioId'))->orderBy('name')->get(['id', 'name'])->map(fn ($u) => ['id' => $u->id, 'nome' => $u->name])->all(),
            'filtros' => [
                'area' => $area?->value, 'q' => $q ?: null, 'pessoa' => $pessoa ?: null,
                'produto' => $produtoId ? ['id' => $produtoId, 'nome' => Produto::query()->whereKey($produtoId)->value('nome') ?? 'Peça excluída'] : null,
            ],
        ]);
    }
}
