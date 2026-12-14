<?php

namespace App\Jobs;

use App\Models\WhatsAppConversa;
use App\Services\WhatsApp\FotosContato;
use App\Services\WhatsApp\Motor;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** Busca a foto do contato no WhatsApp. Pedido no máximo uma vez por dia por conversa (FotosContato::pedir). */
class AtualizarFotoContato implements ShouldQueue
{
    use Queueable;

    public int $tries = 2;

    public int $backoff = 120;

    public int $timeout = 60;

    public function __construct(public int $conversaId)
    {
        $this->onConnection('whatsapp')->onQueue('whatsapp-entrada');
    }

    public function handle(Motor $motor, FotosContato $fotos): void
    {
        $c = WhatsAppConversa::query()->with('conexao')->find($this->conversaId);
        if ($c && $c->tipoContato !== 'nao_cliente') {
            $fotos->atualizar($motor, $c);
        }
    }
}
