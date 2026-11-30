<?php

namespace App\Models;

use App\Enums\SituacaoItem;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Tabela `pedido_item` (gerado de prisma/schema.prisma; mantido à mão daqui em diante).
 * - precoTabela: Preço do catálogo quando a peça entrou no pedido; abaixo dele, `precoUnitario` tem desconto do vendedor.
 * - descontoCupom: Parte do desconto do cupom nesta linha, em R$, para a quantidade toda.
 */
class PedidoItem extends Modelo
{
    protected $table = 'pedido_item';

    public $timestamps = false;

    protected function casts(): array
    {
        return [
            'id' => 'integer',
            'varianteId' => 'integer',
            'produtoId' => 'integer',
            'quantidade' => 'integer',
            'precoUnitario' => 'decimal:2',
            'precoTabela' => 'decimal:2',
            'descontoCupom' => 'decimal:2',
            'custoUnitario' => 'decimal:2',
            'situacao' => SituacaoItem::class,
        ];
    }

    public function pedido(): BelongsTo
    {
        return $this->belongsTo(Pedido::class, 'pedidoId');
    }

    public function variante(): BelongsTo
    {
        return $this->belongsTo(Variante::class, 'varianteId');
    }

    /**
     * Mostra a foto atual de cada peça (a primeira do produto) no lugar da cópia gravada no pedido, que pode ter ficado
     * velha ou vazia. Sem produto ou sem foto, fica a cópia. Uma consulta para todos os itens; não grava nada.
     *
     * @param  iterable<PedidoItem>  $itens
     */
    public static function trocarPelaFotoAtual(iterable $itens): void
    {
        $lista = collect($itens);
        $ids = $lista->pluck('produtoId')->filter()->unique()->values()->all();
        if (! $ids) {
            return;
        }
        $fotos = ProdutoImagem::query()->whereIn('produtoId', $ids)->orderBy('ordem')->orderBy('id')->get(['produtoId', 'url'])
            ->unique('produtoId')->pluck('url', 'produtoId');
        foreach ($lista as $i) {
            if ($url = $fotos[$i->produtoId] ?? null) {
                $i->setAttribute('imagem', $url);
            }
        }
    }
}
