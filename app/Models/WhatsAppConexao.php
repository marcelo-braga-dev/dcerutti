<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Tabela `whatsapp_conexao` (docs/33): um número da loja ligado ao motor. `equipeToda`: toda a equipe atende por ele, sem precisar de vínculo.
 * `situacao`: desconectado, pareando (QR aberto, número ainda não conferido), conectado, reconectando ou restrito. */
class WhatsAppConexao extends Modelo
{
    protected $table = 'whatsapp_conexao';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = 'atualizadoEm';

    protected function casts(): array
    {
        return ['equipeToda' => 'boolean', 'falhas' => 'integer', 'restritoAte' => 'datetime', 'conectadaEm' => 'datetime', 'conferidaEm' => 'datetime', 'criadoEm' => 'datetime', 'atualizadoEm' => 'datetime'];
    }

    public function numero(): BelongsTo
    {
        return $this->belongsTo(NumeroWhatsApp::class, 'numeroId');
    }

    public function conversas(): HasMany
    {
        return $this->hasMany(WhatsAppConversa::class, 'conexaoId');
    }

    public function anotar(string $tipo, ?string $detalhe = null, ?string $usuarioId = null): void
    {
        WhatsAppOcorrencia::query()->create(['conexaoId' => $this->id, 'tipo' => $tipo, 'detalhe' => $detalhe ? mb_substr($detalhe, 0, 300) : null, 'usuarioId' => $usuarioId]);
    }
}
