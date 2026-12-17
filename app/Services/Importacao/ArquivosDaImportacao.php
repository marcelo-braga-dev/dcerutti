<?php

namespace App\Services\Importacao;

use App\Support\LeitorXlsx;
use App\Support\PlanilhaEstoque as P;
use App\Support\PlanilhaInvalida;
use Carbon\CarbonImmutable;
use Illuminate\Support\Str;

/** Onde ficam as planilhas enviadas (pasta privada, fora do site) e a leitura delas (docs/25). */
class ArquivosDaImportacao
{
    public const TAMANHO_MAXIMO = 20 * 1024 * 1024;

    public static function pasta(): string
    {
        return storage_path('app/planilhas');
    }

    /** Guarda uma cópia e devolve o nome, que não depende do nome enviado. */
    public static function guardar(string $origem): string
    {
        if (! is_dir(self::pasta())) {
            mkdir(self::pasta(), 0775, true);
        }
        $nome = 'estoque-'.now()->format('Y-m-d-H-i-s').'-'.Str::lower(Str::random(6)).'.xlsx';
        if (! copy($origem, self::pasta()."/{$nome}")) {
            throw new \RuntimeException('Não foi possível guardar a planilha.');
        }

        return $nome;
    }

    public static function caminho(string $nome): ?string
    {
        $c = self::pasta()."/{$nome}";

        return preg_match('/^[\w-]+\.xlsx$/', $nome) && is_file($c) ? $c : null;
    }

    public static function apagar(string $nome): void
    {
        if ($c = self::caminho($nome)) {
            unlink($c);
        }
    }

    /**
     * Lê a primeira aba que tiver as colunas certas.
     *
     * @return array{linhas: list<array>, erros: list<string>, aba: ?string, colunas?: list<string>, recusadas?: list<array>, porReferencia?: bool}
     */
    public static function ler(string $caminho): array
    {
        $ultimo = ['A planilha está vazia.'];
        try {
            foreach (LeitorXlsx::abas($caminho) as $a) {
                $r = P::lerLinhas($a['matriz']);
                if ($r['linhas']) {
                    return [...$r, 'aba' => $a['nome']];
                }
                $ultimo = $r['erros'] ?: $ultimo;
            }
        } catch (PlanilhaInvalida $e) {
            $ultimo = [$e->getMessage()];
        }

        return ['linhas' => [], 'erros' => $ultimo, 'aba' => null];
    }

    /**
     * Quando a planilha foi gerada, pelas propriedades do arquivo. Vale a criação; num arquivo reaproveitado (salvo mais
     * de um dia depois de criado), a última vez que foi salvo. Data no futuro não vale.
     */
    public static function geradaEm(string $caminho): ?CarbonImmutable
    {
        [$criada, $salva] = LeitorXlsx::datas($caminho);
        $data = $criada && $salva && abs($criada->diffInHours($salva)) > 24 ? $salva : $criada ?? $salva;

        return $data?->isPast() ? $data : null;
    }
}
