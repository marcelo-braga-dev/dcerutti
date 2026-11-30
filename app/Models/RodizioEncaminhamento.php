<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Tabela `rodizio_encaminhamento`: cada cliente nova e para quem foi, com o motivo (docs/31). */
class RodizioEncaminhamento extends Modelo
{
    protected $table = 'rodizio_encaminhamento';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = null;

    protected function casts(): array
    {
        return ['criadoEm' => 'datetime'];
    }

    public function vendedor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'vendedorId');
    }

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(Cliente::class, 'clienteId');
    }
}
