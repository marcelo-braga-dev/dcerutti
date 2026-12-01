<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Tabela `caixa_turno` (docs/32): da abertura (fundo de troco) ao fechamento (dinheiro contado, esperado e diferença).
 * Um turno aberto por vez, para a loja. `resumo` guarda a foto do fechamento (vendas por forma, troco, movimentos).
 */
class CaixaTurno extends Modelo
{
    protected $table = 'caixa_turno';

    public $timestamps = false;

    protected function casts(): array
    {
        return [
            'abertoEm' => 'datetime', 'fechadoEm' => 'datetime', 'fundo' => 'decimal:2', 'contado' => 'decimal:2',
            'esperado' => 'decimal:2', 'diferenca' => 'decimal:2', 'resumo' => 'array',
        ];
    }

    public function aberto(): bool
    {
        return $this->status === 'aberto';
    }

    public function abertoPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'abertoPorId');
    }

    public function fechadoPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'fechadoPorId');
    }

    public function movimentos(): HasMany
    {
        return $this->hasMany(CaixaMovimento::class, 'turnoId');
    }

    public function pedidos(): HasMany
    {
        return $this->hasMany(Pedido::class, 'caixaTurnoId');
    }
}
