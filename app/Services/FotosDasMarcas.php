<?php

namespace App\Services;

use App\Models\Produto;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/**
 * Busca fotos para os produtos sem foto nas lojas on-line das marcas (docs/25, "Fotos das marcas"). Exata é a foto da
 * mesma peça na mesma cor: achada pelo EAN, pela referência inteira ou pelo mesmo modelo com o mesmo nome de cor.
 * Aproximada (só com $aproximadas) é a do mesmo modelo em outra cor, na loja da marca ou num produto do site que já tem
 * foto: serve de vitrine, mas a cor pode não ser a da peça, e o relatório pede para conferir. Produto com foto não muda.
 */
class FotosDasMarcas
{
    /** Fotos por produto, no máximo. */
    private const LIMITE = 6;

    /** Lojas VTEX: a busca por EAN e por referência é pública. `modelo` tira da nossa referência o código do modelo. */
    private const VTEX = [
        'hering' => ['lojas' => ['https://www.hering.com.br', 'https://www.outletespacociahering.com.br'], 'modelo' => 'hering'],
        'ohboy' => ['lojas' => ['https://www.ohboy.com.br'], 'modelo' => 'ohboy'],
        'elian' => ['lojas' => ['https://www.elian.com.br'], 'modelo' => 'elian'],
    ];

    /** Lojas Shopify: o catálogo inteiro é público em /products.json, e a nossa referência está nos tags. */
    private const SHOPIFY = ['acostamento' => 'https://www.acostamento.com.br'];

    /** Marca do site (sem acento, minúscula) → loja. */
    private const MARCAS = [
        'hering' => 'hering', 'hering sports' => 'hering', 'hering intimates' => 'hering', 'hering calcados' => 'hering', 'hering kids' => 'hering',
        'oh, boy!' => 'ohboy', 'elian' => 'elian', 'acostamento' => 'acostamento',
    ];

    /** @var array<string, array<string, list<array<string, mixed>>>> catálogo Shopify por loja, indexado pelo código */
    private array $shopify = [];

    /** @var ?Collection<int, Produto> os produtos com foto, lidos uma vez por rodada */
    private ?Collection $comFoto = null;

    public function __construct(private Arquivos $arquivos, private Catalogo $catalogo) {}

    /**
     * @param  ?list<int>  $ids  só estes produtos (sem foto); null = todos os sem foto
     * @return array{achados: list<array{produto: Produto, urls: list<string>, exata: bool, como: string, fonte: string, nome: string, link: ?string}>, faltam: list<Produto>}
     */
    public function planejar(?array $ids = null, bool $aproximadas = false, ?callable $aoAndar = null): array
    {
        $produtos = Produto::query()->with(['marca', 'variantes'])->whereDoesntHave('imagens')
            ->when($ids !== null, fn ($q) => $q->whereIn('id', $ids))->orderBy('id')->get();
        $comFoto = $aproximadas ? $this->produtosComFoto() : collect();
        $achados = [];
        $faltam = [];
        foreach ($produtos as $p) {
            $achado = $this->buscar($p, $aproximadas) ?? ($aproximadas ? $this->doIrmao($p, $comFoto) : null);
            if ($achado) {
                $achados[] = ['produto' => $p, ...$achado];
            } else {
                $faltam[] = $p;
            }
            if ($aoAndar) {
                $aoAndar();
            }
        }

        return ['achados' => $achados, 'faltam' => $faltam];
    }

    /**
     * Baixa e grava as fotos. Um produto com erro não para os outros.
     *
     * @param  list<array{produto: Produto, urls: list<string>, exata: bool, como: string, fonte: string, nome: string, link: ?string}>  $achados
     * @return array{produtos: int, fotos: int, erros: list<string>}
     */
    public function aplicar(array $achados, ?callable $aoAndar = null): array
    {
        $r = ['produtos' => 0, 'fotos' => 0, 'erros' => []];
        foreach ($achados as $a) {
            $p = $a['produto'];
            $urls = [];
            foreach ($a['urls'] as $origem) {
                try {
                    $urls[] = $this->arquivos->salvarFotoProduto(self::pasta($p->referencia), $this->baixar($origem));
                } catch (\Throwable $e) {
                    $r['erros'][] = "{$p->referencia}: ".$e->getMessage();
                }
            }
            if ($aoAndar) {
                $aoAndar();
            }
            if (! $urls) {
                continue;
            }
            $origem = 'Fotos da '.$a['fonte'].($a['exata'] ? '' : ' (outra cor, conferir)');
            $gravou = HistoricoDeAlteracoes::comOrigem($origem, fn () => DB::transaction(function () use ($p, $urls) {
                if ($p->imagens()->lockForUpdate()->exists()) {
                    return false; // alguém pôs foto enquanto baixava
                }
                $p->imagens()->createMany(array_map(fn ($url, $ordem) => ['url' => $url, 'ordem' => $ordem], $urls, array_keys($urls)));
                HistoricoDeAlteracoes::midia($p, [], $urls, [], []);

                return true;
            }));
            if (! $gravou) {
                $this->arquivos->removerSemUso($urls);

                continue;
            }
            $r['produtos']++;
            $r['fotos'] += count($urls);
        }
        $this->catalogo->invalidar();

        return $r;
    }

