<?php

namespace App\Services\WhatsApp;

use App\Exceptions\ErroMotorWhatsApp;
use App\Exceptions\ErroNegocio;
use App\Models\NumeroWhatsApp;
use App\Models\WhatsAppConexao;
use App\Support\Telefone;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Log;
use Throwable;

/** Ligar um número pelo QR code, acompanhar a saúde dele e buscar o que os avisos não trouxeram (docs/33). */
class Conexoes
{
    private const FALHAS_PARA_AVISAR = 3;

    public function __construct(private Motor $motor, private Entrada $entrada) {}

    /** QR novo para o número. @return array{png: string, segundos: int} */
    public function qr(NumeroWhatsApp $n): array
    {
        if ($n->status->value !== 'ativo') {
            throw new ErroNegocio('Reative o número antes de conectar.');
        }
        $c = WhatsAppConexao::query()->firstOrCreate(['numeroId' => $n->id], ['dispositivo' => "loja-{$n->id}"]);
        if (in_array($c->situacao, ['conectado', 'reconectando', 'restrito'], true) && $c->falhas < self::FALHAS_PARA_AVISAR) {
            throw new ErroNegocio('Este número já está conectado.');
        }

        return $this->tentar(function () use ($c) {
            $this->motor->criarAparelho($c->dispositivo);
            $qr = $this->motor->qr($c->dispositivo);
            $c->update(['situacao' => 'pareando', 'falhas' => 0]);
            $c->touch();

            return $qr;
        });
    }

    /** A tela pergunta enquanto mostra o QR. @return array{conectado: bool, erro: ?string} */
    public function leu(NumeroWhatsApp $n, ?string $usuarioId): array
    {
        $c = WhatsAppConexao::query()->where('numeroId', $n->id)->first();
        if (! $c || $c->situacao === 'desconectado') {
            return ['conectado' => false, 'erro' => null];
        }
        if ($c->situacao !== 'pareando') {
            return ['conectado' => true, 'erro' => null];
        }
        $s = $this->tentar(fn () => $this->motor->situacao($c->dispositivo));
        if (! $s['logado'] || ! $s['jid']) {
            return ['conectado' => false, 'erro' => null];
        }
        $lido = Contato::telefone($s['jid']);
        if ($lido !== $n->telefone) {
            $this->tentar(fn () => $this->motor->sair($c->dispositivo));
            $c->update(['situacao' => 'desconectado']);
            $c->anotar('numero_diferente', 'O aparelho lido era de outro número.', $usuarioId);

            return ['conectado' => false, 'erro' => 'Este aparelho é do número '.Telefone::formatar((string) $lido).', e o cadastro é '.Telefone::formatar($n->telefone).'. A conexão foi desfeita.'];
        }
        // Reconexão mantém a data da primeira: a conferência busca o que chegou enquanto esteve fora.
        $c->update(['situacao' => 'conectado', 'conectadaEm' => $c->conectadaEm ?? now(), 'conferidaEm' => $c->conferidaEm ?? now(), 'falhas' => 0]);
        $c->anotar('conectado', null, $usuarioId);

        return ['conectado' => true, 'erro' => null];
    }

    public function desconectar(WhatsAppConexao $c, string $usuarioId): void
    {
        $this->tentar(fn () => $this->motor->sair($c->dispositivo));
        $c->update(['situacao' => 'desconectado']);
        $c->anotar('desconectado_no_painel', null, $usuarioId);
    }

    private function tentar(callable $f): mixed
    {
        try {
            return $f();
        } catch (ErroMotorWhatsApp $e) {
            throw new ErroNegocio($e->getMessage());
        }
    }

    /** A cada minuto: o motor responde e o número segue ligado? Depois de 3 falhas seguidas, avisa os gestores. */
    public function conferir(): int
    {
        $n = 0;
        foreach (WhatsAppConexao::query()->where(fn ($q) => $q->whereNotNull('conectadaEm')->orWhere('situacao', 'pareando'))->with('numero')->get() as $c) {
            if ($c->situacao === 'pareando') {
                $n += $this->terminarLeitura($c) ? 1 : 0;

                continue;
            }
            try {
                $s = $this->motor->situacao($c->dispositivo);
                $ok = $s['conectado'] && $s['logado'];
            } catch (ErroMotorWhatsApp) {
                $ok = false;
            }
            if (! $ok && $c->situacao === 'desconectado') {
                continue;
            }
            $falhas = $ok ? 0 : $c->falhas + 1;
            $c->update(['falhas' => $falhas, 'situacao' => match (true) {
                $ok => $c->restritoAte?->isFuture() ? 'restrito' : 'conectado',
                $c->restritoAte?->isFuture() => 'restrito',
                default => 'reconectando',
            }, ...($c->restritoAte?->isPast() ? ['restritoAte' => null] : [])]);
            if ($falhas === self::FALHAS_PARA_AVISAR) {
                $c->anotar('sem_resposta');
                $this->entrada->avisarGestores($c, 'está sem conexão há alguns minutos');
            }
            $n += $ok ? 1 : 0;
        }

        return $n;
    }

    /** A pessoa leu o QR e fechou a janela: confere por ela. Sem leitura em 10 minutos, desiste. */
    private function terminarLeitura(WhatsAppConexao $c): bool
    {
        $r = rescue(fn () => $this->leu($c->numero, null), ['conectado' => false], false);
        if (! $r['conectado'] && $c->fresh()->situacao === 'pareando' && $c->atualizadoEm < now()->subMinutes(10)) {
            $c->update(['situacao' => 'desconectado']);
        }

        return $r['conectado'];
    }

    /** A cada 5 minutos: compara com o histórico do motor e grava o que faltou (site fora do ar, aviso perdido). */
    public function conferirMensagens(): int
    {
        $novas = 0;
        foreach (WhatsAppConexao::query()->whereNotNull('conectadaEm')->whereIn('situacao', ['conectado', 'restrito'])->get() as $c) {
            $agora = now();
            // Só o que chegou desde a última conferência: o que veio antes da conexão, ou já foi apagado aqui, não volta.
            $desde = CarbonImmutable::parse($c->conferidaEm ?? $c->conectadaEm)->subMinutes(10)->max(CarbonImmutable::parse($c->conectadaEm));
            try {
                foreach ($this->motor->conversasRecentes($c->dispositivo) as $r) {
                    if (Contato::ehPessoa($r['jid']) && $r['ultimaEm'] !== '' && CarbonImmutable::parse($r['ultimaEm'])->gte($desde)) {
                        $novas += $this->conferirConversa($c, $r['jid'], $desde);
                    }
                }
                $c->update(['conferidaEm' => $agora]);
            } catch (Throwable $e) {
                Log::warning('WhatsApp: conferência não concluída', ['conexao' => $c->id, 'erro' => $e->getMessage()]);
            }
        }

        return $novas;
    }

    private function conferirConversa(WhatsAppConexao $c, string $jid, CarbonImmutable $desde): int
    {
        $novas = 0;
        foreach ($this->motor->mensagensDesde($c->dispositivo, $jid, $desde->toIso8601ZuluString()) as $p) {
            $horario = CarbonImmutable::parse($p['timestamp']);
            // Nossa e de agora: ainda pode estar na fila, sem o código gravado. A próxima conferência pega.
            if ($horario->lt($desde) || ($p['is_from_me'] && $horario->gt(now()->subMinutes(5)))) {
                continue;
            }
            $novas += $this->entrada->mensagem($c, $p)?->wasRecentlyCreated ? 1 : 0;
        }

        return $novas;
    }
}
