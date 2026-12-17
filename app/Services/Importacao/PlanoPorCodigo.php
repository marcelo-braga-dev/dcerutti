<?php

namespace App\Services\Importacao;

use App\Enums\ModoImportacao;
use App\Models\Categoria;
use App\Models\Marca;
use App\Models\Produto;
use App\Services\Classificacoes;
use App\Support\Dinheiro;
use App\Support\OpcoesImportacao;
use App\Support\Pecas;
use App\Support\PlanilhaEstoque as P;

/**
 * Compara a planilha por código com o site e diz o que mudaria, sem gravar nada (docs/25). O modo (ModoImportacao) decide
 * o que acontece com o que não está nela. No que está: estoque de cada tamanho = Estoq. − Cond. − Res. EC, menos o que o
 * site vendeu depois que a planilha foi gerada; preço cheio = Preço Venda; peça nova vira produto ou tamanho novo.
 */
class PlanoPorCodigo
{
    /** Mudança de preço que merece um aviso: 50% para cima ou para baixo. */
    private const SALTO_DE_PRECO = 0.5;

    public function __construct(private Classificacoes $classificacoes, private MarcasDaPlanilha $marcas, private VendasDepoisDaPlanilha $vendas) {}

    private static function chave(string $t): string
    {
        return trim(mb_strtolower(P::semAcento($t)));
    }

