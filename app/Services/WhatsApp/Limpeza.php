<?php

namespace App\Services\WhatsApp;

use App\Models\WhatsAppConversa;
use App\Models\WhatsAppEvento;
use App\Models\WhatsAppMensagem;
use App\Models\WhatsAppMidia;
use App\Services\Config;
use Carbon\CarbonImmutable;

/** Prazos de guarda (docs/33, seção 8). Roda na manutenção de hora em hora. */
class Limpeza
{
    public function __construct(private Config $config, private Conversas $conversas) {}

    public function rodar(CarbonImmutable $agora): int
    {
        WhatsAppEvento::query()->where('processadoEm', '<', $agora->subDays(7))->delete();
        WhatsAppEvento::query()->where('recebidoEm', '<', $agora->subDays(30))->delete();
        $midias = WhatsAppMidia::query()->whereNotNull('caminho')->whereHas('mensagem', fn ($q) => $q->where('horarioEm', '<', $agora->subMonths((int) $this->config->get('whatsapp.mesesArquivos'))))->limit(1000)->get();
        $midias->each(fn (WhatsAppMidia $m) => Midias::apagar($m));
        $corte = $agora->subMonths((int) $this->config->get('whatsapp.mesesMensagens'));
        $n = WhatsAppMensagem::query()->where('horarioEm', '<', $corte)->whereDoesntHave('midia', fn ($q) => $q->whereNotNull('caminho'))->delete();
        // Abertas por um botão do painel, sem mensagem nenhuma.
        $this->conversas->apagar(WhatsAppConversa::query()->whereNull('ultimaMensagemEm')->whereDoesntHave('mensagens')->where('criadoEm', '<', $agora->subDays(2)));
        $n += $this->conversas->apagar(WhatsAppConversa::query()->where('ultimaMensagemEm', '<', $corte));

        return $n + $this->conversas->apagar(WhatsAppConversa::query()->where('tipoContato', 'nao_cliente')->where('ultimaMensagemEm', '<', $agora->subDays(30)));
    }
}
