<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Tabela `rodizio_vendedor`: a vez de cada vendedora no rodízio de clientes (docs/31). */
class RodizioVendedor extends Modelo
{
    protected $table = 'rodizio_vendedor';

    protected $primaryKey = 'vendedorId';

    protected $keyType = 'string';

    public $incrementing = false;

    const CREATED_AT = null;

    const UPDATED_AT = 'atualizadoEm';

    protected function casts(): array
    {
        return ['participa' => 'boolean', 'pausadoAte' => 'datetime', 'ultimoEm' => 'datetime', 'recebidos' => 'integer', 'atualizadoEm' => 'datetime'];
    }

    public function vendedor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'vendedorId');
    }
}
