<?php

namespace App\Models;

use App\Enums\OrigemFoto;
use App\Enums\SituacaoFoto;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Tabela `foto_candidata` (docs/34): foto sugerida para um produto, esperando revisão. O arquivo fica em
 * storage/app/private/fotos-candidatas e sai quando ela é aprovada (vira foto do produto) ou recusada.
 */
class FotoCandidata extends Modelo
{
    protected $table = 'foto_candidata';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'produtoId' => 'integer',
            'origem' => OrigemFoto::class,
            'situacao' => SituacaoFoto::class,
            'largura' => 'integer',
            'altura' => 'integer',
            'confianca' => 'integer',
            'revisadoEm' => 'datetime',
            'criadoEm' => 'datetime',
        ];
    }

    public function produto(): BelongsTo
    {
        return $this->belongsTo(Produto::class, 'produtoId');
    }
}
