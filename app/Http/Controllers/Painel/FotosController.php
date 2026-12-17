<?php

namespace App\Http\Controllers\Painel;

use App\Enums\SituacaoFoto;
use App\Http\Controllers\Controller;
use App\Jobs\BuscarFotos;
use App\Models\FotoCandidata;
use App\Models\Marca;
use App\Models\Produto;
use App\Models\Variante;
use App\Services\Fotos\BuscaDeFotos;
use App\Services\Fotos\BuscaNaWeb;
use App\Services\Fotos\CandidatasDeFoto;
use App\Services\Fotos\FotosEnviadas;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

/**
 * Fotos dos produtos (docs/34): a fila de fotos sugeridas para aprovar ou recusar, a busca (de todos os sem foto ou de
 * um produto, com outro texto) e o envio em lote da pasta de fotos do fornecedor.
 */
class FotosController extends Controller
{
    /** Produtos por vez na revisão. */
    private const POR_VEZ = 12;

    public function index(Request $request, BuscaNaWeb $web): Response
    {
        $marca = $request->integer('marca') ?: null;
        $limite = min(120, max(self::POR_VEZ, $request->integer('limite', self::POR_VEZ)));
        $fila = fn () => Produto::query()->whereHas('fotosCandidatas', fn ($q) => $q->where('situacao', SituacaoFoto::Pendente))->when($marca, fn ($q) => $q->where('marcaId', $marca));
        $produtos = $fila()->with(self::relacoes())->withCount('imagens')
            ->orderBy('imagens_count')->orderByDesc('ativo')->orderByDesc(self::estoque())->orderBy('id')->limit($limite)->get();
        $marcas = Marca::query()->whereHas('produtos.fotosCandidatas', fn ($q) => $q->where('situacao', SituacaoFoto::Pendente))->orderBy('nome')->get(['id', 'nome'])
            ->map(fn (Marca $m) => ['id' => $m->id, 'nome' => $m->nome])->all();

        return Inertia::render('Painel/Produtos/Fotos', [
            'resumo' => [
                'semFoto' => Produto::query()->where('ativo', true)->whereDoesntHave('imagens')->count(),
                'paraRevisar' => $fila()->count(),
                'semSugestao' => Produto::query()->where('ativo', true)->whereDoesntHave('imagens')->whereDoesntHave('fotosCandidatas', fn ($q) => $q->where('situacao', SituacaoFoto::Pendente))->count(),
                'web' => ['disponivel' => $web->disponivel(), 'nome' => $web->nome(), 'hoje' => BuscaDeFotos::buscasNaWebHoje(), 'porDia' => (int) config('services.busca_imagens.por_dia')],
                'busca' => Cache::get(BuscarFotos::ANDAMENTO),
            ],
            'produtos' => $produtos->map(fn (Produto $p) => self::produto($p))->all(),
            'marcas' => $marcas,
            'filtros' => ['marca' => $marca, 'limite' => $limite],
        ]);
    }

    /** A foto sugerida, inteira ou a miniatura de 400 px. */
    public function arquivo(int $id, string $tamanho): BinaryFileResponse
    {
        $c = FotoCandidata::query()->findOrFail($id);
        $caminho = CandidatasDeFoto::caminho($c, $tamanho === 'mini');
        abort_unless($caminho && is_file($caminho), 404);

        return response()->file($caminho, ['Cache-Control' => 'private, max-age=86400']);
    }

    public function aprovar(Request $request, int $id, CandidatasDeFoto $candidatas): JsonResponse
    {
        $ids = $this->ids($request);
        $p = Produto::query()->findOrFail($id);
        $n = $candidatas->aprovar($p, $ids, $request->user()->id, recusarOutras: ! $request->boolean('manterOutras'));

        return response()->json($n ? ['ok' => true, 'aprovadas' => $n] : ['ok' => false, 'erro' => 'Essas fotos não estão mais na revisão.']);
    }

    /** Várias de uma vez: a escolhida de cada produto da tela. */
    public function aprovarVarios(Request $request, CandidatasDeFoto $candidatas): JsonResponse
    {
        $itens = collect((array) $request->input('itens'))->filter(fn ($i) => is_array($i) && is_numeric($i['produtoId'] ?? null))->take(120);
        $n = 0;
        foreach ($itens as $i) {
            $p = Produto::query()->find((int) $i['produtoId']);
            $ids = array_values(array_filter(array_map('intval', (array) ($i['ids'] ?? []))));
            if ($p && $ids) {
                $n += $candidatas->aprovar($p, $ids, $request->user()->id) ? 1 : 0;
            }
        }

        return response()->json(['ok' => true, 'produtos' => $n]);
    }

    public function recusar(Request $request, int $id, CandidatasDeFoto $candidatas): JsonResponse
    {
        $p = Produto::query()->findOrFail($id);
        $ids = $request->has('ids') ? $this->ids($request) : null;

        return response()->json(['ok' => true, 'recusadas' => $candidatas->recusar($p, $ids, $request->user()->id)]);
    }

