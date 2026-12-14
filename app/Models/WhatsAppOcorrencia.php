<?php

namespace App\Models;

/** Tabela `whatsapp_ocorrencia` (docs/33): conexões, quedas e restrições de um número; só cresce. */
class WhatsAppOcorrencia extends Modelo
{
    protected $table = 'whatsapp_ocorrencia';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = null;

    protected function casts(): array
    {
        return ['criadoEm' => 'datetime'];
    }
}
