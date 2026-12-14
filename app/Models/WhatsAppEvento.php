<?php

namespace App\Models;

/** Tabela `whatsapp_evento` (docs/33): aviso do motor como chegou; sai 7 dias depois de processado. */
class WhatsAppEvento extends Modelo
{
    protected $table = 'whatsapp_evento';

    public $timestamps = false;

    protected function casts(): array
    {
        return ['corpo' => 'array', 'recebidoEm' => 'datetime', 'processadoEm' => 'datetime'];
    }
}
