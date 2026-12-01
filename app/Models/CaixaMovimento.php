<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Tabela `caixa_movimento` (docs/32): sangria (dinheiro que sai da gaveta) ou suprimento (troco que entra), com o motivo. */
class CaixaMovimento extends Modelo
{
    protected $table = 'caixa_movimento';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = null;

    protected function casts(): array
    {
        return ['valor' => 'decimal:2', 'criadoEm' => 'datetime', 'turnoId' => 'integer'];
    }

    public function turno(): BelongsTo
    {
        return $this->belongsTo(CaixaTurno::class, 'turnoId');
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'usuarioId');
    }
}
