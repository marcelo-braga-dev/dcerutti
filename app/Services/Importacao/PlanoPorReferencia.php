<?php

namespace App\Services\Importacao;

use App\Enums\ModoImportacao;
use App\Models\Categoria;
use App\Models\Custo;
use App\Models\Marca;
use App\Models\Produto;
use App\Services\Classificacoes;
use App\Support\Dinheiro;
use App\Support\OpcoesImportacao;
use App\Support\Pecas;
use App\Support\PlanilhaEstoque as P;

/**
 * O relatório da loja por referência e marca, sem código nem tamanho (docs/25): corrige custo e marca das peças do site e
 * cadastra as que faltam, inativas e sem tamanhos. Nunca mexe no estoque. O plano tem o mesmo formato do
 * PlanoPorCodigo::planejar, e é a GravacaoDoPlano que grava.
 */
class PlanoPorReferencia
{
    /** Uma marca em tão poucas linhas, num fornecedor com tantas de outra, é engano de digitação da loja. */
    private const MARCA_SOLTA = [2, 20];

    public function __construct(private Classificacoes $classificacoes, private MarcasDaPlanilha $marcas) {}

    /**
     * @param  list<array<string, mixed>>  $linhas
     * @param  array<string, array{marca: string, ignorar: bool}>  $regras
     * @param  array<string, array{marca: string, ignorar: bool}>  $salvas
     * @param  array<string, string>  $escolhas
     * @return array<string, mixed>
     */
    public function planejar(array $linhas, array $regras, array $salvas, OpcoesImportacao $opcoes, array $escolhas = []): array
    {
        $produtos = Produto::query()->with(['marca', 'variantes' => fn ($q) => $q->orderBy('id'), 'custo'])->orderBy('id')->get();
        $porReferencia = [];
        foreach ($produtos as $p) {
            $f = P::chaveFornecedor((string) $p->fornecedor);
            foreach ($f === '' ? [] : [$p->referencia, ...$p->variantes->pluck('referenciaLoja')->filter()] as $ref) {
                $porReferencia["{$f}|".self::chaveRef($ref)][$p->id] = $p;
            }
        }
        $doSite = fn (array $l): array => array_values($porReferencia[P::chaveFornecedor($l['fornecedor']).'|'.self::chaveRef($l['referencia'])] ?? []);

        $validas = [];
        $ignoradas = [];
        foreach ($linhas as $l) {
            $motivo = match (true) {
                (bool) ($regras[$l['fornecedor']]['ignorar'] ?? false) => 'Fornecedor ignorado',
                $l['fornecedor'] === '' || self::chaveRef($l['referencia']) === '' => 'Sem fornecedor ou referência',
                ! $doSite($l) && ! $opcoes->novos => 'Peça nova (cadastro de peças novas desligado)',
                ! $doSite($l) && (! ($l['preco'] > 0) || $l['descricao'] === '') => 'Peça nova sem preço ou descrição',
                default => null,
            };
            if ($motivo) {
                $ignoradas[] = ['linha' => $l['linha'], 'codigo' => $l['referencia'], 'descricao' => $l['descricao'], 'motivo' => $motivo];
            } else {
                $validas[] = $l;
            }
        }
        $marcas = $this->marcas->resolver($validas, $doSite, $escolhas);
        $regras = self::aprenderRegras($regras, $salvas, $validas, $marcas);
        $avisos = [];
        $soltas = $this->marcasSoltas($validas, $marcas);

        $linhasDoProduto = [];
        $novas = [];
        foreach ($validas as $l) {
            foreach ($doSite($l) as $p) {
                $linhasDoProduto[$p->id][] = $l;
            }
            if (! $doSite($l)) {
                $novas[P::chaveFornecedor($l['fornecedor']).'|'.self::chaveRef($l['referencia'])][] = $l;
            }
        }

        $mudados = [];
        $custos = [];
        foreach ($produtos as $p) {
            if (! $ls = $linhasDoProduto[$p->id] ?? null) {
                continue;
            }
            $dados = [];
            if ($opcoes->marcas && ($marca = $this->marcaDaPeca($p, $ls, $marcas, $soltas, $avisos)) !== null) {
                $dados['marca'] = $marca;
            }
            $precos = array_values(array_filter($ls, fn ($l) => $l['preco'] > 0));
            if ($opcoes->precos && $precos && round(P::preco($precos), 2) !== round((float) $p->precoCheio, 2)) {
                $dados['precoCheio'] = $cheio = P::preco($precos);
                $preco = (float) $p->preco < (float) $p->precoCheio && (float) $p->preco < $cheio ? (float) $p->preco : $cheio;
                if ($preco !== (float) $p->preco) {
                    $dados['preco'] = $preco;
                }
            }
            if ($dados) {
                $mudados[] = ['id' => $p->id, 'referencia' => $p->referencia, 'nome' => $p->nome, 'antes' => [(float) $p->preco, (float) $p->precoCheio], 'marcaAntes' => $p->marca->nome, 'dados' => $dados];
            }
            $custo = $opcoes->custos ? $this->custo($ls, "{$p->referencia} · {$p->nome}", $avisos) : null;
            $tinha = $p->custo ? (float) $p->custo->valor : null;
            if ($custo !== null && ($tinha === null || round($tinha, 2) !== $custo)) {
                $custos[] = ['produtoId' => $p->id, 'referencia' => $p->referencia, 'nome' => $p->nome, 'de' => $tinha, 'para' => $custo];
            }
        }

        $ocupadas = array_fill_keys($produtos->pluck('referencia')->all(), true);
        $categoriasAtuais = $this->classificacoes->nomesDaPlanilha();
        $novos = [];
        foreach ($novas as $ls) {
            $l = ['tamanho' => '', 'codigoCor' => '', 'corVisual' => '', ...$ls[0]];
            $categoria = P::categoria($l['descricao']);
            $achada = $marcas[MarcasDaPlanilha::chave($l['marca'])]['marca'] ?? null;
            $novos[] = [
                'referencia' => P::referenciaDoProduto(['referenciaBase' => $l['referencia'], 'cor' => null, 'linhas' => [$l]], $ocupadas, false), 'nome' => P::nome($l),
                'marca' => P::marcaDoProduto($achada ?? $regras[$l['fornecedor']]['marca'], $categoria), 'categoria' => $categoriasAtuais[Pecas::normalizar($categoria)] ?? $categoria,
                'genero' => P::genero($l['descricao'], $categoria), 'estacao' => P::estacao($l['descricao'], $categoria), 'cor' => null, 'preco' => P::preco($ls), 'fornecedor' => $l['fornecedor'],
                'variantes' => [], 'pecas' => array_sum(array_column($ls, 'estoque')), 'custo' => $opcoes->custos ? $this->custo($ls, "{$l['referencia']} · {$l['descricao']}", $avisos) : null,
            ];
        }

        $chave = fn (string $t) => trim(mb_strtolower(P::semAcento($t)));
        $nomesMarcas = Marca::query()->pluck('nome')->map($chave)->flip();
        $nomesCategorias = Categoria::query()->pluck('nome')->map($chave)->flip();
        $noSite = (int) $produtos->where('ativo', true)->sum(fn ($p) => $p->variantes->sum('estoque'));
        $ativos = $produtos->where('ativo', true);

        return [
            'modo' => ModoImportacao::Cadastro->value, 'regras' => $regras, 'opcoes' => $opcoes->paraTela(),
            'cobertura' => ['pecas' => $ativos->count(), 'naPlanilha' => $ativos->filter(fn ($p) => isset($linhasDoProduto[$p->id]))->count(), 'produtosFora' => $ativos->reject(fn ($p) => isset($linhasDoProduto[$p->id]))->count(), 'pecasFora' => 0],
            'linhas' => count($linhas), 'ignoradas' => $ignoradas, 'marcas' => array_values($marcas),
            'fornecedores' => collect($linhas)->where('fornecedor', '<>', '')->groupBy('fornecedor')->map(fn ($ls, $nome) => ['nome' => $nome, ...$regras[$nome], 'novo' => ! array_key_exists($nome, $salvas), 'skus' => $ls->count(), 'pecas' => $ls->sum('estoque')])->sortByDesc('pecas')->values()->all(),
            'produtosNovos' => $novos, 'produtosMudados' => $mudados, 'variantesNovas' => [], 'variantesMudadas' => [], 'custos' => $custos,
            'marcasNovas' => collect([...array_column($novos, 'marca'), ...array_filter(array_map(fn ($m) => $m['dados']['marca'] ?? null, $mudados))])->unique()->reject(fn ($m) => $nomesMarcas->has($chave($m)))->values()->all(),
            'categoriasNovas' => collect(array_column($novos, 'categoria'))->unique()->reject(fn ($c) => $nomesCategorias->has($chave($c)))->values()->all(),
            'avisos' => array_values(array_unique($avisos)),
            'totais' => ['pecasPlanilha' => array_sum(array_column($linhas, 'estoque')), 'valorPlanilha' => round(array_sum(array_map(fn ($l) => $l['estoque'] * $l['preco'], $linhas)), 2), 'pecasSiteAntes' => $noSite, 'pecasSiteDepois' => $noSite],
        ];
    }

