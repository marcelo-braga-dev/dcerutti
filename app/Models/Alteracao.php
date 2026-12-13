<?php

namespace App\Models;

use App\Enums\AreaAlteracao;

/** Tabela `alteracao`: histórico de alterações (App\Services\HistoricoDeAlteracoes). */
class Alteracao extends Modelo
{
    protected $table = 'alteracao';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = null;

    protected function casts(): array
    {
        return ['area' => AreaAlteracao::class, 'produtoId' => 'integer', 'campos' => 'array', 'criadoEm' => 'datetime'];
    }
}
