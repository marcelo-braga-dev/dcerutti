<?php

namespace App\Services\WhatsApp;

use App\Enums\TipoNotificacao;
use App\Jobs\AvisarClienteWhatsApp;
use App\Jobs\BaixarMidiaWhatsApp;
use App\Models\WhatsAppConexao;
use App\Models\WhatsAppConversa;
use App\Models\WhatsAppEvento;
use App\Models\WhatsAppMensagem;
use App\Services\Notificacoes;
use Carbon\CarbonImmutable;
use Illuminate\Support\Carbon;

/**
 * Do aviso do motor para a conversa (docs/33, seção 11.1). Repetido não repete: a mensagem é única por conversa.
 * Vale também para o que chega pela conferência (Conexoes::conferirMensagens).
 */
class Entrada
{
    private const CAMPOS_ESPECIAIS = ['location' => '📍 Localização', 'live_location' => '📍 Localização', 'contact' => '👤 Contato', 'contacts_array' => '👤 Contatos', 'poll' => '📊 Enquete', 'order' => '🛍️ Pedido do catálogo'];

    public const RESUMO_MIDIA = ['imagem' => '📷 Foto', 'video' => '🎬 Vídeo', 'audio' => '🎤 Áudio', 'documento' => '📄 Documento', 'figurinha' => 'Figurinha'];

    public function __construct(private Conversas $conversas, private Notificacoes $notificacoes) {}

    /** Devolve false quando a mensagem de que o aviso fala ainda não foi gravada: vale tentar de novo. */
    public function processar(WhatsAppEvento $e): bool
    {
        $corpo = $e->corpo;
        $conexao = WhatsAppConexao::query()->where('dispositivo', (string) ($corpo['device_id'] ?? ''))->first();
        if (! $conexao) {
            return true;
        }
        $p = is_array($corpo['payload'] ?? null) ? $corpo['payload'] : [];
        if (str_starts_with($e->evento, 'device.')) {
            $this->aparelho($conexao, $e->evento, $p);

            return true;
        }
        // QR lido agora: só entra conversa depois de conferir que o aparelho é o do cadastro.
        if ($conexao->situacao === 'pareando' || ! $conexao->conectadaEm) {
            return false;
        }

        return match ($e->evento) {
            'message' => (bool) ($this->mensagem($conexao, $p) ?? true),
            'message.ack' => $this->confirmacao($conexao, $p),
            'message.reaction' => $this->reacao($conexao, $p),
            'message.edited' => $this->edicao($conexao, $p),
            'message.revoked' => $this->apagada($conexao, $p),
            default => true,
        };
    }

    private function daConexao(WhatsAppConexao $c, string $externoId): ?WhatsAppMensagem
    {
        return $externoId === '' ? null : WhatsAppMensagem::query()->where('externoId', $externoId)->whereHas('conversa', fn ($q) => $q->where('conexaoId', $c->id))->first();
    }

    /** @param array<string, mixed> $p */
    public function mensagem(WhatsAppConexao $c, array $p): ?WhatsAppMensagem
    {
        $id = mb_substr((string) ($p['id'] ?? ''), 0, 80);
        $chat = (string) ($p['chat_id'] ?? '');
        if ($id === '' || ! Contato::ehPessoa($chat)) {
            return null;
        }
        $nossa = (bool) ($p['is_from_me'] ?? false);
        $conversa = $this->conversas->achar($c, $chat, $p['chat_lid'] ?? ($nossa ? null : ($p['from_lid'] ?? null)), $nossa ? null : ($p['from_name'] ?? null));
        if ($existe = $conversa->mensagens()->where('externoId', $id)->first()) {
            return $existe;
        }
        [$tipo, $midia] = $this->tipo($p);
        $texto = trim((string) ($p['body'] ?? ''));
        if ($texto === '' && $tipo === 'texto') {
            $texto = $this->semTexto($p);
        }
        $horario = $this->horario($p['timestamp'] ?? null);
        // O envio ficou sem confirmação e agora apareceu: é ela, não uma mensagem nova.
        if ($nossa && $duvida = $conversa->mensagens()->where('direcao', 'saida')->whereNull('externoId')->where('situacao', 'nao_confirmada')->where('texto', $texto ?: null)->oldest('id')->first()) {
            $duvida->update(['externoId' => $id, 'situacao' => 'enviada', 'motivoFalha' => null]);
            $conversa->touch();

            return $duvida;
        }
        $m = $conversa->mensagens()->createOrFirst(['conversaId' => $conversa->id, 'externoId' => $id], [
            'direcao' => $nossa ? 'saida' : 'entrada', 'tipo' => $tipo, 'texto' => $texto !== '' ? mb_substr($texto, 0, 10000) : null, 'situacao' => $nossa ? 'enviada' : 'recebida', 'horarioEm' => $horario,
            'respondeExternoId' => isset($p['replied_to_id']) ? mb_substr((string) $p['replied_to_id'], 0, 80) : null, 'respondeTexto' => isset($p['quoted_body']) ? mb_substr((string) $p['quoted_body'], 0, 200) : null,
        ]);
        if (! $m->wasRecentlyCreated) {
            return $m;
        }
        $this->atualizarConversa($conversa, $m);
        FotosContato::pedir($conversa);
        if ($midia !== null && $conversa->tipoContato !== 'nao_cliente') {
            $m->midia()->create(['nome' => $midia ? mb_substr($midia, 0, 160) : null, 'situacao' => 'baixando']);
            BaixarMidiaWhatsApp::dispatch($m->id);
        }
        $this->conversas->refletirNoAtendimento($conversa, $nossa);
        if (! $nossa && Avisos::ligado('foraDoHorario') && ! app(Expediente::class)->aberto(now())) {
            AvisarClienteWhatsApp::dispatch('foraDoHorario', (string) $conversa->id);
        }

        return $m;
    }

