<?php

namespace App\Services\Fotos;

use App\Models\Produto;
use App\Services\Fotos\Provedores\Brave;
use App\Services\Fotos\Provedores\ProvedorDeImagens;
use App\Services\Fotos\Provedores\SerpApi;
use App\Services\FotosDasMarcas;
use Illuminate\Support\Str;

/**
 * Busca de imagens da web para um produto (docs/34): consulta pela marca e referência e, se vier pouco, pelo código de
 * barras. Cada resultado ganha uma nota de confiança: a referência ou o EAN no título ou no endereço da página pesam
 * mais, e a loja da marca mais ainda. A foto da web nunca entra sozinha: vai sempre para a revisão.
 */
class BuscaNaWeb
{
    /** Teto da nota da web: abaixo do que aprova sozinho. */
    public const NOTA_MAXIMA = 89;

    /** Nota mínima para virar sugestão. */
    public const NOTA_MINIMA = 25;

    /** Sites que não são fotos de produto (ou são o próprio site). */
    private const FORA = ['dcerutti.com.br', 'facebook.com', 'instagram.com', 'youtube.com', 'tiktok.com', 'x.com', 'twitter.com'];

    public function __construct(private ?ProvedorDeImagens $provedor = null)
    {
        $this->provedor ??= self::provedorConfigurado();
    }

    public static function provedorConfigurado(): ?ProvedorDeImagens
    {
        $chave = (string) config('services.busca_imagens.chave');

        return $chave === '' ? null : match (config('services.busca_imagens.provedor')) {
            'serpapi' => new SerpApi($chave),
            default => new Brave($chave),
        };
    }

    public function disponivel(): bool
    {
        return $this->provedor !== null;
    }

    public function nome(): ?string
    {
        return $this->provedor?->nome();
    }

    /**
     * As consultas, na ordem: marca + referência; o código de barras. Com $consulta, só ela.
     *
     * @return list<string>
     */
    public static function consultas(Produto $p, ?string $consulta = null): array
    {
        if ($consulta !== null && trim($consulta) !== '') {
            return [trim($consulta)];
        }
        $marca = self::marca($p);
        $ean = $p->variantes->pluck('ean')->first(fn ($e) => preg_match('/^(78|79)\d{11}$/', (string) $e));

        return array_values(array_unique(array_filter([trim("{$marca} {$p->referencia}"), $ean])));
    }

    /**
     * Resultados de uma consulta com nota, os melhores primeiro.
     *
     * @return list<array{url: string, titulo: string, link: ?string, dominio: string, largura: int, altura: int, nota: int, motivo: string}>
     */
    public function buscar(Produto $p, string $consulta): array
    {
        $r = [];
        foreach ($this->provedor?->buscar($consulta, 30) ?? [] as $x) {
            $dominio = (string) preg_replace('/^www\./', '', mb_strtolower($x['dominio']));
            if (collect(self::FORA)->contains(fn ($f) => $dominio === $f || str_ends_with($dominio, ".{$f}"))) {
                continue;
            }
            [$nota, $motivo] = self::nota($p, $x + ['dominio' => $dominio]);
            if ($nota >= self::NOTA_MINIMA) {
                $r[] = [...$x, 'dominio' => $dominio, 'nota' => $nota, 'motivo' => $motivo];
            }
        }
        usort($r, fn ($a, $b) => $b['nota'] <=> $a['nota']);

        return $r;
    }

    /** @return array{int, string} */
    public static function nota(Produto $p, array $x): array
    {
        $texto = self::alfanumerico($x['titulo'].' '.urldecode((string) $x['link']).' '.urldecode($x['url']));
        $ref = self::alfanumerico($p->referencia);
        $modelo = self::alfanumerico((string) preg_replace('/[-_]?[A-Z]{3,}$/', '', mb_strtoupper($p->referencia)));
        $eans = $p->variantes->pluck('ean')->filter(fn ($e) => strlen((string) $e) >= 8)->map(fn ($e) => (string) $e)->all();
        $nota = 20;
        $motivo = 'parecida';
        if (collect($eans)->contains(fn ($e) => str_contains($texto, $e))) {
            [$nota, $motivo] = [$nota + 45, 'código de barras na página'];
        } elseif (self::distintivo($ref) && str_contains($texto, $ref)) {
            [$nota, $motivo] = [$nota + 45, 'referência na página'];
        } elseif ($modelo !== $ref && self::distintivo($modelo) && str_contains($texto, $modelo)) {
            [$nota, $motivo] = [$nota + 30, 'modelo na página'];
        }
        $dominio = (string) $x['dominio'];
        if (collect(FotosDasMarcas::dominiosDaMarca($p->marca?->nome))->contains(fn ($d) => $dominio === $d || str_ends_with($dominio, ".{$d}"))) {
            [$nota, $motivo] = [$nota + 20, "{$motivo}, loja da marca"];
        } elseif (($marca = self::alfanumerico(self::marca($p))) !== '' && str_contains($texto.self::alfanumerico($dominio), $marca)) {
            $nota += 10;
        }
        if ($p->cor && str_contains($texto, self::alfanumerico($p->cor))) {
            $nota += 5;
        }
        $lado = min($x['largura'] ?: 0, $x['altura'] ?: 0);
        $nota += match (true) {
            $lado === 0 => 0,
            $lado < 400 => -15,
            $lado >= 700 => 5,
            default => 0,
        };

        return [max(0, min(self::NOTA_MAXIMA, $nota)), $motivo];
    }

    /** Código que não aparece por acaso num endereço: 6 ou mais caracteres, ou 4 com letra e número (2536 não; K6ZV sim). */
    private static function distintivo(string $codigo): bool
    {
        return strlen($codigo) >= 6 || (strlen($codigo) >= 4 && preg_match('/[A-Z]/', $codigo) && preg_match('/\d/', $codigo));
    }

    private static function marca(Produto $p): string
    {
        $m = (string) $p->marca?->nome;

        return in_array(Str::lower($m), ['marca não informada', 'sem marca'], true) ? '' : $m;
    }

    private static function alfanumerico(string $s): string
    {
        return (string) preg_replace('/[^A-Z0-9]/', '', mb_strtoupper(Str::ascii($s)));
    }
}
