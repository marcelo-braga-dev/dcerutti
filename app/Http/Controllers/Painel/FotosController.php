<?php

namespace App\Http\Controllers\Painel;

use App\Enums\OrigemFoto;
use App\Enums\SituacaoFoto;
use App\Exceptions\ErroNegocio;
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
use Illuminate\Support\Str;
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
        $lista = $request->string('lista')->toString() === 'sugestoes' ? 'sugestoes' : 'todos';
        $limite = min(120, max(self::POR_VEZ, $request->integer('limite', self::POR_VEZ)));
        $pendente = fn ($q) => $q->where('situacao', SituacaoFoto::Pendente);
        // A lista: os ativos sem foto e quem tem sugestão esperando (mesmo inativo ou já com foto).
        $fila = fn () => Produto::query()
            ->where(fn ($q) => $lista === 'sugestoes' ? $q->whereHas('fotosCandidatas', $pendente) : $q->where(fn ($q) => $q->where('ativo', true)->whereDoesntHave('imagens'))->orWhereHas('fotosCandidatas', $pendente))
            ->when($marca, fn ($q) => $q->where('marcaId', $marca));
        $produtos = $fila()->with(self::relacoes())->withCount('imagens')->withExists(['fotosCandidatas as temSugestao' => $pendente])
            ->orderByDesc('temSugestao')->orderBy('imagens_count')->orderByDesc('ativo')->orderByDesc(self::estoque())->orderBy('id')->limit($limite)->get();
        $marcas = Marca::query()->whereIn('id', $fila()->select('marcaId'))->orderBy('nome')->get(['id', 'nome'])
            ->map(fn (Marca $m) => ['id' => $m->id, 'nome' => $m->nome])->all();

        return Inertia::render('Painel/Produtos/Fotos', [
            'resumo' => [
                'semFoto' => Produto::query()->where('ativo', true)->whereDoesntHave('imagens')->count(),
                'paraRevisar' => Produto::query()->whereHas('fotosCandidatas', $pendente)->count(),
                'naLista' => $fila()->count(),
                'semSugestao' => Produto::query()->where('ativo', true)->whereDoesntHave('imagens')->whereDoesntHave('fotosCandidatas', $pendente)->count(),
                'web' => ['disponivel' => $web->disponivel(), 'nome' => $web->nome(), 'hoje' => BuscaDeFotos::buscasNaWebHoje(), 'porDia' => (int) config('services.busca_imagens.por_dia')],
                'busca' => Cache::get(BuscarFotos::ANDAMENTO),
            ],
            'produtos' => $produtos->map(fn (Produto $p) => self::produto($p))->all(),
            'marcas' => $marcas,
            'filtros' => ['marca' => $marca, 'lista' => $lista, 'limite' => $limite],
        ]);
    }

    /**
     * Busca assistida: a foto que a pessoa achou na web, colada (Ctrl+V) ou arrastada no cartão, como arquivo ou endereço.
     * Por padrão entra direto no produto (uma foto basta) e tira as outras sugestões dele.
     */
    public function colar(Request $request, int $id, CandidatasDeFoto $candidatas): JsonResponse
    {
        $request->validate(['foto' => ['nullable', 'file', 'max:8192'], 'url' => ['nullable', 'string', 'max:20000']]);
        $p = Produto::query()->findOrFail($id);
        $url = trim((string) $request->input('url'));
        try {
            $conteudo = $request->hasFile('foto') ? (string) file_get_contents($request->file('foto')->getRealPath()) : ($url !== '' ? CandidatasDeFoto::baixarDoEndereco($url) : '');
        } catch (ErroNegocio $e) {
            return response()->json(['ok' => false, 'erro' => $e->getMessage()]);
        }
        if ($conteudo === '') {
            return response()->json(['ok' => false, 'erro' => 'Nada para colar: copie a imagem na busca e cole aqui.']);
        }
        if ($problema = CandidatasDeFoto::problema($conteudo)) {
            return response()->json(['ok' => false, 'erro' => $problema]);
        }
        $web = str_starts_with($url, 'http') ? $url : null;
        $c = $candidatas->guardar($p, $conteudo, [
            'origem' => OrigemFoto::Manual, 'fonte' => $web ? (string) preg_replace('/^www\./', '', (string) parse_url($web, PHP_URL_HOST)) : 'Colada no painel',
            'motivo' => 'escolhida na revisão', 'confianca' => 100, 'link' => $web,
        ]);
        if (! $c) {
            return response()->json(['ok' => false, 'erro' => 'Essa foto já foi sugerida (ou recusada) para este produto.']);
        }
        if (! $request->boolean('aprovar', true)) {
            return response()->json(['ok' => true, 'aprovada' => false, 'produto' => self::produto(Produto::query()->with(self::relacoes())->findOrFail($id))]);
        }
        $n = $candidatas->aprovar($p, [$c->id], $request->user()->id, 'Foto escolhida na web');

        return response()->json($n ? ['ok' => true, 'aprovada' => true] : ['ok' => false, 'erro' => 'O produto já tem o máximo de fotos.']);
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

    /**
     * Links da busca assistida: a busca de imagens já com marca e referência (e o código de barras), para achar a foto e
     * colar no cartão. Sem chave: quem busca é a pessoa, no navegador dela.
     *
     * @return list<array{rotulo: string, url: string}>
     */
    private static function buscas(Produto $p): array
    {
        $texto = BuscaNaWeb::consultas($p)[0] ?? $p->referencia;
        $nome = trim(Str::before($p->nome, ' - ').' '.($p->marca?->nome ?? ''));
        $ean = $p->variantes->pluck('ean')->first(fn ($e) => preg_match('/^\d{12,14}$/', (string) $e));

        return array_values(array_filter([
            ['rotulo' => 'Google Imagens', 'url' => 'https://www.google.com/search?tbm=isch&q='.rawurlencode($texto)],
            ['rotulo' => 'Bing', 'url' => 'https://www.bing.com/images/search?q='.rawurlencode($texto)],
            ['rotulo' => 'Mercado Livre', 'url' => 'https://lista.mercadolivre.com.br/'.rawurlencode(Str::slug($nome ?: $texto))],
            $ean ? ['rotulo' => 'Código de barras', 'url' => 'https://www.google.com/search?tbm=isch&q='.rawurlencode($ean)] : null,
            ['rotulo' => 'Pelo nome', 'url' => 'https://www.google.com/search?tbm=isch&q='.rawurlencode(trim($nome.' '.$p->cor))],
        ]));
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
            'buscas' => self::buscas($p),
            'candidatas' => $p->fotosCandidatas->map(fn (FotoCandidata $c) => [
                'id' => $c->id, 'miniatura' => "/painel/produtos/fotos/arquivo/{$c->id}/mini", 'grande' => "/painel/produtos/fotos/arquivo/{$c->id}/grande",
                'origem' => $c->origem->value, 'origemRotulo' => $c->origem->rotulo(), 'fonte' => $c->fonte, 'motivo' => $c->motivo, 'confianca' => $c->confianca,
                'largura' => $c->largura, 'altura' => $c->altura, 'titulo' => $c->titulo, 'link' => $c->link,
            ])->values()->all(),
        ];
    }
}
