<?php

namespace App\Services\Importacao;

use App\Enums\AreaAlteracao;
use App\Enums\MotivoEstoque;
use App\Enums\OrigemPreco;
use App\Models\Custo;
use App\Models\ImportacaoEstoque as Registro;
use App\Models\MovimentoEstoque;
use App\Models\Produto;
use App\Models\Variante;
use App\Services\Catalogo;
use App\Services\Config;
use App\Services\HistoricoDeAlteracoes;
use App\Services\HistoricoDePreco;
use Illuminate\Support\Facades\DB;

/**
 * Desfaz a última importação da planilha de estoque (docs/25). O estoque volta pela diferença, para não perder as vendas
 * feitas depois; preço, situação, marca, código, regra do fornecedor e nome de marca só voltam se ninguém mexeu neles
 * desde a importação. Peça criada pela
 * planilha não é apagada: fica sem o estoque que ganhou e desativada.
 */
class DesfazerImportacao
{
    public function __construct(private Catalogo $catalogo, private Config $config) {}

    /** Só a última que ainda vale e que guardou as mudanças: desfazer fora de ordem misturaria as importações. */
    public static function idQuePode(): ?string
    {
        $r = Registro::query()->valendo()->orderByDesc('concluidaEm')->selectRaw('id, mudancas IS NOT NULL AS pode')->first();

        return $r?->pode ? $r->id : null;
    }

    /** @return array{erro: string}|array{estoques: int, produtos: int, custos: int, mantidos: int, desativados: int} */
    public function desfazer(string $id, ?string $usuarioId): array
    {
        $trava = Importacoes::trava();
        if (! $trava->get()) {
            return ['erro' => 'Já há uma importação em andamento. Aguarde terminar.'];
        }
        try {
            if (self::idQuePode() !== $id) {
                return ['erro' => 'Só dá para desfazer a última importação, e as mais antigas não guardaram como desfazer.'];
            }
            $registro = Registro::query()->findOrFail($id);
            $conta = HistoricoDeAlteracoes::comOrigem("Planilha desfeita {$registro->nomeOriginal}", fn () => DB::transaction(function () use ($registro, $usuarioId) {
                $conta = $this->voltar($registro, $usuarioId);
                $registro->update(['desfeitaEm' => now(), 'desfeitaPorId' => $usuarioId]);

                return $conta;
            }));
        } finally {
            $trava->release();
        }
        $this->catalogo->invalidar();

        return $conta;
    }

