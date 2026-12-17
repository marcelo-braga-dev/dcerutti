<?php

namespace App\Services;

use App\Models\Produto;
use App\Support\EscritorXlsx;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Str;

/**
 * Os produtos ainda sem foto, numa planilha por fornecedor, para pedir as fotos a cada um (docs/25). O fornecedor
 * devolve uma pasta por referência, que entra com `php artisan fotos:importar`.
 */
class PendenciasDeFotos
{
    public const PASTA = 'app/private/fotos-pendentes';

    /** @return array<string, list<list<string|int>>> fornecedor → linhas, as com estoque primeiro */
    public function porFornecedor(): array
    {
        $grupos = [];
        $produtos = Produto::query()->with(['marca', 'variantes'])->whereDoesntHave('imagens')->orderBy('referencia')->get();
        foreach ($produtos as $p) {
            $estoque = (int) $p->variantes->sum('estoque');
            $grupos[$p->fornecedor ?: 'Sem fornecedor'][] = [
                'estoque' => $estoque,
                'linha' => [
                    $p->referencia, $p->nome, (string) $p->marca?->nome, (string) $p->cor,
                    $p->variantes->sortBy('ordem')->pluck('tamanho')->implode(', '),
                    $p->variantes->pluck('ean')->filter()->unique()->implode(', '),
                    $estoque, $p->ativo ? 'Sim' : 'Não',
                ],
            ];
        }
        ksort($grupos, SORT_NATURAL | SORT_FLAG_CASE);

        return array_map(fn ($g) => array_column(collect($g)->sortByDesc('estoque')->values()->all(), 'linha'), $grupos);
    }

    /** Grava as planilhas e devolve a pasta. */
    public function gravar(?string $pasta = null): string
    {
        $pasta ??= storage_path(self::PASTA.'/'.now()->format('Y-m-d'));
        File::ensureDirectoryExists($pasta);
        $cabecalho = ['Referência', 'Produto', 'Marca', 'Cor', 'Tamanhos', 'Códigos de barras', 'Estoque', 'No site'];
        $comoMandar = [
            ['Como mandar as fotos'],
            ['Uma pasta para cada produto, com o nome da referência da coluna A (ex.: 5501L).'],
            ['Dentro dela, as fotos em JPG, PNG ou WebP, na ordem em que devem aparecer (5501L_01.jpg, 5501L_02.jpg...).'],
            ['Fotos com fundo claro e a peça inteira; a primeira é a capa.'],
        ];
        foreach ($this->porFornecedor() as $fornecedor => $linhas) {
            $arquivo = EscritorXlsx::gerar([
                ['nome' => 'Fotos que faltam', 'linhas' => [$cabecalho, ...$linhas], 'larguras' => [18, 50, 18, 16, 22, 34, 9, 9], 'filtro' => true],
                ['nome' => 'Como mandar', 'linhas' => $comoMandar, 'larguras' => [100]],
            ]);
            File::move($arquivo, $pasta.'/'.Str::slug($fornecedor).'.xlsx');
        }

        return $pasta;
    }
}
