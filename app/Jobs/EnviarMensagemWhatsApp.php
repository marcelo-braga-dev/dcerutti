<?php

namespace App\Jobs;

use App\Models\WhatsAppMensagem;
use App\Services\WhatsApp\Envio;
use App\Services\WhatsApp\Motor;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Jobs\SyncJob;
use Throwable;

/** Entrega uma mensagem ao motor, uma por vez e na ordem (fila whatsapp-saida, com um trabalhador só). */
class EnviarMensagemWhatsApp implements ShouldQueue
{
    use Queueable;

    public int $tries = Envio::TENTATIVAS;

    public int $timeout = 120;

    public function __construct(public int $mensagemId)
    {
        $this->onConnection('whatsapp')->onQueue('whatsapp-saida');
    }

    public function handle(Envio $envio, Motor $motor): void
    {
        $ultima = $this->attempts() >= $this->tries || $this->job instanceof SyncJob;
        if (! $envio->entregarAoMotor($motor, $this->mensagemId, $ultima)) {
            $this->release(8);
        }
    }

    /** Parou no meio (processo morto): não se sabe se saiu. */
    public function failed(?Throwable $erro): void
    {
        $m = WhatsAppMensagem::query()->whereIn('situacao', ['na_fila', 'enviando'])->find($this->mensagemId);
        if ($m) {
            app(Envio::class)->falhou($m, 'O envio foi interrompido. Confira no celular se ela chegou.', 'nao_confirmada');
        }
    }
}
