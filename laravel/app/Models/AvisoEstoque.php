<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Tabela `aviso_estoque`: "Avise-me quando chegar" (docs/31, L4). */
class AvisoEstoque extends Modelo
{
    protected $table = 'aviso_estoque';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'varianteId' => 'integer',
            'criadoEm' => 'datetime',
            'avisadoEm' => 'datetime',
        ];
    }

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(Cliente::class, 'clienteId');
    }

    public function variante(): BelongsTo
    {
        return $this->belongsTo(Variante::class, 'varianteId');
    }
}