    /** Última mensagem, espera e não lidas. Mensagem atrasada não muda o que já é mais novo. */
    public function atualizarConversa(WhatsAppConversa $conversa, WhatsAppMensagem $m): void
    {
        $nossa = $m->direcao === 'saida';
        // O que saiu sozinho não tira a cliente da fila: ela ainda espera uma pessoa.
        $atendida = $nossa && ! $m->automatica;
        $horario = CarbonImmutable::parse($m->horarioEm);
        $maisNova = ! $conversa->ultimaMensagemEm || $horario >= $conversa->ultimaMensagemEm;
        if ($maisNova) {
            $conversa->fill(['ultimaMensagemEm' => $horario, 'resumo' => self::resumo($m), 'resumoNosso' => $nossa]);
            if ($atendida) {
                $conversa->fill(['esperandoDesde' => null, 'resolvidaEm' => null, 'naoLidas' => 0]);
            } elseif (! $nossa) {
                $conversa->fill(['esperandoDesde' => $conversa->esperandoDesde ?? $horario, 'resolvidaEm' => null, 'naoLidas' => $conversa->naoLidas + 1]);
            }
        }
        if (! $nossa && (! $conversa->ultimaRecebidaEm || $horario > $conversa->ultimaRecebidaEm)) {
            $conversa->ultimaRecebidaEm = $horario;
        }
        $conversa->save();
        $conversa->touch();
    }

    public static function resumo(WhatsAppMensagem $m): string
    {
        $midia = self::RESUMO_MIDIA[$m->tipo] ?? null;

        return mb_substr(trim((string) preg_replace('/\s+/u', ' ', implode(' · ', array_filter([$midia, $m->texto])))), 0, 160);
    }

    /** @param array<string, mixed> $p @return array{0: string, 1: ?string} Tipo e, se for mídia, o nome do arquivo ('' sem nome). */
    private function tipo(array $p): array
    {
        foreach (MotorGowa::MIDIAS as $campo => $tipo) {
            if (! empty($p[$campo])) {
                return [$tipo, is_array($p[$campo]) ? (string) ($p[$campo]['filename'] ?? '') : ''];
            }
        }

        return ['texto', null];
    }

    /** @param array<string, mixed> $p */
    private function semTexto(array $p): string
    {
        foreach (self::CAMPOS_ESPECIAIS as $campo => $rotulo) {
            if (! empty($p[$campo])) {
                return $rotulo;
            }
        }

        return 'Mensagem que o painel não mostra. Veja no celular.';
    }

    private function horario(mixed $v): CarbonImmutable
    {
        $h = rescue(fn () => $v ? CarbonImmutable::parse((string) $v)->utc() : null, null, false) ?? CarbonImmutable::now();

        return $h->isFuture() ? CarbonImmutable::now() : $h;
    }

    /** Entregue e lida só avançam. @param array<string, mixed> $p */
    private function confirmacao(WhatsAppConexao $c, array $p): bool
    {
        $lida = in_array($p['receipt_type'] ?? '', ['read', 'played'], true);
        if (! $lida && ($p['receipt_type'] ?? '') !== 'delivered') {
            return true;
        }
        $achou = true;
        foreach (array_slice((array) ($p['ids'] ?? []), 0, 100) as $id) {
            $m = $this->daConexao($c, (string) $id);
            if (! $m) {
                $achou = false;

                continue;
            }
            if ($m->direcao !== 'saida' || $m->lidaEm || (! $lida && $m->entregueEm)) {
                continue;
            }
            $m->update(['situacao' => $lida ? 'lida' : 'entregue', 'entregueEm' => $m->entregueEm ?? now(), 'motivoFalha' => null, ...($lida ? ['lidaEm' => now()] : [])]);
            $m->conversa->touch();
        }

        return $achou;
    }

