<?php

namespace App\Services\Fotos;

use App\Enums\OrigemFoto;
use App\Enums\SituacaoFoto;
use App\Models\BuscaDeFoto;
use App\Models\FotoCandidata;
use App\Models\Produto;
use App\Models\Variante;
use App\Services\Fotos\Provedores\ErroNaBusca;
use App\Services\FotosDasMarcas;
use Illuminate\Database\Eloquent\Builder;

/**
 * Busca fotos para os produtos sem foto (docs/34). Uma foto por produto basta, então para no primeiro resultado bom:
 *  1. loja da marca: a foto da mesma peça (EAN, referência) entra direto no produto; a de outra cor vira sugestão;
 *  2. outro produto do site do mesmo modelo: sugestão;
 *  3. busca de imagens da web (se houver chave): sugestões com nota, sempre para revisar.
 */
class BuscaDeFotos
{
    /** Sugestões guardadas por produto: o bastante para escolher uma. */
    public const SUGESTOES = 4;

    /** Dias até buscar de novo um produto que não achou nada (na web, o triplo: ela é paga). */
    public const DIAS_PARA_REPETIR = 7;

    public function __construct(private FotosDasMarcas $marcas, private BuscaNaWeb $web, private CandidatasDeFoto $candidatas) {}

    /**
     * @return array{sugeridas: int, aprovadas: int, buscouNaWeb: bool, erro: ?string}
     */
    public function buscar(Produto $p, bool $web = true, ?string $consulta = null, bool $aprovarExatas = true, ?string $usuarioId = null): array
    {
        $p->loadMissing(['marca', 'variantes']);
        $r = ['sugeridas' => 0, 'aprovadas' => 0, 'buscouNaWeb' => false, 'erro' => null];
        if ($consulta === null) {
            $achado = rescue(fn () => $this->marcas->paraProduto($p), null);
            $novas = [];
            if ($achado) {
                $doSite = $achado['fonte'] === "D'Cerutti";
                foreach ($achado['urls'] as $url) {
                    $c = $this->candidatas->baixar($p, $url, [
                        'origem' => $doSite ? OrigemFoto::Site : OrigemFoto::Marca, 'fonte' => $doSite ? 'Outro produto do site' : $achado['fonte'],
                        'motivo' => $achado['como'], 'confianca' => self::confiancaDaMarca($achado), 'titulo' => $achado['nome'], 'link' => $achado['link'],
                    ]);
                    if ($c) {
                        $novas[] = $c->id;
                    }
                }
            }
            $this->registrar($p, $achado && $achado['fonte'] === "D'Cerutti" ? 'site' : 'marca', null, count($novas));
            if ($novas && $achado['exata'] && $aprovarExatas && ! $p->imagens()->exists()) {
                $r['aprovadas'] = $this->candidatas->aprovar($p, $novas, $usuarioId, "Fotos da {$achado['fonte']}");

                return $r;
            }
            $r['sugeridas'] += count($novas);
        }
        if (! $web || ! $this->web->disponivel() || ($consulta === null && $this->pendentes($p) >= self::SUGESTOES)) {
            return $r;
        }
        foreach (BuscaNaWeb::consultas($p, $consulta) as $q) {
            $r['buscouNaWeb'] = true;
            try {
                $resultados = $this->web->buscar($p, $q);
            } catch (ErroNaBusca $e) {
                $this->registrar($p, 'web', $q, 0, $e->getMessage());
                $r['erro'] = $e->getMessage();

                break;
            }
            $antes = $r['sugeridas'];
            $boa = false;
            foreach ($resultados as $x) {
                if ($r['sugeridas'] - $antes >= self::SUGESTOES) {
                    break;
                }
                $c = $this->candidatas->baixar($p, $x['url'], [
                    'origem' => OrigemFoto::Web, 'fonte' => $x['dominio'] ?: 'web', 'motivo' => $x['motivo'], 'confianca' => $x['nota'], 'titulo' => $x['titulo'], 'link' => $x['link'],
                ]);
                if ($c) {
                    $r['sugeridas']++;
                    $boa = $boa || $x['nota'] >= 60;
                }
            }
            $this->registrar($p, 'web', $q, $r['sugeridas'] - $antes);
            if ($boa || $consulta !== null) {
                break; // uma foto basta: a consulta seguinte só se esta não trouxe nada bom
            }
        }

        return $r;
    }

    /**
     * Os produtos sem foto e sem sugestão esperando revisão, os ativos com mais estoque primeiro.
     *
     * @return array{produtos: int, sugeridas: int, aprovadas: int, erro: ?string}
     */
    public function buscarSemFoto(int $limite = 300, bool $web = true, ?callable $aoAndar = null): array
    {
        $total = ['produtos' => 0, 'sugeridas' => 0, 'aprovadas' => 0, 'erro' => null];
        $produtos = self::semFotoParaBuscar()->limit($limite)->get();
        foreach ($produtos as $p) {
            $usarWeb = $web && $total['erro'] === null && self::buscasNaWebHoje() < (int) config('services.busca_imagens.por_dia')
                && ! BuscaDeFoto::query()->where('produtoId', $p->id)->where('fonte', 'web')->where('criadoEm', '>=', now()->subDays(self::DIAS_PARA_REPETIR * 3))->exists();
            $r = $this->buscar($p, $usarWeb);
            $total['produtos']++;
            $total['sugeridas'] += $r['sugeridas'];
            $total['aprovadas'] += $r['aprovadas'];
            $total['erro'] ??= $r['erro']; // cota acabou ou chave recusada: o resto fica sem a web nesta rodada
            if ($aoAndar) {
                $aoAndar($p, $r);
            }
        }

        return $total;
    }

    /** @return Builder<Produto> */
    public static function semFotoParaBuscar(): Builder
    {
        return Produto::query()->with(['marca', 'variantes'])
            ->whereDoesntHave('imagens')
            ->whereDoesntHave('fotosCandidatas', fn ($q) => $q->where('situacao', SituacaoFoto::Pendente))
            ->whereDoesntHave('buscasDeFoto', fn ($q) => $q->where('criadoEm', '>=', now()->subDays(self::DIAS_PARA_REPETIR)))
            ->orderByDesc('ativo')
            ->orderByDesc(Variante::query()->selectRaw('coalesce(sum(estoque), 0)')->whereColumn('variante.produtoId', 'produto.id'))
            ->orderBy('id');
    }

    public static function buscasNaWebHoje(): int
    {
        return BuscaDeFoto::query()->where('fonte', 'web')->where('criadoEm', '>=', today())->count();
    }

    private function pendentes(Produto $p): int
    {
        return FotoCandidata::query()->where('produtoId', $p->id)->where('situacao', SituacaoFoto::Pendente)->count();
    }

    private function registrar(Produto $p, string $fonte, ?string $consulta, int $achadas, ?string $erro = null): void
    {
        BuscaDeFoto::query()->create(['produtoId' => $p->id, 'fonte' => $fonte, 'consulta' => $consulta ? mb_substr($consulta, 0, 255) : null, 'achadas' => $achadas, 'erro' => $erro ? mb_substr($erro, 0, 255) : null]);
    }

    /** @param array{exata: bool, como: string} $achado */
    private static function confiancaDaMarca(array $achado): int
    {
        return match ($achado['como']) {
            'EAN' => 100,
            'referência' => 97,
            'modelo e cor', 'referência e cor' => 92,
            'outro tamanho no site' => 80,
            'outra cor' => 55,
            default => 50,
        };
    }
}