    /** @return array{estoques: int, produtos: int, custos: int, mantidos: int, desativados: int} */
    private function voltar(Registro $registro, ?string $usuarioId): array
    {
        $m = $registro->mudancas;
        $conta = ['estoques' => 0, 'produtos' => 0, 'custos' => 0, 'mantidos' => 0, 'desativados' => 0];
        $mudancas = [...$m['variantes'], ...array_map(fn ($v) => ['id' => $v['id'], 'de' => ['estoque' => 0], 'para' => ['estoque' => $v['estoque']]], $m['variantesNovas'])];
        $variantes = Variante::query()->whereIn('id', array_column($mudancas, 'id'))->orderBy('id')->lockForUpdate()->get()->keyBy('id');
        $movimentos = [];
        $historico = [];
        $codigos = [];
        foreach ($mudancas as $x) {
            if (! $v = $variantes[$x['id']] ?? null) {
                continue;
            }
            $novo = [];
            $campos = [];
            if (array_key_exists('estoque', $x['de'])) {
                $estoque = max(0, $v->estoque - ($x['para']['estoque'] - $x['de']['estoque']));
                if ($estoque !== $v->estoque) {
                    $novo['estoque'] = $estoque;
                    $campos[] = ['campo' => "Estoque (tam. {$v->tamanho})", 'de' => (string) $v->estoque, 'para' => (string) $estoque];
                    $movimentos[] = ['varianteId' => $v->id, 'delta' => $estoque - $v->estoque, 'motivo' => MotivoEstoque::Ajuste->value, 'observacao' => mb_substr("Importação desfeita: {$registro->nomeOriginal}", 0, 190), 'usuarioId' => $usuarioId, 'criadoEm' => now()];
                    $conta['estoques']++;
                }
            }
            if (array_key_exists('ean', $x['de']) && $v->ean === $x['para']['ean']) {
                $novo['ean'] = $x['de']['ean'];
                $campos[] = ['campo' => "EAN (tam. {$v->tamanho})", 'de' => $v->ean, 'para' => $x['de']['ean']];
            }
            if (array_key_exists('codigoInterno', $x['de']) && $v->codigoInterno === $x['para']['codigoInterno']) {
                // O código é único: primeiro solta todos, depois devolve cada um.
                $novo['codigoInterno'] = null;
                $codigos[$v->id] = $x['de']['codigoInterno'];
                $campos[] = ['campo' => "Código (tam. {$v->tamanho})", 'de' => $v->codigoInterno, 'para' => $x['de']['codigoInterno']];
            }
            if ($novo) {
                Variante::query()->whereKey($v->id)->update($novo);
                $historico[] = ['produtoId' => $v->produtoId, 'campos' => $campos];
            }
        }
        foreach (array_filter($codigos) as $id => $codigo) {
            if (Variante::query()->where('codigoInterno', $codigo)->exists()) {
                $conta['mantidos']++;
            } else {
                Variante::query()->whereKey($id)->update(['codigoInterno' => $codigo]);
            }
        }
        foreach (array_chunk($movimentos, 500) as $lote) {
            MovimentoEstoque::query()->insert($lote);
        }
        HistoricoDeAlteracoes::produtos(AreaAlteracao::Estoque, $historico, $usuarioId);

        $produtos = Produto::query()->whereIn('id', [...array_column($m['produtos'], 'id'), ...$m['produtosNovos']])->get()->keyBy('id');
        $precos = [];
        foreach ($m['produtos'] as $x) {
            if (! $p = $produtos[$x['id']] ?? null) {
                continue;
            }
            $volta = array_filter($x['de'], fn ($campo) => self::igual($p->getAttributes()[$campo] ?? null, $x['para'][$campo]), ARRAY_FILTER_USE_KEY);
            $conta['mantidos'] += count($x['de']) - count($volta);
            if (! $volta) {
                continue;
            }
            $antes = [(float) $p->preco, (float) $p->precoCheio];
            $p->update($volta);
            $precos[] = ['produtoId' => $p->id, 'de' => $antes, 'para' => [(float) $p->preco, (float) $p->precoCheio]];
            $conta['produtos']++;
        }
        foreach ($m['custos'] ?? [] as $x) {
            $custo = Custo::query()->find($x['produtoId']);
            if (! $custo || ! self::igual($custo->valor, $x['para'])) {
                $conta['mantidos']++;
            } elseif ($x['de'] === null) {
                $custo->delete();
                $conta['custos']++;
            } else {
                $custo->update(['valor' => $x['de']]);
                $conta['custos']++;
            }
        }
        MarcasDaPlanilha::voltar($m['marcas'] ?? []);
        $this->voltarRegras($m['regras'] ?? []);
        HistoricoDePreco::registrar($precos, OrigemPreco::Planilha, $usuarioId);
        foreach ($m['produtosNovos'] as $id) {
            if ($produtos[$id]->ativo ?? false) {
                $produtos[$id]->update(['ativo' => false]);
                $conta['desativados']++;
            }
        }

        return $conta;
    }

    /** @param list<array{nome: string, de: ?array, para: array}> $mudancas */
    private function voltarRegras(array $mudancas): void
    {
        $regras = $antes = (array) ($this->config->get('fornecedores') ?? []);
        foreach ($mudancas as $m) {
            if (($regras[$m['nome']] ?? null) == $m['para']) {
                if ($m['de'] === null) {
                    unset($regras[$m['nome']]);
                } else {
                    $regras[$m['nome']] = $m['de'];
                }
            }
        }
        if ($regras !== $antes) {
            $this->config->salvar(['fornecedores' => $regras]);
        }
    }

    /** O banco devolve "119.90" e 1; a importação guardou 119.9 e true. */
    private static function igual(mixed $atual, mixed $gravado): bool
    {
        return is_numeric($atual) && (is_numeric($gravado) || is_bool($gravado)) ? round((float) $atual, 2) === round((float) $gravado, 2) : (string) $atual === (string) $gravado;
    }
}