    /**
     * O fornecedor sem marca, ou com a marca tirada do nome dele, passa a ter a da planilha quando ela é uma só: a
     * próxima planilha por código não traz a marca.
     *
     * @return array<string, array{marca: string, ignorar: bool}>
     */
    private static function aprenderRegras(array $regras, array $salvas, array $linhas, array $marcas): array
    {
        $achadas = [];
        foreach ($linhas as $l) {
            if ($m = $marcas[MarcasDaPlanilha::chave($l['marca'])]['marca'] ?? null) {
                $achadas[$l['fornecedor']][$m] = true;
            }
        }
        foreach ($achadas as $f => $nomes) {
            $palpite = in_array($regras[$f]['marca'], [Marca::NAO_INFORMADA, P::regraPadrao($f)['marca']], true);
            if (count($nomes) === 1 && $palpite && $regras[$f]['marca'] === ($salvas[$f]['marca'] ?? $regras[$f]['marca'])) {
                $regras[$f]['marca'] = (string) array_key_first($nomes);
            }
        }

        return $regras;
    }

    private static function chaveRef(string $t): string
    {
        return (string) preg_replace('/[^A-Z0-9]/', '', P::chaveTexto($t));
    }

    /** Fornecedor e marca que só aparecem por engano. @return array<string, true> */
    private function marcasSoltas(array $linhas, array $marcas): array
    {
        $n = [];
        foreach ($linhas as $l) {
            if ($m = $marcas[MarcasDaPlanilha::chave($l['marca'])]['marca'] ?? null) {
                $n[$l['fornecedor']][$m] = ($n[$l['fornecedor']][$m] ?? 0) + 1;
            }
        }
        $soltas = [];
        foreach ($n as $f => $porMarca) {
            foreach ($porMarca as $m => $q) {
                if ($q <= self::MARCA_SOLTA[0] && max($porMarca) >= self::MARCA_SOLTA[1]) {
                    $soltas["{$f}|{$m}"] = true;
                }
            }
        }

        return $soltas;
    }

