<?php

namespace App\Services\Importacao;

use App\Enums\MotivoEstoque;
use App\Models\MovimentoEstoque;
use DateTimeInterface;

/**
 * O que o site vendeu (ou recebeu de volta de um estorno) depois que a planilha foi gerada. A planilha não tem como
 * saber: gravar o número dela puro poria à venda de novo uma peça que já saiu (docs/25).
 */
class VendasDepoisDaPlanilha
{
    /** @return array<int, int> id do tamanho → saldo (negativo: vendeu) */
    public function desde(?DateTimeInterface $geradaEm): array
    {
        if (! $geradaEm) {
            return [];
        }

        return MovimentoEstoque::query()->whereIn('motivo', [MotivoEstoque::Venda, MotivoEstoque::Estorno])->where('criadoEm', '>', $geradaEm)
            ->groupBy('varianteId')->selectRaw('varianteId, SUM(delta) AS saldo')->havingRaw('SUM(delta) <> 0')->pluck('saldo', 'varianteId')->map(fn ($s) => (int) $s)->all();
    }
}
