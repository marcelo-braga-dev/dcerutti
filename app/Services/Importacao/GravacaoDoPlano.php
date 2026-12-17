<?php

namespace App\Services\Importacao;

use App\Enums\AreaAlteracao;
use App\Enums\OrigemPreco;
use App\Enums\SituacaoImportacao;
use App\Models\Categoria;
use App\Models\Custo;
use App\Models\ImportacaoEstoque as Registro;
use App\Models\Marca;
use App\Models\MovimentoEstoque;
use App\Models\Produto;
use App\Models\Variante;
use App\Services\Catalogo;
use App\Services\Config;
use App\Services\HistoricoDeAlteracoes;
use App\Services\HistoricoDePreco;
use App\Support\PlanilhaEstoque as P;
use Illuminate\Support\Facades\DB;

/**
 * Grava o plano da importação, tudo ou nada: produtos, tamanhos, preços, custos, estoque com movimentos, marcas, regras dos
 * fornecedores e a conclusão do registro vão na mesma transação, com o antes de cada coisa, para desfazer (docs/25).
 */
class GravacaoDoPlano
{
    public function __construct(private Config $config, private Catalogo $catalogo, private MarcasDaPlanilha $marcas) {}

    private static function chave(string $t): string
    {
        return trim(mb_strtolower(P::semAcento($t)));
    }

    private static function slug(string $t): string
    {
        return trim((string) preg_replace('/[^a-z0-9]+/', '-', self::chave($t)), '-');
    }

