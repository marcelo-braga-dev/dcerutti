<?php

namespace App\Jobs;

use App\Exceptions\ErroMotorWhatsApp;
use App\Models\WhatsAppMensagem;
use App\Services\WhatsApp\Midias;
use App\Services\WhatsApp\Motor;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

/** Baixa a foto, o áudio ou o documento de uma mensagem para a pasta privada. */
class BaixarMidiaWhatsApp implements ShouldQueue
{
    use Queueable;

    public int $tries = 5;

    public int $timeout = 160;

    public function __construct(public int $mensagemId)
    {
        $this->onConnection('whatsapp')->onQueue('whatsapp-entrada');
    }

    /** @return list<int> */
    public function backoff(): array
    {
        return [10, 60, 600, 3600];
    }

    public function handle(Motor $motor): void
    {
        $m = WhatsAppMensagem::query()->with(['midia', 'conversa.conexao'])->find($this->mensagemId);
        if (! $m?->midia || $m->midia->situacao === 'pronta' || $m->apagadaEm) {
            return;
        }
        try {
            $r = $motor->baixar($m->conversa->conexao->dispositivo, $m->conversa->contatoJid, (string) $m->externoId);
        } catch (ErroMotorWhatsApp $e) {
            if ($e->codigo === 'GRANDE') {
                $this->encerrar($m, 'falhou');

                return;
            }
            throw $e;
        }
        $g = Midias::guardar($r['dados']);
        $m->midia->update($g ? [...$g, 'nome' => $m->midia->nome ?: $r['nome'], 'situacao' => 'pronta'] : ['situacao' => 'recusada']);
        $m->conversa->touch();
    }

    private function encerrar(WhatsAppMensagem $m, string $situacao): void
    {
        $m->midia?->update(['situacao' => $situacao]);
        $m->conversa->touch();
    }

    public function failed(?Throwable $erro): void
    {
        $m = WhatsAppMensagem::query()->with(['midia', 'conversa'])->find($this->mensagemId);
        if ($m) {
            $this->encerrar($m, 'falhou');
        }
    }
}
