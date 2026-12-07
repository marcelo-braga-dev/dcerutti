<?php

namespace App\Models;

use App\Enums\OrigemPreco;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Tabela `historico_preco`: cada mudança de preço de um produto (docs/06). */
class HistoricoPreco extends Modelo
{
    protected $table = 'historico_preco';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'produtoId' => 'integer',
            'promocaoId' => 'integer',
            'precoDe' => 'decimal:2',
            'precoCheioDe' => 'decimal:2',
            'precoPara' => 'decimal:2',
            'precoCheioPara' => 'decimal:2',
            'origem' => OrigemPreco::class,
            'criadoEm' => 'datetime',
        ];
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'usuarioId');
    }

    public function promocao(): BelongsTo
    {
        return $this->belongsTo(Promocao::class, 'promocaoId');
    }
}