    /**
     * @param  array<string, mixed>  $p  o plano
     * @param  array<string, mixed>  $resumo
     * @param  array<string, array{marca: string, ignorar: bool}>  $regras  as dos fornecedores da planilha
     *
     * @throws SiteMudou se uma peça do plano já não é a que ele viu
     */
    public function gravar(Registro $registro, array $p, array $resumo, array $regras, ?string $usuarioId): void
    {
        $nomeOriginal = $registro->nomeOriginal;
        $obs = "Importação da planilha {$nomeOriginal}";
        HistoricoDeAlteracoes::comOrigem("Planilha {$nomeOriginal}", fn () => DB::transaction(function () use ($registro, $p, $resumo, $regras, $usuarioId, $obs) {
            $marcas = Marca::query()->get(['id', 'nome'])->mapWithKeys(fn ($m) => [self::chave($m->nome) => $m->id])->all();
            foreach ($p['marcasNovas'] as $nome) {
                $s = self::slug($nome) ?: 'marca';
                for ($n = 2; Marca::query()->where('slug', $s)->exists(); $n++) {
                    $s = (self::slug($nome) ?: 'marca')."-{$n}";
                }
                $marcas[self::chave($nome)] = Marca::query()->create(['nome' => $nome, 'slug' => $s])->id;
            }
            $categorias = Categoria::query()->get(['id', 'nome'])->mapWithKeys(fn ($c) => [self::chave($c->nome) => $c->id])->all();
            foreach ($p['categoriasNovas'] as $nome) {
                $s = self::slug($nome) ?: 'categoria';
                for ($n = 2; Categoria::query()->where('slug', $s)->exists(); $n++) {
                    $s = (self::slug($nome) ?: 'categoria')."-{$n}";
                }
                $categorias[self::chave($nome)] = Categoria::query()->create(['nome' => $nome, 'slug' => $s])->id;
            }
            $precosAntes = Produto::query()->whereIn('id', array_column($p['produtosMudados'], 'id'))->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            foreach ($p['produtosMudados'] as $m) {
                $atual = $precosAntes[$m['id']] ?? null;
                if (! $atual || [round((float) $atual->preco, 2), round((float) $atual->precoCheio, 2)] !== [round($m['antes'][0], 2), round($m['antes'][1], 2)]) {
                    throw new SiteMudou;
                }
            }
            $movimentos = [];
            $agora = now();
            $mov = fn (int $varianteId, int $delta, string $motivo) => ['varianteId' => $varianteId, 'delta' => $delta, 'motivo' => $motivo, 'observacao' => $obs, 'usuarioId' => $usuarioId, 'criadoEm' => $agora];
            // Estoque de agora, travado: uma venda depois do cálculo não pode ser apagada pelo número da planilha.
            $codigos = Variante::query()->whereIn('id', array_column($p['variantesMudadas'], 'id'))->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            foreach ($p['variantesMudadas'] as $v) {
                if (($codigos[$v['id']]->estoque ?? null) !== $v['de']) {
                    throw new SiteMudou;
                }
            }
            $desfazer = ['produtos' => [], 'variantes' => [], 'produtosNovos' => [], 'variantesNovas' => [], 'custos' => []];
            // Primeiro libera os códigos que vão mudar de dono (o código é único).
            foreach ($p['variantesMudadas'] as $v) {
                if (! empty($v['codigoInterno'])) {
                    $dono = Variante::query()->where('codigoInterno', $v['codigoInterno'])->whereKeyNot($v['id'])->value('id');
                    if ($dono) {
                        Variante::query()->whereKey($dono)->update(['codigoInterno' => null]);
                        // Se o dono também muda, o "antes" dele já foi lido acima, com o código.
                        if (! isset($codigos[$dono])) {
                            $desfazer['variantes'][] = ['id' => $dono, 'de' => ['codigoInterno' => $v['codigoInterno']], 'para' => ['codigoInterno' => null]];
                        }
                    }
                }
            }
            $mudancasDePreco = [];
            foreach ($p['produtosMudados'] as $m) {
                $dados = $m['dados'];
                if ((array_key_exists('preco', $dados) || array_key_exists('precoCheio', $dados)) && ($antes = $precosAntes[$m['id']] ?? null)) {
                    $mudancasDePreco[] = ['produtoId' => $m['id'], 'de' => [(float) $antes->preco, (float) $antes->precoCheio], 'para' => [(float) ($dados['preco'] ?? $antes->preco), (float) ($dados['precoCheio'] ?? $antes->precoCheio)]];
                }
                if (isset($dados['marca'])) {
                    $dados['marcaId'] = $marcas[self::chave($dados['marca'])];
                    unset($dados['marca']);
                }
                if ($peca = $precosAntes[$m['id']] ?? null) {
                    $desfazer['produtos'][] = ['id' => $peca->id, 'de' => array_intersect_key($peca->getAttributes(), $dados), 'para' => $dados];
                    $peca->update($dados);
                }
            }
            HistoricoDePreco::registrar($mudancasDePreco, OrigemPreco::Planilha, $usuarioId);
            $noEstoque = [];
            foreach ($p['variantesMudadas'] as $v) {
                $atual = $codigos[$v['id']];
                $novo = ['estoque' => $v['para'], ...(empty($v['codigoInterno']) ? [] : ['codigoInterno' => $v['codigoInterno']]), ...(array_key_exists('ean', $v) ? ['ean' => $v['ean']] : [])];
                $desfazer['variantes'][] = ['id' => $v['id'], 'de' => array_intersect_key($atual->getAttributes(), $novo), 'para' => $novo];
                $noEstoque[] = ['produtoId' => $v['produtoId'], 'campos' => self::mudancasDoTamanho($v, $atual)];
                Variante::query()->whereKey($v['id'])->update($novo);
                if ($v['para'] !== $v['de']) {
                    $movimentos[] = $mov($v['id'], $v['para'] - $v['de'], 'ajuste');
                }
            }
            foreach ($p['variantesNovas'] as $v) {
                $c = Variante::query()->create(['produtoId' => $v['produtoId'], 'tamanho' => $v['tamanho'], 'ordem' => $v['ordem'], 'estoque' => $v['estoque'], 'codigoInterno' => $v['codigoInterno'], 'ean' => $v['ean'], 'referenciaLoja' => $v['referenciaLoja']]);
                $desfazer['variantesNovas'][] = ['id' => $c->id, 'estoque' => $v['estoque']];
                $noEstoque[] = ['produtoId' => $v['produtoId'], 'campos' => [['campo' => "Estoque (tam. {$v['tamanho']})", 'de' => null, 'para' => (string) $v['estoque']]], 'detalhe' => 'Tamanho novo'];
                if ($v['estoque']) {
                    $movimentos[] = $mov($c->id, $v['estoque'], 'entrada');
                }
            }
            HistoricoDeAlteracoes::produtos(AreaAlteracao::Estoque, $noEstoque, $usuarioId);
            foreach ($p['produtosNovos'] as $n) {
                $criado = Produto::query()->create([
                    'referencia' => $n['referencia'], 'nome' => $n['nome'], 'marcaId' => $marcas[self::chave($n['marca'])], 'categoriaId' => $categorias[self::chave($n['categoria'])],
                    'genero' => $n['genero'], 'estacao' => $n['estacao'], 'cor' => $n['cor'], 'preco' => $n['preco'], 'precoCheio' => $n['preco'], 'fornecedor' => $n['fornecedor'],
                    'ativo' => collect($n['variantes'])->contains(fn ($v) => $v['estoque'] > 0),
                ]);
                $desfazer['produtosNovos'][] = $criado->id;
                if (isset($n['custo'])) {
                    Custo::query()->create(['produtoId' => $criado->id, 'valor' => $n['custo']]);
                }
                foreach ($n['variantes'] as $v) {
                    $c = Variante::query()->create([...$v, 'produtoId' => $criado->id]);
                    $desfazer['variantesNovas'][] = ['id' => $c->id, 'estoque' => $v['estoque']];
                    if ($v['estoque']) {
                        $movimentos[] = $mov($c->id, $v['estoque'], 'entrada');
                    }
                }
            }
            foreach (array_chunk($movimentos, 500) as $lote) {
                MovimentoEstoque::query()->insert($lote);
            }
            foreach ($p['custos'] as $c) {
                Custo::query()->updateOrCreate(['produtoId' => $c['produtoId']], ['valor' => $c['para']]);
                $desfazer['custos'][] = ['produtoId' => $c['produtoId'], 'de' => $c['de'], 'para' => $c['para']];
            }
            foreach ($p['referenciasDaLoja'] ?? [] as $id => $ref) {
                Variante::query()->whereKey($id)->update(['referenciaLoja' => $ref]);
            }
            $desfazer['marcas'] = $this->marcas->guardar($p['marcas'], $usuarioId);
            $desfazer['regras'] = $this->guardarRegras($regras);

            $registro->update(['situacao' => SituacaoImportacao::Concluida, 'concluidaEm' => now(), 'usuarioId' => $usuarioId, 'resumo' => $resumo, 'mudancas' => $desfazer]);
        }));
        $this->catalogo->invalidar();
    }

