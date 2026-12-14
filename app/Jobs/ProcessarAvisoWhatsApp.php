<?php

namespace App\Jobs;

use App\Models\WhatsAppEvento;
use App\Services\WhatsApp\Entrada;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Queue\Jobs\SyncJob;
use Throwable;

/** Aviso do motor já gravado (docs/33). Confirmação que chega antes da mensagem espera uns segundos e tenta de novo. */
class ProcessarAvisoWhatsApp implements ShouldQueue
{
    use Queueable;

    public int $tries = 4;

    public function __construct(public int $eventoId)
    {
        $this->onConnection('whatsapp')->onQueue('whatsapp-entrada');
    }

    /** @return list<int> */
    public function backoff(): array
    {
        return [5, 20, 60];
    }

    public function handle(Entrada $entrada): void
    {
        $e = WhatsAppEvento::query()->whereNull('processadoEm')->find($this->eventoId);
        if (! $e) {
            return;
        }
        if (! $entrada->processar($e) && $this->attempts() < $this->tries && ! $this->job instanceof SyncJob) {
            $this->release($this->backoff()[$this->attempts() - 1] ?? 60);

            return;
        }
        $e->update(['processadoEm' => now(), 'erro' => null]);
    }

    public function failed(?Throwable $erro): void
    {
        WhatsAppEvento::query()->whereKey($this->eventoId)->update(['erro' => mb_substr((string) $erro?->getMessage(), 0, 300)]);
    }
}