    /** @param array<string, mixed> $p */
    private function reacao(WhatsAppConexao $c, array $p): bool
    {
        $m = $this->daConexao($c, (string) ($p['reacted_message_id'] ?? ''));
        if (! $m) {
            return false;
        }
        $reacoes = $m->reacoes ?? [];
        $autor = ! empty($p['is_from_me']) ? 'nos' : 'contato';
        $emoji = mb_substr((string) ($p['reaction'] ?? ''), 0, 16);
        if ($emoji === '') {
            unset($reacoes[$autor]);
        } else {
            $reacoes[$autor] = $emoji;
        }
        $m->update(['reacoes' => $reacoes ?: null]);
        $m->conversa->touch();

        return true;
    }

    /** @param array<string, mixed> $p */
    private function edicao(WhatsAppConexao $c, array $p): bool
    {
        $m = $this->daConexao($c, (string) ($p['original_message_id'] ?? $p['id'] ?? ''));
        if (! $m) {
            return false;
        }
        if (isset($p['body'])) {
            $m->update(['texto' => mb_substr((string) $p['body'], 0, 10000), 'editadaEm' => now()]);
            $m->conversa->touch();
        }

        return true;
    }

    /** Apagada para todos: some o conteúdo também daqui. @param array<string, mixed> $p */
    private function apagada(WhatsAppConexao $c, array $p): bool
    {
        $m = $this->daConexao($c, (string) ($p['revoked_message_id'] ?? $p['id'] ?? ''));
        if (! $m) {
            return false;
        }
        Midias::apagar($m->midia);
        $m->update(['texto' => null, 'apagadaEm' => now()]);
        $m->conversa->touch();
        if ($m->conversa->ultimaMensagemEm?->equalTo($m->horarioEm)) {
            $m->conversa->update(['resumo' => 'Mensagem apagada']);
        }

        return true;
    }

    /** Conexão, queda, bloqueio e restrição do número. @param array<string, mixed> $p */
    private function aparelho(WhatsAppConexao $c, string $evento, array $p): void
    {
        if ($c->situacao === 'pareando' || ! $c->conectadaEm) {
            return;
        }
        $fim = fn (?string $campo) => rescue(fn () => ! empty($p[$campo]) ? Carbon::parse((string) $p[$campo])->utc() : null, null, false);
        // Queda que o motor refaz sozinho em segundos não vai para o histórico do número. Se demorar, a conferência de
        // cada minuto conta as falhas, anota e avisa; aí a volta também é anotada.
        $piscada = ($evento === 'device.disconnected' && ($p['auto_reconnect'] ?? false))
            || ($evento === 'device.connected' && $c->situacao === 'reconectando' && $c->falhas === 0);
        match ($evento) {
            'device.connected' => $c->update(['situacao' => $c->restritoAte?->isFuture() ? 'restrito' : 'conectado', 'falhas' => 0]),
            'device.disconnected' => $c->update(['situacao' => ($p['auto_reconnect'] ?? false) ? 'reconectando' : 'desconectado']),
            'device.logged_out' => $c->update(['situacao' => 'desconectado']),
            'device.temporary_ban' => $c->update(['situacao' => 'restrito', 'restritoAte' => $fim('expires_at') ?? now()->addDay()]),
            'device.reachout_timelock' => $c->update(($p['is_active'] ?? false)
                ? ['situacao' => 'restrito', 'restritoAte' => $fim('ends_at') ?? now()->addDay()]
                : ['situacao' => 'conectado', 'restritoAte' => null]),
            default => null,
        };
        $detalhe = (string) ($p['reason'] ?? '');
        if ($evento !== 'device.paired' && ! $piscada) {
            $c->anotar($evento, $detalhe ?: null);
        }
        $grave = match (true) {
            $evento === 'device.logged_out' => 'foi desconectado do WhatsApp',
            $evento === 'device.temporary_ban' => 'foi bloqueado temporariamente pelo WhatsApp',
            $evento === 'device.reachout_timelock' && ($p['is_active'] ?? false) => 'foi restringido pelo WhatsApp: não dá para começar conversas novas',
            $evento === 'device.disconnected' && ! ($p['auto_reconnect'] ?? false) => $detalhe === 'client_outdated' ? 'parou: o WhatsApp pede uma versão nova do serviço' : 'perdeu a conexão com o WhatsApp',
            default => null,
        };
        if ($grave) {
            $this->avisarGestores($c, $grave);
        }
    }

    public function avisarGestores(WhatsAppConexao $c, string $oQue): void
    {
        $this->notificacoes->notificar(Notificacoes::gestoresAtivos(), TipoNotificacao::NumeroAlterado, "O número {$c->numero->apelido} {$oQue}", 'Enquanto isso, atenda pelo celular da loja.', "/painel/numeros/{$c->numeroId}", 'whatsapp:'.$c->id.':'.now()->format('YmdH'));
    }
}
