<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

/** Tabela `whatsapp_mensagem` (docs/33): `direcao`: entrada, saida ou nota (interna). `chave`: identifica o envio, para dois cliques gerarem uma mensagem só. */
class WhatsAppMensagem extends Modelo
{
    protected $table = 'whatsapp_mensagem';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = null;

    protected function casts(): array
    {
        return ['conversaId' => 'integer', 'retomada' => 'boolean', 'automatica' => 'boolean', 'contexto' => 'array', 'reacoes' => 'array', 'horarioEm' => 'datetime', 'entregueEm' => 'datetime', 'lidaEm' => 'datetime', 'editadaEm' => 'datetime', 'apagadaEm' => 'datetime', 'criadoEm' => 'datetime'];
    }

    public function conversa(): BelongsTo
    {
        return $this->belongsTo(WhatsAppConversa::class, 'conversaId');
    }

    public function autor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'autorId');
    }

    public function midia(): HasOne
    {
        return $this->hasOne(WhatsAppMidia::class, 'mensagemId');
    }
}
