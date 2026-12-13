<?php

namespace App\Services;

use App\Enums\AreaAlteracao;
use App\Models\Alteracao;
use App\Models\Produto;
use App\Models\User;
use App\Support\Datas;
use App\Support\Dinheiro;
use BackedEnum;
use Carbon\CarbonImmutable;
use Closure;
use DateTimeInterface;

/**
 * Histórico de alterações (painel → Catálogo → Histórico): o que mudou, de → para, quem e quando. Os models com
 * App\Models\Concerns\ComHistorico registram sozinhos; mudanças em lote, estoque, fotos e configurações chamam daqui.
 * Nunca lança: falhar aqui não pode desfazer o que a pessoa acabou de salvar.
 */
class HistoricoDeAlteracoes
{
    public const CRIADO = 'criado';

    public const EDITADO = 'editado';

    public const APAGADO = 'apagado';

    private const NOMES = ['verao' => 'Verão', 'freteGratis' => 'Frete grátis', 'valor' => 'Valor em reais', 'proximaCompra' => 'Próxima compra', 'primeiraCompra' => 'Primeira compra'];

    private static ?string $origem = null;

    /** Tudo o que for registrado dentro de `$fn` leva a origem (ex.: "Planilha estoque.xlsx"). */
    public static function comOrigem(string $origem, Closure $fn): mixed
    {
        $antes = self::$origem;
        self::$origem = $origem;
        try {
            return $fn();
        } finally {
            self::$origem = $antes;
        }
    }

    /** @param list<array{campo: string, de: ?string, para: ?string, variacao?: ?float}> $campos */
    public static function registrar(AreaAlteracao $area, string $acao, string $titulo, array $campos, ?int $produtoId = null, ?string $detalhe = null): void
    {
        self::lote($area, [['acao' => $acao, 'titulo' => $titulo, 'campos' => $campos, 'produtoId' => $produtoId, 'detalhe' => $detalhe]], auth()->id());
    }

    /** @param list<array{acao?: string, titulo: string, campos: list<array<string, mixed>>, produtoId?: ?int, detalhe?: ?string}> $linhas */
    public static function lote(AreaAlteracao $area, array $linhas, ?string $usuarioId): void
    {
        if (! $linhas) {
            return;
        }
        rescue(function () use ($area, $linhas, $usuarioId) {
            $quem = $usuarioId === null ? null : (auth()->id() === $usuarioId ? auth()->user()->name : User::query()->whereKey($usuarioId)->value('name'));
            $agora = now()->format('Y-m-d H:i:s.v');
            $prontas = array_map(fn ($l) => [
                'area' => $area->value, 'acao' => $l['acao'] ?? self::EDITADO, 'produtoId' => $l['produtoId'] ?? null, 'titulo' => mb_substr($l['titulo'], 0, 200),
                'campos' => json_encode($l['campos'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR),
                'detalhe' => ($d = implode(' · ', array_filter([self::$origem, $l['detalhe'] ?? null]))) === '' ? null : mb_substr($d, 0, 200),
                'usuarioId' => $usuarioId, 'quem' => $quem, 'criadoEm' => $agora,
            ], $linhas);
            foreach (array_chunk($prontas, 500) as $parte) {
                Alteracao::query()->insert($parte);
            }
        });
    }

    /**
     * Mudanças em várias peças: busca o nome de cada uma para o título.
     *
     * @param  list<array{produtoId: int, campos: list<array<string, mixed>>, detalhe?: ?string}>  $linhas
     */
    public static function produtos(AreaAlteracao $area, array $linhas, ?string $usuarioId): void
    {
        $linhas = array_values(array_filter($linhas, fn ($l) => $l['campos']));
        if (! $linhas) {
            return;
        }
        $titulos = [];
        foreach (array_chunk(array_unique(array_column($linhas, 'produtoId')), 1000) as $ids) {
            foreach (Produto::query()->whereIn('id', $ids)->get(['id', 'referencia', 'nome']) as $p) {
                $titulos[$p->id] = self::tituloDoProduto($p);
            }
        }
        self::lote($area, array_map(fn ($l) => [...$l, 'titulo' => $titulos[$l['produtoId']] ?? "Peça {$l['produtoId']}"], $linhas), $usuarioId);
    }

    public static function tituloDoProduto(Produto $p): string
    {
        return "{$p->referencia} · {$p->nome}";
    }

    /** Campo de dinheiro, com a variação em %. @return array{campo: string, de: ?string, para: ?string, variacao: ?float} */
    public static function dinheiro(string $campo, ?float $de, ?float $para): array
    {
        return [
            'campo' => $campo, 'de' => $de === null ? null : Dinheiro::brl($de), 'para' => $para === null ? null : Dinheiro::brl($para),
            'variacao' => $de && $para !== null ? round(($para / $de - 1) * 100, 1) : null,
        ];
    }

    /**
     * Fotos e vídeos de uma peça.
     *
     * @param  list<string>  $fotosAntes
     * @param  list<string>  $fotos
     * @param  list<string>  $videosAntes
     * @param  list<string>  $videos
     */
    public static function midia(Produto $p, array $fotosAntes, array $fotos, array $videosAntes, array $videos): void
    {
        $campos = [];
        foreach ([['Fotos', $fotosAntes, $fotos], ['Vídeos', $videosAntes, $videos]] as [$campo, $antes, $agora]) {
            if ($antes === $agora) {
                continue;
            }
            $novas = count(array_diff($agora, $antes));
            $saiu = count(array_diff($antes, $agora));
            $resumo = implode(', ', array_filter([$novas ? "+{$novas}" : null, $saiu ? "-{$saiu}" : null])) ?: 'nova ordem';
            $campos[] = ['campo' => $campo, 'de' => (string) count($antes), 'para' => count($agora)." ({$resumo})"];
        }
        if ($campos) {
            self::registrar(AreaAlteracao::Produto, self::EDITADO, self::tituloDoProduto($p), $campos, $p->id);
        }
    }

    public static function texto(mixed $v): ?string
    {
        return match (true) {
            $v === null, $v === '', $v === [] => null,
            is_bool($v) => $v ? 'Sim' : 'Não',
            $v instanceof BackedEnum => self::NOMES[$v->value] ?? ucfirst((string) $v->value),
            $v instanceof DateTimeInterface => CarbonImmutable::instance($v)->setTimezone(Datas::FUSO)->format('d/m/Y H:i'),
            is_array($v) => mb_strimwidth(implode('; ', array_map(fn ($x) => is_scalar($x) ? (string) $x : (string) json_encode($x, JSON_UNESCAPED_UNICODE), $v)), 0, 300, '…'),
            default => mb_strimwidth((string) $v, 0, 300, '…'),
        };
    }
}
