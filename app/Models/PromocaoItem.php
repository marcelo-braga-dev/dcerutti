<?php

namespace App\Models;

use App\Enums\SituacaoItemPromocao;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Tabela `promocao_item`: uma peça da promoção, com o "de", o "por" e o preço de antes do início. */
class PromocaoItem extends Modelo
{
    protected $table = 'promocao_item';

    public $timestamps = false;

    protected function casts(): array
    {
        return [
            'promocaoId' => 'integer',
            'produtoId' => 'integer',
            'precoDe' => 'decimal:2',
            'precoPor' => 'decimal:2',
            'precoAntes' => 'decimal:2',
            'situacao' => SituacaoItemPromocao::class,
        ];
    }

    public function promocao(): BelongsTo
    {
        return $this->belongsTo(Promocao::class, 'promocaoId');
    }

    public function produto(): BelongsTo
    {
        return $this->belongsTo(Produto::class, 'produtoId');
    }
}