    /** A marca nova da peça, ou nulo se não muda. A mais específica do site (Hering Intimates) não volta para a geral (Hering). */
    private function marcaDaPeca(Produto $p, array $ls, array $marcas, array $soltas, array &$avisos): ?string
    {
        $votos = [];
        foreach ($ls as $l) {
            $m = $marcas[MarcasDaPlanilha::chave($l['marca'])]['marca'] ?? null;
            if ($m === null) {
                continue;
            }
            if (isset($soltas["{$l['fornecedor']}|{$m}"]) && ! $p->marca->ehNaoInformada() && $m !== $p->marca->nome) {
                $avisos[] = "{$p->referencia} · {$p->nome}: a planilha diz {$m}, rara em {$l['fornecedor']}; continua {$p->marca->nome}.";

                continue;
            }
            $votos[$m] = ($votos[$m] ?? 0) + max(1, (int) $l['estoque']);
        }
        if (! $votos || isset($votos[$p->marca->nome])) {
            return null;
        }
        arsort($votos);
        $m = (string) array_key_first($votos);

        return str_starts_with(mb_strtolower($p->marca->nome), mb_strtolower($m).' ') ? null : $m;
    }

    /** Custo por peça: o médio das linhas, pesado pela quantidade. Custo que não fica abaixo do preço é engano da loja. */
    private function custo(array $ls, string $titulo, array &$avisos): ?float
    {
        $soma = $pecas = 0;
        foreach ($ls as $l) {
            $custo = $l['custoMedio'] ?? $l['ultimoCusto'];
            if ($custo === null || $custo <= 0.01) {
                continue;
            }
            if ($l['preco'] > 0 && $custo >= $l['preco']) {
                $avisos[] = "{$titulo}: custo de ".Dinheiro::brl($custo).' não é menor que o preço de '.Dinheiro::brl($l['preco']).'; custo não importado.';

                continue;
            }
            $q = max(1, (int) $l['estoque']);
            $soma += $custo * $q;
            $pecas += $q;
        }

        return $pecas ? round($soma / $pecas, 2) : null;
    }
}
