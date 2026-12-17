<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Tabela `busca_de_foto` (docs/34): uma busca de fotos feita para um produto numa fonte. */
class BuscaDeFoto extends Modelo
{
    protected $table = 'busca_de_foto';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = null;

    protected function casts(): array
    {
        return ['produtoId' => 'integer', 'achadas' => 'integer', 'criadoEm' => 'datetime'];
    }

    public function produto(): BelongsTo
    {
        return $this->belongsTo(Produto::class, 'produtoId');
    }
}