    /** Busca agora para um produto: na loja da marca e na web, ou só na web com o texto dado. */
    public function buscar(Request $request, int $id, BuscaDeFotos $busca, BuscaNaWeb $web): JsonResponse
    {
        $consulta = trim($request->string('consulta')->limit(200, '')->toString()) ?: null;
        if ($consulta && ! $web->disponivel()) {
            return response()->json(['ok' => false, 'erro' => 'A busca na web não está ligada: falta a chave do serviço de imagens.']);
        }
        $p = Produto::query()->findOrFail($id);
        $r = $busca->buscar($p, true, $consulta, aprovarExatas: false, usuarioId: $request->user()->id);
        $p = Produto::query()->with(self::relacoes())->withCount('imagens')->findOrFail($id);
        $erro = $r['erro'] ?? ($r['sugeridas'] ? null : 'Nada novo encontrado'.($web->disponivel() ? '. Tente outro texto.' : ' (a busca na web não está ligada).'));

        return response()->json(['ok' => ! $erro, 'erro' => $erro, 'produto' => self::produto($p)]);
    }

    /** Busca na fila para todos os sem foto (o andamento aparece na página). */
    public function buscarTodos(): JsonResponse
    {
        if (Cache::has(BuscarFotos::ANDAMENTO)) {
            return response()->json(['ok' => false, 'erro' => 'Já há uma busca em andamento.']);
        }
        Cache::put(BuscarFotos::ANDAMENTO, ['feitos' => 0, 'total' => BuscaDeFotos::semFotoParaBuscar()->count(), 'sugeridas' => 0, 'aprovadas' => 0], 3600);
        BuscarFotos::dispatch();

        return response()->json(['ok' => true]);
    }

    /** Uma foto do envio em lote: acha o produto pelo caminho (ou pela referência digitada) e grava. */
    public function enviar(Request $request, FotosEnviadas $enviadas): JsonResponse
    {
        $request->validate([
            'foto' => ['required', 'file', 'max:8192'],
            'caminho' => ['required', 'string', 'max:500'],
            'referencia' => ['nullable', 'string', 'max:60'],
        ]);
        $produto = null;
        if ($ref = trim((string) $request->input('referencia'))) {
            $produto = $enviadas->identificar($ref);
            if (! $produto) {
                return response()->json(['ok' => false, 'motivo' => "Nenhum produto com \"{$ref}\""]);
            }
        }

        return response()->json($enviadas->receber((string) file_get_contents($request->file('foto')->getRealPath()), $request->string('caminho')->toString(), $produto, $request->boolean('aprovar'), $request->user()->id));
    }

    /** @return list<int> */
    private function ids(Request $request): array
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', (array) $request->input('ids')))));
        if (! $ids) {
            $this->falhar('Escolha ao menos uma foto.');
        }

        return $ids;
    }

    /** @return array<string|int, mixed> */
    private static function relacoes(): array
    {
        return [
            'marca:id,nome', 'variantes:id,produtoId,tamanho,estoque,ean,ordem', 'imagens' => fn ($q) => $q->orderBy('ordem'),
            'fotosCandidatas' => fn ($q) => $q->where('situacao', SituacaoFoto::Pendente)->orderByDesc('confianca')->orderBy('id'),
        ];
    }

    private static function estoque(): Builder
    {
        return Variante::query()->selectRaw('coalesce(sum(estoque), 0)')->whereColumn('variante.produtoId', 'produto.id');
    }

    /** @return array<string, mixed> */
    private static function produto(Produto $p): array
    {
        return [
            'id' => $p->id, 'referencia' => $p->referencia, 'nome' => $p->nome, 'cor' => $p->cor, 'marca' => $p->marca?->nome, 'ativo' => $p->ativo,
            'estoque' => (int) $p->variantes->sum(fn ($v) => max(0, $v->estoque)),
            'tamanhos' => $p->variantes->sortBy('ordem')->pluck('tamanho')->implode(' · '),
            'eans' => $p->variantes->pluck('ean')->filter()->unique()->take(3)->values()->all(),
            'fotos' => $p->imagens->pluck('url')->take(4)->values()->all(),
            'consulta' => BuscaNaWeb::consultas($p)[0] ?? $p->referencia,
            'candidatas' => $p->fotosCandidatas->map(fn (FotoCandidata $c) => [
                'id' => $c->id, 'miniatura' => "/painel/produtos/fotos/arquivo/{$c->id}/mini", 'grande' => "/painel/produtos/fotos/arquivo/{$c->id}/grande",
                'origem' => $c->origem->value, 'origemRotulo' => $c->origem->rotulo(), 'fonte' => $c->fonte, 'motivo' => $c->motivo, 'confianca' => $c->confianca,
                'largura' => $c->largura, 'altura' => $c->altura, 'titulo' => $c->titulo, 'link' => $c->link,
            ])->values()->all(),
        ];
    }
}
