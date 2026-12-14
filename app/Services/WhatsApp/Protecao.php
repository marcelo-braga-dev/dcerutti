<?php

namespace App\Services\WhatsApp;

use App\Exceptions\ErroNegocio;
use App\Models\WhatsAppConexao;
use App\Models\WhatsAppConversa;
use App\Models\WhatsAppMensagem;
use App\Services\Config;
use App\Support\Datas;

/**
 * Limites para não queimar o número (docs/33, seção 7). Responder quem escreveu há pouco é livre; retomar conversa
 * antiga, ou chamar quem nunca escreveu, tem teto de pessoas por dia e intervalo entre elas.
 */
class Protecao
{
    /** Mensagens que uma pessoa pode receber em 24 horas sem ter respondido. */
    public const SEGUIDAS = 5;

    public function __construct(private Config $config) {}

    /** Pode enviar agora? Devolve se é uma retomada. */
    public function conferir(WhatsAppConversa $conversa): bool
    {
        $c = $conversa->conexao;
        if ($c->modo !== 'completo') {
            throw new ErroNegocio($c->modo === 'leitura' ? 'Este número está só para leitura no painel. Responda pelo celular.' : 'O painel não envia por este número agora. Use o WhatsApp do celular.');
        }
        if ($c->numero->status->value !== 'ativo') {
            throw new ErroNegocio('Este número está pausado em Números de WhatsApp.');
        }
        if (! in_array($c->situacao, ['conectado', 'restrito'], true)) {
            throw new ErroNegocio('O número está desconectado. Responda pelo celular ou peça ao gestor para conectar de novo.');
        }
        if ($conversa->ultimaRecebidaEm && $conversa->ultimaRecebidaEm >= now()->subDays((int) $this->config->get('whatsapp.diasResposta'))) {
            return false;
        }
        if ($c->restritoAte?->isFuture()) {
            throw new ErroNegocio('O WhatsApp restringiu este número. Até '.$c->restritoAte->setTimezone(Datas::FUSO)->format('d/m H:i').', responda só quem escrever.');
        }
        $retomadas = $this->retomadas($c);
        // Completar o que se acabou de mandar (texto, depois a foto) não é chamar outra pessoa; insistir sem resposta, sim.
        $seguidas = (clone $retomadas)->where('conversaId', $conversa->id)->where('horarioEm', '>', now()->subDay())->when($conversa->ultimaRecebidaEm, fn ($q, $em) => $q->where('horarioEm', '>', $em))->count();
        if ($seguidas >= self::SEGUIDAS) {
            throw new ErroNegocio('Já foram '.self::SEGUIDAS.' mensagens sem resposta. Espere a pessoa responder, para não correr risco de bloqueio.');
        }
        if ($seguidas > 0) {
            return true;
        }
        $teto = (int) $this->config->get('whatsapp.retomadasPorDia');
        if ((clone $retomadas)->where('horarioEm', '>=', Datas::inicioDoDia(Datas::dia()))->distinct()->count('conversaId') >= $teto) {
            throw new ErroNegocio($teto ? "Este número já chamou {$teto} pessoas hoje. Continue amanhã, para não correr risco de bloqueio." : 'Chamar quem não escreveu há pouco está desligado em Configurações.');
        }
        if ((clone $retomadas)->where('horarioEm', '>', now()->subMinute())->exists()) {
            throw new ErroNegocio('Espere um minuto entre chamar uma pessoa e outra, para proteger o número.');
        }

        return true;
    }

    private function retomadas(WhatsAppConexao $c)
    {
        return WhatsAppMensagem::query()->where('retomada', true)->where('situacao', '<>', 'falhou')->whereHas('conversa', fn ($q) => $q->where('conexaoId', $c->id));
    }
}