    public function planejar(array $linhas, array $regras, array $salvas = [], OpcoesImportacao $opcoes = new OpcoesImportacao, array $marcasAgora = []): array
    {
        $corrige = $opcoes->modo->corrige();
        $fornecedoresDaPlanilha = [];
        $fornecedoresIgnorados = [];
        foreach ([...$salvas, ...$regras] as $nome => $regra) {
            if ($regra['ignorar'] ?? false) {
                $fornecedoresIgnorados[self::chave((string) $nome)] = true;
            } elseif ($nome !== '' && isset($regras[$nome])) {
                $fornecedoresDaPlanilha[self::chave((string) $nome)] = true;
            }
        }
        $produtos = Produto::query()->with(['marca:id,nome', 'variantes' => fn ($q) => $q->orderBy('id')])->orderBy('id')->get();
        $vendidas = $opcoes->estoque && $opcoes->vendas ? $this->vendas->desde($opcoes->geradaEm) : [];
        $vendasDescontadas = [];
        $categoriasAtuais = $this->classificacoes->nomesDaPlanilha();
        $avisos = [];
        $ignoradas = [];
        $porCodigo = [];
        $marcasDaReferencia = [];
        foreach ($produtos as $p) {
            foreach ($p->variantes as $v) {
                if ($v->referenciaLoja) {
                    $marcasDaReferencia[P::chaveFornecedor((string) $p->fornecedor).'|'.$v->referenciaLoja][$p->marca->nome] = true;
                }
                if ($v->codigoInterno) {
                    $porCodigo[$v->codigoInterno] = [$v, $p];
                }
            }
        }
        $produtoPorId = $produtos->keyBy('id');
        $codigosUsados = array_map(fn ($x) => $x[0]->id, $porCodigo);

        $vistas = [];
        $validas = [];
        $ignorados = [];
        foreach ($linhas as $l) {
            $nova = ! isset($porCodigo[$l['codigo']]);
            $ignorado = (bool) ($regras[$l['fornecedor']]['ignorar'] ?? false);
            $motivo = match (true) {
                $ignorado => 'Fornecedor ignorado',
                isset($vistas[$l['codigo']]) => 'Código repetido na planilha',
                $nova && ! $opcoes->novos => 'Peça nova (cadastro de peças novas desligado)',
                $nova && ! ($l['preco'] > 0) => 'Peça nova sem preço de venda',
                $nova && ($l['descricao'] === '' || $l['fornecedor'] === '') => 'Peça nova sem descrição ou fornecedor',
                default => null,
            };
            if ($motivo) {
                if ($ignorado && ! $nova) {
                    $ignorados[$porCodigo[$l['codigo']][1]->id] = true;
                }
                $ignoradas[] = ['linha' => $l['linha'], 'codigo' => $l['codigo'], 'descricao' => $l['descricao'], 'motivo' => $motivo];

                continue;
            }
            $vistas[$l['codigo']] = true;
            $validas[] = $l;
        }

        $novos = [];
        $mudados = [];
        $variantesNovas = [];
        $variantesMudadas = [];
        $tocados = [];
        $variantesTocadas = [];
        $referencias = array_fill_keys($produtos->pluck('referencia')->all(), true);
        $estoquePorProduto = [];
        $mudar = function ($p, array $dados) use (&$mudados) {
            $mudados[$p->id] ??= ['id' => $p->id, 'referencia' => $p->referencia, 'nome' => $p->nome, 'antes' => [(float) $p->preco, (float) $p->precoCheio], 'dados' => []];
            $mudados[$p->id]['dados'] = [...$mudados[$p->id]['dados'], ...$dados];
        };
        $porTamanho = function (array $ls, $p = null) use (&$avisos) {
            $m = [];
            foreach ($ls as $l) {
                $m[P::tamanho($l['tamanho'])][] = $l;
            }
            $r = [];
            foreach ($m as $tamanho => $grupo) {
                $conhecida = $grupo[0];
                if ($p) {
                    foreach ($grupo as $l) {
                        if ($p->variantes->contains('codigoInterno', $l['codigo'])) {
                            $conhecida = $l;
                            break;
                        }
                    }
                }
                if (count($grupo) > 1) {
                    $avisos[] = "{$grupo[0]['descricao']} ({$tamanho}): ".count($grupo).' códigos para o mesmo tamanho ('.implode(', ', array_column($grupo, 'codigo'))."); estoque somado no código {$conhecida['codigo']}.";
                }
                $ean = null;
                foreach ($grupo as $l) {
                    $ean ??= P::ean($l['codigoBarras']);
                }
                $r[] = ['tamanho' => (string) $tamanho, 'linha' => $conhecida, 'estoque' => array_filter($grupo, fn ($l) => $l['estoque'] !== null) ? (int) array_sum(array_map(P::estoque(...), $grupo)) : null, 'ean' => $ean];
            }

            return $r;
        };

        $marcas = $this->marcas->resolver($validas, fn (array $l) => isset($porCodigo[$l['codigo']]) ? [$porCodigo[$l['codigo']][1]] : [], $marcasAgora);
        $referenciasDaLoja = [];
        $grupos = P::agrupar($validas);
        $coresPorReferencia = [];
        foreach ($grupos as $g) {
            $coresPorReferencia["{$g['fornecedor']}|{$g['referenciaBase']}"][$g['chave']] = true;
        }

        // Tamanho novo de um produto que já está no site, sem nenhum outro tamanho dele na planilha: acha pela referência.
        $naPlanilha = [];
        foreach ($validas as $l) {
            if (isset($porCodigo[$l['codigo']])) {
                $naPlanilha[$porCodigo[$l['codigo']][1]->id] = true;
            }
        }
        $porReferencia = [];
        foreach ($produtos as $p) {
            if ($p->fornecedor && ! isset($naPlanilha[$p->id])) {
                $porReferencia[self::chave($p->fornecedor).'|'.$p->referencia] = $p;
            }
        }

        foreach ($grupos as $g) {
            $destinos = array_map(fn ($l) => isset($porCodigo[$l['codigo']]) ? $porCodigo[$l['codigo']][1]->id : null, $g['linhas']);
            $contagem = array_count_values(array_filter($destinos, fn ($d) => $d !== null));
            arsort($contagem);
            $principal = $contagem ? array_key_first($contagem) : $this->peloNomeDaReferencia($g, $porReferencia)?->id;
            if (! $contagem && $principal && $produtoPorId[$principal]->variantes->isEmpty()) {
                // O cadastro sem tamanhos fica com a primeira cor; as outras viram produtos.
                unset($porReferencia[self::chave($g['fornecedor']).'|'.$produtoPorId[$principal]->referencia]);
            }
            $porDestino = [];
            foreach ($g['linhas'] as $i => $l) {
                $porDestino[(string) ($destinos[$i] ?? $principal ?? '')][] = $l;
            }
            foreach ($porDestino as $destino => $ls) {
                if ($destino === '') {
                    $l = $ls[0];
                    $categoria = P::categoria($l['descricao']);
                    $variantes = array_map(fn ($t) => ['tamanho' => $t['tamanho'], 'ordem' => Pecas::posicaoTamanho($t['tamanho']), 'estoque' => $opcoes->estoque ? (int) $t['estoque'] : 0, 'codigoInterno' => $t['linha']['codigo'], 'ean' => $t['ean'], 'referenciaLoja' => self::referenciaDaLoja($t['linha'])], $porTamanho($ls));
                    $precisaCor = count($coresPorReferencia["{$g['fornecedor']}|{$g['referenciaBase']}"] ?? []) > 1;
                    // Cor nova de uma referência que já está no site: a marca é a das outras cores.
                    $irmas = array_keys($marcasDaReferencia[P::chaveFornecedor($l['fornecedor']).'|'.self::referenciaDaLoja($l)] ?? []);
                    $daReferencia = count($irmas) === 1 && $irmas[0] !== Marca::NAO_INFORMADA ? (string) $irmas[0] : null;
                    $novos[] = [
                        'referencia' => P::referenciaDoProduto($g, $referencias, $precisaCor || $g['referenciaBase'] === ''), 'nome' => P::nome($l),
                        'marca' => P::marcaDoProduto($marcas[MarcasDaPlanilha::chave($l['marca'] ?? '')]['marca'] ?? $daReferencia ?? $regras[$l['fornecedor']]['marca'], $categoria), 'categoria' => $categoriasAtuais[Pecas::normalizar($categoria)] ?? $categoria, 'genero' => P::genero($l['descricao'], $categoria),
                        'estacao' => P::estacao($l['descricao'], $categoria), 'cor' => P::cor($l), 'preco' => P::preco($ls), 'fornecedor' => $l['fornecedor'], 'variantes' => $variantes,
                    ];
                    foreach ($variantes as $v) {
                        $codigosUsados[$v['codigoInterno']] = -1;
                    }

                    continue;
                }
                $p = $produtoPorId[(int) $destino];
                $tocados[$p->id] = true;
                $comPreco = array_values(array_filter($ls, fn ($l) => $l['preco'] > 0));
                $cheio = $opcoes->precos && $comPreco ? P::preco($comPreco) : (float) $p->precoCheio;
                $preco = $cheio === (float) $p->precoCheio ? (float) $p->preco
                    : ((float) $p->preco < (float) $p->precoCheio && (float) $p->preco < $cheio ? (float) $p->preco : $cheio);
                $dados = [];
                if (round((float) $p->precoCheio, 2) !== round($cheio, 2)) {
                    $dados['precoCheio'] = $cheio;
                }
                if (round((float) $p->preco, 2) !== round($preco, 2)) {
                    $dados['preco'] = $preco;
                }
                if (isset($dados['precoCheio']) && (float) $p->precoCheio > 0 && abs($cheio / (float) $p->precoCheio - 1) >= self::SALTO_DE_PRECO) {
                    $avisos[] = "{$p->nome}: preço cheio muda de ".Dinheiro::brl($p->precoCheio).' para '.Dinheiro::brl($cheio).' ('.sprintf('%+d%%', round(($cheio / (float) $p->precoCheio - 1) * 100)).'). Confira antes de importar.';
                }
                if ($ls[0]['fornecedor'] !== '' && $p->fornecedor !== $ls[0]['fornecedor']) {
                    $dados['fornecedor'] = $ls[0]['fornecedor'];
                }
                $marcaRegra = $regras[$ls[0]['fornecedor']]['marca'] ?? null;
                $marcaAntes = $salvas[$ls[0]['fornecedor']]['marca'] ?? null;
                if ($p->fornecedor && $marcaRegra && $marcaAntes && $marcaAntes !== $marcaRegra && ! str_starts_with(self::chave($p->marca->nome), self::chave($marcaRegra))) {
                    $dados['marca'] = P::marcaDoProduto($marcaRegra, '');
                }
                // Peça cadastrada pelo relatório por referência, ainda sem tamanhos: agora dá para saber a cor.
                if ($p->variantes->isEmpty() && ! $p->cor && ($cor = P::cor($ls[0]))) {
                    $dados['cor'] = $cor;
                    if (! str_contains($p->nome, ' - ')) {
                        $dados['nome'] = mb_substr("{$p->nome} - {$cor}", 0, 160);
                    }
                }
                if ($dados) {
                    $mudar($p, $dados);
                }
                $total = $estoquePorProduto[$p->id] ?? 0;
                foreach ($porTamanho($ls, $p) as $t) {
                    $v = $p->variantes->firstWhere('codigoInterno', $t['linha']['codigo']) ?? $p->variantes->first(fn ($x) => $x->tamanho === $t['tamanho'] && ! isset($variantesTocadas[$x->id]));
                    if (! $corrige && $v?->codigoInterno && $v->codigoInterno !== $t['linha']['codigo']) {
                        $avisos[] = "{$p->nome} ({$v->tamanho}): o site usa o código {$v->codigoInterno} e a planilha traz o {$t['linha']['codigo']}; linha {$t['linha']['linha']} não importada.";

                        continue;
                    }
                    $quantidade = $opcoes->estoque ? $t['estoque'] ?? $v?->estoque ?? 0 : $v?->estoque ?? 0;
                    if ($v && $opcoes->estoque && $t['estoque'] !== null && ($saldo = $vendidas[$v->id] ?? 0)) {
                        $quantidade = max(0, $t['estoque'] + $saldo);
                        $vendasDescontadas[] = ['nome' => $p->nome, 'tamanho' => $v->tamanho, 'planilha' => $t['estoque'], 'vendidas' => -$saldo, 'para' => $quantidade];
                    }
                    $total += $quantidade;
                    if (! $v) {
                        if (isset($codigosUsados[$t['linha']['codigo']])) {
                            $avisos[] = "Código {$t['linha']['codigo']} já está em outra peça do site; linha {$t['linha']['linha']} ignorada.";

                            continue;
                        }
                        $variantesNovas[] = ['produtoId' => $p->id, 'nome' => $p->nome, 'tamanho' => $t['tamanho'], 'ordem' => Pecas::posicaoTamanho($t['tamanho']), 'estoque' => $quantidade, 'codigoInterno' => $t['linha']['codigo'], 'ean' => $t['ean'], 'referenciaLoja' => self::referenciaDaLoja($t['linha'])];
                        $codigosUsados[$t['linha']['codigo']] = -1;

                        continue;
                    }
                    $variantesTocadas[$v->id] = true;
                    if (($ref = self::referenciaDaLoja($t['linha'])) && $ref !== $v->referenciaLoja) {
                        $referenciasDaLoja[$v->id] = $ref;
                    }
                    $m = ['id' => $v->id, 'produtoId' => $p->id, 'nome' => $p->nome, 'tamanho' => $v->tamanho, 'de' => $v->estoque, 'para' => $quantidade, 'reservado' => $v->reservado];
                    if ($v->codigoInterno !== $t['linha']['codigo']) {
                        $dono = $codigosUsados[$t['linha']['codigo']] ?? null;
                        if ($dono === null || $dono === $v->id) {
                            $m['codigoInterno'] = $t['linha']['codigo'];
                            if ($v->codigoInterno) {
                                unset($codigosUsados[$v->codigoInterno]);
                            }
                            $codigosUsados[$t['linha']['codigo']] = $v->id;
                        }
                    }
                    if ($t['ean'] && $t['ean'] !== $v->ean) {
                        $m['ean'] = $t['ean'];
                    }
                    if ($m['de'] !== $m['para'] || isset($m['codigoInterno']) || array_key_exists('ean', $m)) {
                        $variantesMudadas[$v->id] = $m;
                    }
                    if ($quantidade < $v->reservado) {
                        $avisos[] = "{$p->nome} ({$v->tamanho}): {$v->reservado} reservada(s) em pedidos do site e só {$quantidade} na planilha.";
                    }
                }
                $estoquePorProduto[$p->id] = $total;
            }
        }

        $cobertura = ['pecas' => 0, 'naPlanilha' => 0, 'produtosFora' => 0, 'pecasFora' => 0];
        foreach ($produtos as $p) {
            $intocavel = isset($ignorados[$p->id]) || ($p->fornecedor && isset($fornecedoresIgnorados[self::chave($p->fornecedor)]));
            $alcance = ! $intocavel && match ($opcoes->modo) {
                ModoImportacao::Atualizacao => false,
                ModoImportacao::Fornecedores => isset($tocados[$p->id]) || ($p->fornecedor && isset($fornecedoresDaPlanilha[self::chave($p->fornecedor)])),
                ModoImportacao::Completa => true,
            };
            if ($p->ativo && ! $intocavel && ($alcance || ! $corrige)) {
                $tem = (int) $p->variantes->sum('estoque');
                $fora = (int) $p->variantes->filter(fn ($v) => ! isset($variantesTocadas[$v->id]))->sum('estoque');
                $cobertura['pecas'] += $tem;
                $cobertura['naPlanilha'] += $tem - $fora;
                $cobertura['pecasFora'] += $fora;
                $cobertura['produtosFora'] += isset($tocados[$p->id]) ? 0 : 1;
            }
            if (! $alcance) {
                // Atualização: nunca desativa; só volta ao site a peça da planilha que estava sem estoque e recebeu.
                if (isset($tocados[$p->id]) && ! $p->ativo && ($estoquePorProduto[$p->id] ?? 0) > 0 && $p->variantes->sum('estoque') === 0) {
                    $mudar($p, ['ativo' => true]);
                }

                continue;
            }
            foreach ($p->variantes as $v) {
                if (! isset($variantesTocadas[$v->id]) && $v->estoque !== 0) {
                    $variantesMudadas[$v->id] = ['id' => $v->id, 'produtoId' => $p->id, 'nome' => $p->nome, 'tamanho' => $v->tamanho, 'de' => $v->estoque, 'para' => 0, 'reservado' => $v->reservado, 'fora' => true];
                }
            }
            $ativo = isset($tocados[$p->id]) && ($estoquePorProduto[$p->id] ?? 0) > 0;
            if ($ativo && ! $p->ativo && $p->variantes->sum('estoque') > 0) {
                $avisos[] = "{$p->nome}: tem estoque, mas foi desativado no painel; continua desativado.";

                continue;
            }
            if ($p->ativo !== $ativo) {
                $mudar($p, ['ativo' => $ativo]);
            }
        }

        $nomesMarcas = Marca::query()->pluck('nome')->map(fn ($n) => self::chave($n))->flip();
        $nomesCategorias = Categoria::query()->pluck('nome')->map(fn ($n) => self::chave($n))->flip();
        $marcasNovas = collect([...array_column($novos, 'marca'), ...array_filter(array_map(fn ($m) => $m['dados']['marca'] ?? null, $mudados))])->unique()->reject(fn ($m) => $nomesMarcas->has(self::chave($m)))->values()->all();
        $categoriasNovas = collect(array_column($novos, 'categoria'))->unique()->reject(fn ($c) => $nomesCategorias->has(self::chave($c)))->values()->all();
        $fornecedores = collect($linhas)->where('fornecedor', '<>', '')->groupBy('fornecedor')->map(fn ($ls, $nome) => ['nome' => $nome, ...$regras[$nome], 'novo' => ! array_key_exists($nome, $salvas), 'skus' => $ls->count(), 'pecas' => $ls->sum('estoque')])
            ->sortByDesc('pecas')->values()->all();

        $antes = $produtos->where('ativo', true)->sum(fn ($p) => $p->variantes->sum('estoque'));
        $desativados = array_keys(array_filter($mudados, fn ($m) => ($m['dados']['ativo'] ?? null) === false));
        $ativados = array_keys(array_filter($mudados, fn ($m) => ($m['dados']['ativo'] ?? null) === true));
        $depois = 0;
        foreach ($produtos as $p) {
            if (in_array($p->id, $ativados, true) || ($p->ativo && ! in_array($p->id, $desativados, true))) {
                foreach ($p->variantes as $v) {
                    $depois += $variantesMudadas[$v->id]['para'] ?? $v->estoque;
                }
            }
        }
        $depois += array_sum(array_column($variantesNovas, 'estoque')) + array_sum(array_map(fn ($n) => array_sum(array_column($n['variantes'], 'estoque')), $novos));

        return [
            'modo' => $opcoes->modo->value, 'opcoes' => $opcoes->paraTela(), 'cobertura' => $cobertura,
            'linhas' => count($linhas), 'ignoradas' => $ignoradas, 'fornecedores' => $fornecedores, 'produtosNovos' => $novos, 'produtosMudados' => array_values($mudados),
            'marcas' => array_values($marcas), 'custos' => [], 'vendasDescontadas' => $vendasDescontadas, 'referenciasDaLoja' => $referenciasDaLoja,
            'variantesNovas' => $variantesNovas, 'variantesMudadas' => array_values($variantesMudadas), 'marcasNovas' => $marcasNovas, 'categoriasNovas' => $categoriasNovas, 'avisos' => $avisos,
            'totais' => ['pecasPlanilha' => array_sum(array_column($linhas, 'estoque')), 'valorPlanilha' => round(array_sum(array_map(fn ($l) => $l['estoque'] * $l['preco'], $linhas)), 2), 'pecasSiteAntes' => (int) $antes, 'pecasSiteDepois' => $depois],
        ];
    }

