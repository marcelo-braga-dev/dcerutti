<?php

namespace App\Support;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;

/**
 * Canal de venda (docs/31): "online" = pedidos do site e seleções da vendedora pelo WhatsApp; "loja" = caixa da loja
 * física e vendas manuais. Sem canal = todos. Vale em Pedidos, Histórico de vendas e Resultados.
 */
class Canal
{
    public static function doRequest(Request $r): ?string
    {
        return in_array($r->query('canal'), ['online', 'loja'], true) ? $r->query('canal') : null;
    }

    /** Pedidos do canal. */
    public static function pedidos(Builder $q, ?string $canal): Builder
    {
        return match ($canal) {
            'online' => $q->where('origem', '<>', 'balcao'),
            'loja' => $q->where('origem', 'balcao'),
            default => $q,
        };
    }

    /** Vendas do canal (venda manual, sem pedido, conta como loja). */
    public static function vendas(Builder $q, ?string $canal): Builder
    {
        return match ($canal) {
            'online' => $q->whereHas('pedido', fn ($p) => $p->where('origem', '<>', 'balcao')),
            'loja' => $q->where(fn ($w) => $w->whereNull('pedidoId')->orWhereHas('pedido', fn ($p) => $p->where('origem', 'balcao'))),
            default => $q,
        };
    }
}
