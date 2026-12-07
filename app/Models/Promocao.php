<?php

namespace App\Models;

use App\Enums\StatusPromocao;
use App\Enums\TipoPromocao;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Tabela `promocao`: promoção agendada ou reajuste em lote (docs/06). */
class Promocao extends Modelo
{
    protected $table = 'promocao';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = 'atualizadoEm';

    protected function casts(): array
    {
        return [
            'tipo' => TipoPromocao::class,
            'status' => StatusPromocao::class,
            'percentual' => 'decimal:2',
            'final90' => 'boolean',
            'inicioEm' => 'datetime',
            'fimEm' => 'datetime',
            'encerradaEm' => 'datetime',
            'criadoEm' => 'datetime',
            'atualizadoEm' => 'datetime',
        ];
    }

    public function itens(): HasMany
    {
        return $this->hasMany(PromocaoItem::class, 'promocaoId');
    }

    public function criadoPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'criadoPorId');
    }
}
