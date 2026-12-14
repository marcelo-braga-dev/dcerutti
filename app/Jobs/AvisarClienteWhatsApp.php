<?php

namespace App\Jobs;

use App\Exceptions\ErroNegocio;
use App\Services\WhatsApp\Avisos;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** Aviso automático à cliente (docs/33, seção 7.2). Número fora do ar ou no limite: tenta de novo e, se não der, desiste calado. */
class AvisarClienteWhatsApp implements ShouldQueue
{
    use Queueable;

    public int $tries = 5;

    public int $timeout = 30;

    /** `id`: do pedido ou, em `foraDoHorario`, da conversa. */
    public function __construct(public string $aviso, public string $id, public ?string $situacao = null)
    {
        $this->onConnection('whatsapp')->onQueue('whatsapp-entrada');
    }

    public function handle(Avisos $avisos): void
    {
        try {
            $avisos->avisar($this->aviso, $this->id, $this->situacao);
        } catch (ErroNegocio) {
            if ($this->attempts() < $this->tries) {
                $this->release(90);
            }
        }
    }
}
