<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * O motor de WhatsApp não concluiu. `incerto`: não dá para saber se a mensagem saiu (tempo esgotado, erro interno);
 * repetir só com a mesma chave. `codigo`: o código do motor (DEVICE_NOT_READY, WA_REACHOUT_TIMELOCK…).
 */
class ErroMotorWhatsApp extends RuntimeException
{
    public function __construct(string $mensagem, public bool $incerto = false, public ?string $codigo = null)
    {
        parent::__construct($mensagem);
    }
}