    /**
     * O que há para um produto (para a revisão de fotos, docs/34): a exata da loja da marca ou, com $aproximadas, a de
     * outra cor ou de outro produto do site. null se nada.
     *
     * @return ?array{urls: list<string>, exata: bool, como: string, fonte: string, nome: string, link: ?string}
     */
    public function paraProduto(Produto $p, bool $aproximadas = true): ?array
    {
        $p->loadMissing(['marca', 'variantes']);

        return $this->buscar($p, $aproximadas) ?? ($aproximadas ? $this->doIrmao($p, $this->comFoto ??= $this->produtosComFoto()) : null);
    }

    /** Marcas que têm loja on-line com busca (para a lista do que falta). */
    public static function temLoja(?string $marca): bool
    {
        return isset(self::MARCAS[self::chave((string) $marca)]);
    }

    /** Domínios da loja da marca (sem www), para a busca na web dar mais peso a eles. @return list<string> */
    public static function dominiosDaMarca(?string $marca): array
    {
        $loja = self::MARCAS[self::chave((string) $marca)] ?? null;
        $urls = self::VTEX[$loja]['lojas'] ?? (isset(self::SHOPIFY[$loja]) ? [self::SHOPIFY[$loja]] : []);

        return array_map(self::dominio(...), $urls);
    }

    /** @return ?array{urls: list<string>, exata: bool, como: string, fonte: string, nome: string, link: ?string} */
    private function buscar(Produto $p, bool $aproximadas): ?array
    {
        $loja = self::MARCAS[self::chave((string) $p->marca?->nome)] ?? null;
        $eans = $p->variantes->pluck('ean')->filter(fn ($e) => preg_match('/^\d{8,14}$/', (string) $e))->unique()->values()->all();

        return match (true) {
            isset(self::VTEX[$loja]) => $this->buscarVtex(self::VTEX[$loja], $p, $eans, $aproximadas),
            isset(self::SHOPIFY[$loja]) => $this->buscarShopify(self::SHOPIFY[$loja], $p, $aproximadas),
            default => null,
        };
    }

    /**
     * @param  array{lojas: list<string>, modelo: string}  $cfg
     * @param  list<string>  $eans
     */
    private function buscarVtex(array $cfg, Produto $p, array $eans, bool $aproximadas): ?array
    {
        $ref = mb_strtoupper($p->referencia);
        $modelo = self::modelo($cfg['modelo'], $ref);
        $outraCor = null;
        foreach ($cfg['lojas'] as $loja) {
            foreach (array_slice($eans, 0, 3) as $ean) {
                foreach ($this->vtex($loja, ['fq' => "alternateIds_Ean:{$ean}"]) as $item) {
                    $sku = collect($item['items'] ?? [])->first(fn ($i) => ($i['ean'] ?? null) === $ean) ?? ($item['items'][0] ?? []);
                    if ($urls = self::imagensVtex($sku)) {
                        return self::achado($urls, true, 'EAN', $loja, $item);
                    }
                }
            }
            $achados = $this->vtex($loja, ['ft' => $ref]);
            foreach ($achados as $item) {
                if (mb_strtoupper((string) ($item['productReference'] ?? '')) === $ref && ($urls = self::imagensVtex($item['items'][0] ?? []))) {
                    return self::achado($urls, true, 'referência', $loja, $item);
                }
            }
            if (! $modelo) {
                continue;
            }
            $doModelo = array_values(array_filter($modelo === $ref ? $achados : $this->vtex($loja, ['ft' => $modelo]), fn ($i) => str_starts_with(mb_strtoupper((string) ($i['productReference'] ?? '')), $modelo) && self::mesmoTipo($p, (string) ($i['productName'] ?? '')) && self::imagensVtex($i['items'][0] ?? [])));
            foreach ($doModelo as $item) {
                if (self::mesmaCor($p, $item['productName'] ?? '')) {
                    return self::achado(self::imagensVtex($item['items'][0]), true, 'modelo e cor', $loja, $item);
                }
            }
            if ($aproximadas && $doModelo && ! $outraCor) {
                $outraCor = self::achado(self::imagensVtex($doModelo[0]['items'][0]), false, 'outra cor', $loja, $doModelo[0]);
            }
        }

        return $outraCor;
    }

