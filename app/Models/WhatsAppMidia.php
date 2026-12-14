<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Tabela `whatsapp_midia` (docs/33): arquivo de uma mensagem, em storage/app/private (nunca na pasta pública). */
class WhatsAppMidia extends Modelo
{
    protected $table = 'whatsapp_midia';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = null;

    protected function casts(): array
    {
        return ['mensagemId' => 'integer', 'tamanho' => 'integer', 'segundos' => 'integer', 'ondas' => 'array', 'criadoEm' => 'datetime'];
    }

    public function mensagem(): BelongsTo
    {
        return $this->belongsTo(WhatsAppMensagem::class, 'mensagemId');
    }
}
