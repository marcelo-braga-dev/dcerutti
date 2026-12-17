<?php

namespace App\Services\Importacao;

use App\Models\Variante;
use App\Support\EscritorXlsx;
use App\Support\PlanilhaEstoque as P;

/** Planilhas para baixar, no formato que a importação lê (docs/25): o estoque de agora e o modelo em branco. */
class PlanilhasDeEstoque
{
    private const LARGURAS = [34, 12, 18, 17, 44, 8, 14, 18, 9, 9, 9, 13];

    /** Todo tamanho com código, com o estoque e o preço cheio do site. Importar de volta sem editar não muda nada. */
    public static function atual(): string
    {
        $linhas = [P::COLUNAS];
        Variante::query()->whereNotNull('codigoInterno')->with('produto:id,referencia,nome,cor,fornecedor,precoCheio')->orderBy('produtoId')->orderBy('ordem')->orderBy('id')
            ->each(function (Variante $v) use (&$linhas) {
                $p = $v->produto;
                $linhas[] = [(string) $p->fornecedor, $v->codigoInterno, $p->referencia, (string) $v->ean, $p->nome, $v->tamanho, '', (string) $p->cor, $v->estoque, 0, 0, (float) $p->precoCheio];
            }, 1000);

        return EscritorXlsx::gerar([['nome' => 'Estoque', 'linhas' => $linhas, 'larguras' => self::LARGURAS, 'filtro' => true]]);
    }

    /** O que a importação deixou de fora e o que ela avisou, para corrigir na loja. @param array<string, mixed> $resumo */
    public static function pendencias(array $resumo): string
    {
        return EscritorXlsx::gerar([
            ['nome' => 'Linhas de fora', 'larguras' => [8, 22, 60, 60], 'filtro' => true, 'linhas' => [['Linha', 'Código', 'Descrição', 'Motivo'], ...array_map(fn (array $i) => [$i['linha'], (string) $i['codigo'], $i['descricao'], $i['motivo']], $resumo['ignoradas'] ?? [])]],
            ['nome' => 'Avisos', 'larguras' => [140], 'linhas' => [['O que conferir'], ...array_map(fn (string $a) => [$a], $resumo['avisos'] ?? [])]],
        ]);
    }

    public static function modelo(): string
    {
        return EscritorXlsx::gerar([
            ['nome' => 'Estoque', 'linhas' => [P::COLUNAS], 'larguras' => self::LARGURAS],
            ['nome' => 'Como preencher', 'larguras' => [18, 16, 90], 'linhas' => [
                ['Nome da coluna', 'Precisa?', 'O que colocar'],
                ['Código', 'Sempre', 'O código da peça no sistema da loja (o da etiqueta). É por ele que a peça do site é encontrada.'],
                ['Estoq.', 'Esta ou o preço', 'A quantidade que a peça tem agora (não a que entrou). Em branco, o estoque da peça não muda.'],
                ['Preço Venda', 'Este ou o estoque', 'O preço cheio. Em branco, o preço da peça não muda.'],
                ['Cond. e Res. EC', 'Não', 'O que está em condicional ou reservado: é descontado de Estoq.'],
                ['Fornecedor', 'Peça nova', 'Também é preciso para corrigir o estoque de um fornecedor.'],
                ['Descrição', 'Peça nova', 'Vira o nome da peça no site, e dela saem a categoria e o gênero.'],
                ['Refer.', 'Peça nova', 'Junta os tamanhos da mesma peça num produto só.'],
                ['Tam.', 'Peça nova', 'P, M, G, 38, 40… Em branco, vira tamanho único.'],
                ['Cor Visual, Cód. Cor', 'Não', 'Separam as cores da mesma referência.'],
                ['Cód. Barras', 'Não', 'O EAN, de 8 a 14 números.'],
            ]],
        ]);
    }
}
