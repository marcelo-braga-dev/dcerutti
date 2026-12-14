<?php

namespace App\Services\WhatsApp;

use App\Jobs\AvisarClienteWhatsApp;
use App\Models\Pedido;
use App\Models\WhatsAppConversa;
use App\Models\WhatsAppMensagem;
use App\Services\Config;
use App\Support\Datas;
use Carbon\CarbonImmutable;

/**
 * Avisos que saem sozinhos (docs/33, seção 7.2; D-37): fora do horário, pagamento aprovado e andamento do pedido.
 * Cada um nasce desligado. Só vai para quem já escreveu para o número, uma vez por acontecimento, e é descartado
 * quando a situação mudou antes do envio.
 */
class Avisos
{
    /** Aviso de pedido sai entre estas horas; fora delas, espera. */
    private const DAS = 8;

    private const ATE = 20;

    private const ENTREGA = ['separando', 'enviado', 'entregue'];

    public function __construct(private Config $config, private Expediente $expediente, private Envio $envio) {}

    public static function ligado(string $aviso): bool
    {
        return config('services.whatsapp.url') && app(Config::class)->get("whatsapp.avisos.{$aviso}") === true;
    }

    public static function pagamentoAprovado(string $pedidoId): void
    {
        if (self::ligado('pagamento')) {
            AvisarClienteWhatsApp::dispatch('pagamento', $pedidoId)->delay(self::horaBoa());
        }
    }

    public static function andamento(string $pedidoId, string $situacao): void
    {
        if (in_array($situacao, self::ENTREGA, true) && self::ligado('pedido')) {
            AvisarClienteWhatsApp::dispatch('pedido', $pedidoId, $situacao)->delay(self::horaBoa());
        }
    }

    /** Null = agora. */
    public static function horaBoa(?CarbonImmutable $agora = null): ?CarbonImmutable
    {
        $t = ($agora ?? CarbonImmutable::now())->setTimezone(Datas::FUSO);

        return match (true) {
            $t->hour < self::DAS => $t->setTime(self::DAS, 0), $t->hour >= self::ATE => $t->addDay()->setTime(self::DAS, 0), default => null,
        };
    }

    /** Roda na fila. Lança ErroNegocio quando não dá para enviar agora. */
    public function avisar(string $aviso, string $id, ?string $situacao): ?WhatsAppMensagem
    {
        if (! self::ligado($aviso)) {
            return null;
        }

        return $aviso === 'foraDoHorario' ? $this->foraDoHorario((int) $id) : $this->doPedido($aviso, $id, $situacao);
    }

    private function doPedido(string $aviso, string $pedidoId, ?string $situacao): ?WhatsAppMensagem
    {
        $p = Pedido::query()->find($pedidoId);
        $vale = $p && $p->status->value !== 'cancelado' && $p->origem->value !== 'balcao'
            && ($aviso === 'pagamento' ? $p->pagamentoSituacao->value === 'pago' : $p->entregaSituacao->value === $situacao);
        // Retirada na loja: "enviado" não diz nada a quem vem buscar.
        if (! $vale || ($aviso === 'pedido' && $situacao === 'enviado' && $p->formaEntrega === 'retirada')) {
            return null;
        }
        $conversa = Conversas::comTelefone(WhatsAppConversa::query(), $p->telefoneCliente);
        if (! $conversa) {
            return null;
        }
        $nome = explode(' ', trim($p->nomeCliente))[0];
        $texto = match ($aviso === 'pagamento' ? 'pago' : $situacao) {
            'pago' => "Oi, {$nome}! O pagamento do pedido *{$p->codigo}* foi aprovado. Obrigada! 💛",
            'separando' => "Oi, {$nome}! Já estamos separando o seu pedido *{$p->codigo}*.",
            'enviado' => "Oi, {$nome}! O seu pedido *{$p->codigo}* saiu para entrega.",
            default => "Oi, {$nome}! O pedido *{$p->codigo}* consta como entregue. Se algo não estiver certo, responda por aqui.",
        };

        return $this->envio->automatica($conversa, 'auto:'.($aviso === 'pagamento' ? 'pago' : $situacao).":{$p->codigo}", $texto, ['aviso' => $aviso, 'pedidoId' => $p->id]);
    }

    /** Uma resposta por período fechado, e nunca no meio de uma conversa com alguém da equipe. */
    private function foraDoHorario(int $conversaId): ?WhatsAppMensagem
    {
        $c = WhatsAppConversa::query()->with('conexao.numero')->find($conversaId);
        $agora = now();
        $texto = trim((string) $this->config->get('whatsapp.avisos.textoForaDoHorario'));
        $abre = $this->expediente->proximaAbertura($agora);
        if (! $c || $texto === '' || ! $abre || $this->expediente->aberto($agora) || $c->tipoContato === 'nao_cliente' || ! $c->esperandoDesde || $c->ultimaRecebidaEm < $agora->copy()->subMinutes(10)
            || $c->mensagens()->where('direcao', 'saida')->where('automatica', false)->where('horarioEm', '>', $agora->copy()->subHour())->exists()) {
            return null;
        }

        return $this->envio->automatica($c, "auto:fora:{$c->id}:{$abre->format('Y-m-d')}", $texto, ['aviso' => 'foraDoHorario']);
    }
}
