<?php

namespace App\Services\Importacao;

/** O plano da importação em listas para a tela e para o histórico, e a assinatura que prende a gravação à prévia (docs/25). */
class ResumoDoPlano
{
    /** Itens de cada lista (bem acima do estoque da loja). */
    public const LIMITE_DAS_LISTAS = 10000;

    /**
     * Impressão digital de tudo o que o plano grava. A pessoa confirma a que viu: se o site ou a planilha mudarem o
     * resultado, a assinatura muda e nada é gravado.
     *
     * @param  array<string, mixed>  $plano
     */
    public static function assinatura(array $plano): string
    {
        $grava = array_intersect_key($plano, array_flip(['modo', 'opcoes', 'produtosNovos', 'produtosMudados', 'variantesNovas', 'variantesMudadas', 'custos', 'referenciasDaLoja', 'fornecedores', 'marcas', 'marcasNovas', 'categoriasNovas']));
        // O reservado é só informação para a prévia: pedido novo ou pago muda o estoque, e isso já conta.
        $grava['variantesMudadas'] = array_map(fn (array $v) => array_diff_key($v, ['reservado' => 1]), $grava['variantesMudadas']);

        return hash('sha256', json_encode($grava, JSON_THROW_ON_ERROR | JSON_PRESERVE_ZERO_FRACTION));
    }

    /** Resumo do plano para a tela e para o histórico (listas cortadas). */
    public static function de(array $p, int $limite = self::LIMITE_DAS_LISTAS): array
    {
        $desativados = array_values(array_filter($p['produtosMudados'], fn ($m) => ($m['dados']['ativo'] ?? null) === false));
        $ativados = array_values(array_filter($p['produtosMudados'], fn ($m) => ($m['dados']['ativo'] ?? null) === true));
        $precos = array_values(array_filter($p['produtosMudados'], fn ($m) => array_key_exists('precoCheio', $m['dados']) || array_key_exists('preco', $m['dados'])));
        $estoque = array_values(array_filter($p['variantesMudadas'], fn ($v) => $v['de'] !== $v['para'] && empty($v['fora'])));
        $zerados = array_values(array_filter($p['variantesMudadas'], fn ($v) => ! empty($v['fora'])));
        $trocas = array_values(array_filter($p['produtosMudados'], fn ($m) => isset($m['marcaAntes'], $m['dados']['marca'])));
        $cortar = fn (array $l) => array_slice($l, 0, $limite);

        return [
            'modo' => $p['modo'], 'opcoes' => $p['opcoes'], 'cobertura' => $p['cobertura'],
            'assinatura' => self::assinatura($p), 'sai' => $zerados || $desativados, 'alertas' => $p['alertas'] ?? [], 'geradaEm' => $p['geradaEm'] ?? null,
            'linhas' => $p['linhas'], 'totais' => $p['totais'], 'fornecedores' => $p['fornecedores'], 'marcasNovas' => $p['marcasNovas'], 'categoriasNovas' => $p['categoriasNovas'],
            'contagens' => [
                'produtosNovos' => count($p['produtosNovos']), 'variantesNovas' => count($p['variantesNovas']) + array_sum(array_map(fn ($x) => count($x['variantes']), $p['produtosNovos'])),
                'estoqueAlterado' => count($estoque), 'precosAlterados' => count($precos), 'desativados' => count($desativados), 'reativados' => count($ativados),
                'zerados' => count($zerados), 'pecasZeradas' => (int) array_sum(array_column($zerados, 'de')), 'tamanhosNovos' => count($p['variantesNovas']), 'custos' => count($p['custos']), 'marcasTrocadas' => count($trocas),
                'ignoradas' => count($p['ignoradas']), 'avisos' => count($p['avisos']), 'vendasDescontadas' => count($p['vendasDescontadas'] ?? []),
            ],
            'produtosNovos' => array_map(fn ($x) => ['referencia' => $x['referencia'], 'nome' => $x['nome'], 'marca' => $x['marca'], 'categoria' => $x['categoria'], 'genero' => $x['genero'], 'preco' => $x['preco'],
                'tamanhos' => implode(', ', array_column($x['variantes'], 'tamanho')), 'pecas' => $x['pecas'] ?? array_sum(array_column($x['variantes'], 'estoque'))], $cortar($p['produtosNovos'])),
            'estoque' => array_map(fn ($v) => ['nome' => $v['nome'], 'tamanho' => $v['tamanho'], 'de' => $v['de'], 'para' => $v['para']], $cortar($estoque)),
            'zerados' => array_map(fn ($v) => ['nome' => $v['nome'], 'tamanho' => $v['tamanho'], 'de' => $v['de']], $cortar($zerados)),
            'tamanhosNovos' => array_map(fn ($v) => ['nome' => $v['nome'], 'tamanho' => $v['tamanho'], 'estoque' => $v['estoque'], 'codigo' => $v['codigoInterno']], $cortar($p['variantesNovas'])),
            'precos' => array_map(fn ($m) => ['referencia' => $m['referencia'], 'nome' => $m['nome'], 'preco' => $m['dados']['preco'] ?? null, 'precoCheio' => $m['dados']['precoCheio'] ?? null, 'antes' => $m['antes']], $cortar($precos)),
            'desativados' => array_map(fn ($m) => ['referencia' => $m['referencia'], 'nome' => $m['nome']], $cortar($desativados)),
            'reativados' => array_map(fn ($m) => ['referencia' => $m['referencia'], 'nome' => $m['nome']], $cortar($ativados)),
            'custos' => array_map(fn ($c) => ['referencia' => $c['referencia'], 'nome' => $c['nome'], 'de' => $c['de'], 'para' => $c['para']], $cortar($p['custos'])),
            'marcasTrocadas' => array_map(fn ($m) => ['referencia' => $m['referencia'], 'nome' => $m['nome'], 'de' => $m['marcaAntes'], 'para' => $m['dados']['marca']], $cortar($trocas)),
            'marcas' => $p['marcas'], 'vendasDescontadas' => $cortar($p['vendasDescontadas'] ?? []),
            'ignoradas' => $cortar($p['ignoradas']), 'avisos' => $cortar($p['avisos']),
        ];
    }
}
