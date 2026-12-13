<?php

namespace App\Services;

use App\Enums\AreaAlteracao;
use App\Enums\OrigemPreco;
use App\Models\HistoricoPreco;
use App\Models\Promocao;
use App\Support\Datas;
use App\Support\Dinheiro;

/**
 * Histórico de preço (docs/06): cada mudança de preço ou de preço cheio de um produto, com a origem e quem fez. Aparece
 * na ficha do produto, para quem edita o catálogo (sem custo: o histórico só tem preço de venda).
 */
class HistoricoDePreco
{
    /**
     * Grava as mudanças que de fato mudaram algo. `de` nulo: produto novo.
     *
     * @param  list<array{produtoId: int, de: array{0: float, 1: float}|null, para: array{0: float, 1: float}}>  $mudancas
     */
    public static function registrar(array $mudancas, OrigemPreco $origem, ?string $usuarioId, ?int $promocaoId = null): void
    {
        $agora = now()->format('Y-m-d H:i:s.v');
        $linhas = [];
        foreach ($mudancas as $m) {
            [$preco, $cheio] = [round((float) $m['para'][0], 2), round((float) $m['para'][1], 2)];
            $de = $m['de'] === null ? null : [round((float) $m['de'][0], 2), round((float) $m['de'][1], 2)];
            if ($de !== null && $de[0] === $preco && $de[1] === $cheio) {
                continue;
            }
            $linhas[] = [
                'produtoId' => $m['produtoId'], 'precoDe' => $de[0] ?? null, 'precoCheioDe' => $de[1] ?? null, 'precoPara' => $preco, 'precoCheioPara' => $cheio,
                'origem' => $origem->value, 'promocaoId' => $promocaoId, 'usuarioId' => $usuarioId, 'criadoEm' => $agora,
            ];
        }
        foreach (array_chunk($linhas, 500) as $lote) {
            HistoricoPreco::query()->insert($lote);
        }
        $detalhe = match ($origem) {
            OrigemPreco::Promocao => 'Promoção '.Promocao::query()->whereKey($promocaoId)->value('nome'),
            OrigemPreco::Reajuste => 'Reajuste '.Promocao::query()->whereKey($promocaoId)->value('nome'),
            default => null,
        };
        // Produto novo já entra no histórico com o preço.
        HistoricoDeAlteracoes::produtos(AreaAlteracao::Preco, array_map(fn ($l) => ['produtoId' => $l['produtoId'], 'detalhe' => $detalhe, 'campos' => array_values(array_filter([
            $l['precoDe'] === $l['precoPara'] ? null : HistoricoDeAlteracoes::dinheiro('Preço de venda', $l['precoDe'], $l['precoPara']),
            $l['precoCheioDe'] === $l['precoCheioPara'] ? null : HistoricoDeAlteracoes::dinheiro('Preço cheio', $l['precoCheioDe'], $l['precoCheioPara']),
        ]))], array_values(array_filter($linhas, fn ($l) => $l['precoDe'] !== null))), $usuarioId);
    }

    /**
     * As mudanças mais recentes de um produto, para a ficha.
     *
     * @return list<array{em: string, dia: string, de: ?string, para: string, origem: string, quem: ?string, promocao: ?array{id: int, nome: string}}>
     */
    public static function doProduto(int $produtoId, int $limite = 30): array
    {
        $rotulo = ['painel' => 'No painel', 'planilha' => 'Planilha', 'promocao' => 'Promoção', 'reajuste' => 'Reajuste'];
        $texto = fn (?float $preco, ?float $cheio) => $preco === null ? null : Dinheiro::brl($preco).($cheio !== null && $cheio > $preco ? ' (de '.Dinheiro::brl($cheio).')' : '');

        return HistoricoPreco::query()->where('produtoId', $produtoId)->with(['usuario:id,name', 'promocao:id,nome'])->orderByDesc('criadoEm')->orderByDesc('id')->limit($limite)->get()
            ->map(fn (HistoricoPreco $h) => [
                'em' => $h->criadoEm->toIso8601String(), 'dia' => Datas::formatar($h->criadoEm),
                'de' => $texto($h->precoDe === null ? null : (float) $h->precoDe, $h->precoCheioDe === null ? null : (float) $h->precoCheioDe),
                'para' => (string) $texto((float) $h->precoPara, (float) $h->precoCheioPara),
                'origem' => $rotulo[$h->origem->value], 'quem' => $h->usuario?->name,
                'promocao' => $h->promocao ? ['id' => $h->promocao->id, 'nome' => $h->promocao->nome] : null,
            ])->all();
    }
}