    private function buscarShopify(string $loja, Produto $p, bool $aproximadas): ?array
    {
        if (! preg_match('/^(?:ACT)?(\d{6,})/i', $p->referencia, $m)) {
            return null;
        }
        $doCodigo = array_values(array_filter($this->catalogoShopify($loja)[$m[1]] ?? [], fn ($x) => ! empty($x['images']) && self::mesmoTipo($p, (string) $x['title'])));
        foreach ($doCodigo as $x) {
            $cores = implode(' ', array_map(fn ($v) => (string) ($v['option1'] ?? ''), $x['variants'] ?? []));
            if (self::mesmaCor($p, $x['title'].' '.$cores)) {
                return self::achadoShopify($loja, $x, true);
            }
        }

        return $aproximadas && $doCodigo ? self::achadoShopify($loja, $doCodigo[0], false) : null;
    }

    /**
     * Mesmo modelo (a referência sem a cor no fim) de produto da mesma marca que já tem foto no site.
     *
     * @param  Collection<int, Produto>  $comFoto
     */
    private function doIrmao(Produto $p, Collection $comFoto): ?array
    {
        $base = self::semCor($p->referencia);
        if (mb_strlen($base) < 4) {
            return null;
        }
        $irmaos = $comFoto->filter(fn (Produto $o) => $o->marcaId === $p->marcaId && self::semCor($o->referencia) === $base);
        $irmao = $irmaos->first(fn (Produto $o) => self::mesmaCor($p, (string) $o->cor)) ?? $irmaos->first();
        if (! $irmao) {
            return null;
        }
        $mesma = self::mesmaCor($p, (string) $irmao->cor);

        return [
            'urls' => $irmao->imagens->sortBy('ordem')->pluck('url')->take(self::LIMITE)->values()->all(),
            'exata' => false, 'como' => $mesma ? 'outro tamanho no site' : 'outra cor no site',
            'fonte' => 'D\'Cerutti', 'nome' => "{$irmao->referencia} {$irmao->nome}", 'link' => null,
        ];
    }

    /** @return Collection<int, Produto> */
    private function produtosComFoto(): Collection
    {
        return Produto::query()->with('imagens')->whereHas('imagens')->get(['id', 'marcaId', 'referencia', 'nome', 'cor']);
    }

    /** @return list<array<string, mixed>> */
    private function vtex(string $loja, array $consulta): array
    {
        $r = rescue(fn () => $this->http()->acceptJson()->get("{$loja}/api/catalog_system/pub/products/search", [...$consulta, '_from' => 0, '_to' => 49]), null, false);
        $dados = $r?->successful() ? $r->json() : null;

        return is_array($dados) && array_is_list($dados) ? $dados : [];
    }

    /** @return array<string, list<array<string, mixed>>> */
    private function catalogoShopify(string $loja): array
    {
        if (isset($this->shopify[$loja])) {
            return $this->shopify[$loja];
        }
        $porCodigo = [];
        for ($pagina = 1; $pagina <= 60; $pagina++) {
            $r = rescue(fn () => $this->http()->acceptJson()->get("{$loja}/products.json", ['limit' => 250, 'page' => $pagina]), null, false);
            $lista = $r?->successful() ? ($r->json('products') ?? []) : [];
            if (! $lista) {
                break;
            }
            foreach ($lista as $x) {
                foreach ($x['tags'] ?? [] as $tag) {
                    if (preg_match('/^\d{6,}$/', (string) $tag)) {
                        $porCodigo[$tag][] = $x;
                    }
                }
            }
        }

        return $this->shopify[$loja] = $porCodigo;
    }

    private function baixar(string $origem): string
    {
        if (str_starts_with($origem, Arquivos::PREFIXO.'/')) {
            $caminho = Arquivos::caminhoDaUrl($origem);
            if (! $caminho || ! is_file($caminho)) {
                throw new \RuntimeException('a foto do outro produto não está no disco');
            }

            return (string) file_get_contents($caminho);
        }
        $r = $this->http()->timeout(30)->get($origem);
        if (! $r->successful()) {
            throw new \RuntimeException("HTTP {$r->status()} em {$origem}");
        }

        return $r->body();
    }