    /**
     * Guarda a marca de cada fornecedor, e se ele é ignorado, para as próximas planilhas.
     *
     * @param  array<string, array{marca: string, ignorar: bool}>  $regras
     * @return list<array{nome: string, de: ?array, para: array}> o que mudou, para desfazer
     */
    private function guardarRegras(array $regras): array
    {
        $salvas = (array) ($this->config->get('fornecedores') ?? []);
        $mudou = [];
        foreach ($regras as $nome => $regra) {
            if (($salvas[$nome] ?? null) != $regra) {
                $mudou[] = ['nome' => (string) $nome, 'de' => $salvas[$nome] ?? null, 'para' => $regra];
            }
        }
        if ($mudou) {
            $this->config->salvar(['fornecedores' => [...$salvas, ...$regras]]);
        }

        return $mudou;
    }

    /** O que a planilha muda num tamanho, para o histórico de alterações. @return list<array{campo: string, de: ?string, para: ?string}> */
    private static function mudancasDoTamanho(array $v, ?Variante $antes): array
    {
        $campos = $v['de'] === $v['para'] ? [] : [['campo' => "Estoque (tam. {$v['tamanho']})", 'de' => (string) $v['de'], 'para' => (string) $v['para']]];
        foreach (['codigoInterno' => 'Código', 'ean' => 'EAN'] as $campo => $rotulo) {
            if (! empty($v[$campo]) && $v[$campo] !== $antes?->$campo) {
                $campos[] = ['campo' => "{$rotulo} (tam. {$v['tamanho']})", 'de' => $antes?->$campo, 'para' => $v[$campo]];
            }
        }

        return $campos;
    }
}