    private static function referenciaDaLoja(array $l): ?string
    {
        return $l['referencia'] === '' ? null : mb_substr($l['referencia'], 0, 60);
    }

    /**
     * O produto do site com a mesma referência, fornecedor e cor. Sem certeza da cor, ninguém: o produto entra como novo.
     *
     * @param  array<string, Produto>  $porReferencia
     */
    private function peloNomeDaReferencia(array $g, array $porReferencia): ?Produto
    {
        // Uma linha só: "5023G" no tamanho G pode ser a referência inteira, e não "5023" com o tamanho no fim.
        $inteira = trim($g['linhas'][0]['referencia']);
        if ($inteira !== $g['referenciaBase'] && ($p = $this->peloNomeDaReferencia([...$g, 'referenciaBase' => $inteira], $porReferencia))) {
            return $p;
        }
        $l = $g['linhas'][0];
        $ocupadas = [];
        $comCor = $porReferencia[self::chave($g['fornecedor']).'|'.P::referenciaDoProduto($g, $ocupadas, true)] ?? null;
        $ocupadas = [];
        $semCor = $porReferencia[self::chave($g['fornecedor']).'|'.P::referenciaDoProduto($g, $ocupadas, false)] ?? null;
        if ($semCor?->variantes->isEmpty()) {
            return $semCor;
        }
        $cor = self::chave((string) $g['cor']);
        foreach (array_filter([$comCor, $semCor]) as $p) {
            if (self::chave((string) $p->cor) === $cor && ($cor !== '' || $l['codigoCor'] === '' || $p === $comCor)) {
                return $p;
            }
        }

        return null;
    }
}