    private function http(): PendingRequest
    {
        return Http::connectTimeout(10)->timeout(20)->retry(2, 1000, throw: false)->withUserAgent('Mozilla/5.0 (compatible; DCerutti-fotos/1.0)');
    }

    /** @return list<string> */
    private static function imagensVtex(array $sku): array
    {
        return array_slice(array_values(array_unique(array_map(fn ($i) => strtok((string) $i['imageUrl'], '?'), array_filter($sku['images'] ?? [], fn ($i) => ! empty($i['imageUrl']))))), 0, self::LIMITE);
    }

    /** @param list<string> $urls */
    private static function achado(array $urls, bool $exata, string $como, string $loja, array $item): array
    {
        return [
            'urls' => $urls, 'exata' => $exata, 'como' => $como, 'fonte' => self::dominio($loja),
            'nome' => trim(($item['productReference'] ?? '').' '.($item['productName'] ?? '')), 'link' => $item['link'] ?? null,
        ];
    }

    private static function achadoShopify(string $loja, array $x, bool $exata): array
    {
        return [
            'urls' => array_slice(array_values(array_map(fn ($i) => strtok((string) $i['src'], '?'), $x['images'])), 0, self::LIMITE),
            'exata' => $exata, 'como' => $exata ? 'referência e cor' : 'outra cor', 'fonte' => self::dominio($loja),
            'nome' => (string) $x['title'], 'link' => "{$loja}/products/{$x['handle']}",
        ];
    }

    /** Código do modelo na referência: Hering usa os 4 primeiros caracteres, Oh, Boy! os 8 primeiros dígitos e Elian os dígitos antes da cor. */
    private static function modelo(string $tipo, string $ref): ?string
    {
        $m = match ($tipo) {
            'hering' => mb_strlen($ref) >= 4 ? mb_substr($ref, 0, 4) : null,
            'ohboy' => preg_match('/^\d{8}/', $ref, $x) ? $x[0] : null,
            'elian' => preg_match('/^(\d{5,})/', $ref, $x) ? "{$x[1]}-" : null,
            default => null,
        };

        return $m ? mb_strtoupper($m) : null;
    }

    /** A cor do produto (campo cor ou o que vem depois de " - " no nome) aparece no texto? */
    private static function mesmaCor(Produto $p, string $texto): bool
    {
        $cores = array_filter([self::chave((string) $p->cor), self::chave(Str::contains($p->nome, ' - ') ? Str::afterLast($p->nome, ' - ') : '')]);
        $texto = ' '.preg_replace('/[^a-z0-9]+/', ' ', self::chave($texto)).' ';
        foreach ($cores as $cor) {
            $cor = trim((string) preg_replace('/[^a-z0-9]+/', ' ', $cor));
            if ($cor !== '' && ! in_array($cor, ['estampada', 'estampado', 'diversas', 'unica', 'jeans'], true) && str_contains($texto, " {$cor} ")) {
                return true;
            }
        }

        return false;
    }

    /**
     * O tipo da peça (a primeira palavra do nome: calcinha, legging, chinelo...) aparece no nome da loja? Sem isso o
     * prefixo do modelo junta peças diferentes (na Hering, KCH1 é calcinha e cueca).
     */
    private static function mesmoTipo(Produto $p, string $nome): bool
    {
        $palavra = collect(explode(' ', (string) preg_replace('/[^a-z0-9]+/', ' ', self::chave($p->nome))))->first(fn ($w) => strlen($w) >= 3);
        if (! $palavra) {
            return true;
        }

        return str_contains(' '.preg_replace('/[^a-z0-9]+/', ' ', self::chave($nome)), ' '.substr($palavra, 0, 5));
    }

    private static function semCor(string $referencia): string
    {
        return (string) preg_replace('/[-_]?[A-Z]{3,}$/', '', mb_strtoupper($referencia));
    }

    private static function chave(string $s): string
    {
        return mb_strtolower(trim(Str::ascii($s)));
    }

    private static function dominio(string $loja): string
    {
        return (string) preg_replace('/^www\./', '', (string) parse_url($loja, PHP_URL_HOST));
    }

    /** A pasta da foto aceita só letras, números, _ e -, até 20 caracteres. */
    private static function pasta(string $referencia): string
    {
        return mb_substr((string) preg_replace('/[^\w-]/', '', Str::ascii($referencia)), 0, 20) ?: 'SEMREF';
    }
}
