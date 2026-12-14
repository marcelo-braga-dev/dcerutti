<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Tabela `whatsapp_conversa` (docs/33): uma por número e contato. `esperandoDesde`: a cliente escreveu e ninguém respondeu ainda. */
class WhatsAppConversa extends Modelo
{
    protected $table = 'whatsapp_conversa';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = 'atualizadoEm';

    protected function casts(): array
    {
        return ['conexaoId' => 'integer', 'naoLidas' => 'integer', 'resumoNosso' => 'boolean', 'esperandoDesde' => 'datetime', 'ultimaRecebidaEm' => 'datetime', 'ultimaMensagemEm' => 'datetime', 'fotoConferidaEm' => 'datetime', 'criadoEm' => 'datetime', 'atualizadoEm' => 'datetime'];
    }

    public function conexao(): BelongsTo
    {
        return $this->belongsTo(WhatsAppConexao::class, 'conexaoId');
    }

    public function cliente(): BelongsTo
    {
        return $this->belongsTo(Cliente::class, 'clienteId');
    }

    public function responsavel(): BelongsTo
    {
        return $this->belongsTo(User::class, 'responsavelId');
    }

    public function mensagens(): HasMany
    {
        return $this->hasMany(WhatsAppMensagem::class, 'conversaId');
    }
}
