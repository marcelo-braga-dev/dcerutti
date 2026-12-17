<?php

namespace App\Services\WhatsApp;

use App\Exceptions\ErroMotorWhatsApp;
use App\Exceptions\ErroNegocio;
use App\Jobs\EnviarMensagemWhatsApp;
use App\Models\User;
use App\Models\WhatsAppConversa;
use App\Models\WhatsAppMensagem;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;

/**
 * A única porta de saída (docs/33, seção 11.2). Confere a pessoa e os limites, grava com a chave do clique e só então
 * põe na fila: dois cliques geram uma mensagem. Na dúvida, o motor recebe a mesma chave, nunca outra.
 */
class Envio
{
    public const TENTATIVAS = 2;

    public function __construct(private Conversas $conversas, private Protecao $protecao, private Entrada $entrada) {}

    /**
     * @param  array{chave: string, texto?: ?string, respondeA?: ?string, contexto?: ?array<string, mixed>}  $d
     * @param  ?array{tipo: string, dados: string, nome: string}  $arquivo
     */
    public function enviar(User $u, WhatsAppConversa $conversa, array $d, ?array $arquivo = null): WhatsAppMensagem
    {
        if ($ja = $this->repetida($conversa, $d['chave'])) {
            return $ja;
        }
        $texto = trim((string) ($d['texto'] ?? '')) ?: null;
        if (! $texto && ! $arquivo) {
            throw new ErroNegocio('Escreva a mensagem.');
        }
        $guardado = $arquivo ? Midias::guardar($arquivo['dados']) : null;
        if ($arquivo && ! $guardado) {
            throw new ErroNegocio('Este tipo de arquivo não pode ser enviado. Use foto, vídeo, áudio, PDF ou documento do Office.');
        }
        $responde = ! empty($d['respondeA']) ? $conversa->mensagens()->where('externoId', $d['respondeA'])->first() : null;
        try {
            $m = DB::transaction(function () use ($u, $conversa, $d, $texto, $arquivo, $guardado, $responde) {
                // A linha do número travada: o limite do dia vale mesmo com duas pessoas enviando juntas.
                $conversa->conexao()->lockForUpdate()->first();
                if ($ja = $this->repetida($conversa, $d['chave'])) {
                    return $ja;
                }
                $retomada = $this->protecao->conferir($conversa);
                $this->conversas->assumir($u, $conversa);
                $m = $conversa->mensagens()->create([
                    'chave' => $d['chave'], 'direcao' => 'saida', 'tipo' => $arquivo['tipo'] ?? 'texto', 'texto' => $texto, 'autorId' => $u->id, 'situacao' => 'na_fila', 'retomada' => $retomada, 'horarioEm' => now(),
                    'respondeExternoId' => $responde?->externoId, 'respondeTexto' => $responde ? mb_substr(Entrada::resumo($responde), 0, 200) : null, 'contexto' => $d['contexto'] ?? null,
                ]);
                if ($guardado) {
                    $m->midia()->create([...$guardado, 'nome' => mb_substr($arquivo['nome'], 0, 160), 'situacao' => 'pronta']);
                }
                $this->entrada->atualizarConversa($conversa, $m);

                return $m;
            });
        } catch (Throwable $e) {
            // Recusado (limite, número desligado) ou erro: o arquivo não fica sem dono na pasta.
            if ($guardado) {
                Storage::disk('local')->delete($guardado['caminho']);
            }
            throw $e;
        }
        if ($m->wasRecentlyCreated) {
            $this->conversas->refletirNoAtendimento($conversa, true);
            EnviarMensagemWhatsApp::dispatch($m->id);
        } elseif ($guardado) {
            Storage::disk('local')->delete($guardado['caminho']);
        }

        return $m;
    }

    /** Aviso que sai sozinho: sem autora, marcado na conversa, e a cliente continua esperando uma pessoa. @param array<string, mixed> $contexto */
    public function automatica(WhatsAppConversa $conversa, string $chave, string $texto, array $contexto): ?WhatsAppMensagem
    {
        $m = DB::transaction(function () use ($conversa, $chave, $texto, $contexto) {
            $conversa->conexao()->lockForUpdate()->first();
            if (WhatsAppMensagem::query()->where('chave', $chave)->exists()) {
                return null;
            }
            $retomada = $this->protecao->conferir($conversa);
            $m = $conversa->mensagens()->create(['chave' => $chave, 'direcao' => 'saida', 'tipo' => 'texto', 'texto' => $texto, 'situacao' => 'na_fila', 'retomada' => $retomada, 'automatica' => true, 'horarioEm' => now(), 'contexto' => $contexto]);
            $this->entrada->atualizarConversa($conversa, $m);

            return $m;
        });
        if ($m) {
            EnviarMensagemWhatsApp::dispatch($m->id);
        }

        return $m;
    }

    private function repetida(WhatsAppConversa $conversa, string $chave): ?WhatsAppMensagem
    {
        return $conversa->mensagens()->where('chave', $chave)->first();
    }

    /** Nota interna: fica na conversa, nunca sai para a cliente. */
    public function nota(User $u, WhatsAppConversa $conversa, string $texto, string $chave): WhatsAppMensagem
    {
        $m = $conversa->mensagens()->createOrFirst(['chave' => $chave], ['direcao' => 'nota', 'tipo' => 'texto', 'texto' => mb_substr(trim($texto), 0, 2000), 'autorId' => $u->id, 'situacao' => 'interna', 'horarioEm' => now()]);
        $conversa->touch();

        return $m;
    }

    /** "Tentar de novo": a mesma mensagem, com a mesma chave. */
    public function tentarDeNovo(User $u, WhatsAppConversa $conversa, int $mensagemId): WhatsAppMensagem
    {
        $m = $conversa->mensagens()->where('direcao', 'saida')->whereIn('situacao', ['falhou', 'nao_confirmada'])->whereNotNull('chave')->find($mensagemId);
        if (! $m) {
            throw new ErroNegocio('Esta mensagem já foi enviada.');
        }
        // O motor lembra a chave por 24 horas: depois disso, repetir poderia duplicar.
        if ($m->situacao === 'nao_confirmada' && $m->horarioEm < now()->subHours(20)) {
            throw new ErroNegocio('Faz muito tempo: confira no celular se ela chegou antes de escrever de novo.');
        }
        DB::transaction(function () use ($u, $conversa, $m) {
            // A mesma trava do envio: duas tentativas juntas não passam do limite do dia.
            $conversa->conexao()->lockForUpdate()->first();
            if (! $m->newQuery()->whereKey($m->id)->whereIn('situacao', ['falhou', 'nao_confirmada'])->exists()) {
                throw new ErroNegocio('Esta mensagem já foi enviada.');
            }
            $this->protecao->conferir($conversa);
            $this->conversas->assumir($u, $conversa);
            $m->update(['situacao' => 'na_fila', 'motivoFalha' => null]);
            $conversa->touch();
        });
        EnviarMensagemWhatsApp::dispatch($m->id);

        return $m;
    }

    /** Roda na fila. Devolve false quando vale uma nova tentativa, com a mesma chave. */
    public function entregarAoMotor(Motor $motor, int $mensagemId, bool $ultima): bool
    {
        $m = WhatsAppMensagem::query()->with(['conversa.conexao', 'midia'])->find($mensagemId);
        if (! $m || ! in_array($m->situacao, ['na_fila', 'enviando'], true)) {
            return true;
        }
        $conversa = $m->conversa;
        $c = $conversa->conexao;
        if ($c->modo !== 'completo') {
            $this->falhou($m, 'O envio por este número foi desligado.');

            return true;
        }
        $m->update(['situacao' => 'enviando']);
        try {
            $externo = $m->midia?->caminho
                ? $motor->enviarArquivo($c->dispositivo, $conversa->contatoJid, ($m->contexto['voz'] ?? false) ? 'voz' : $m->tipo, Storage::disk('local')->path($m->midia->caminho), $m->midia->nome ?? basename($m->midia->caminho), $m->texto, $m->chave)
                : $motor->enviarTexto($c->dispositivo, $conversa->contatoJid, (string) $m->texto, $m->chave, $m->respondeExternoId);
            $m->update(['externoId' => $externo, 'situacao' => 'enviada', 'motivoFalha' => null]);
            $conversa->touch();
        } catch (ErroMotorWhatsApp $e) {
            if ($e->incerto && ! $ultima) {
                return false;
            }
            $this->falhou($m, $e->incerto ? 'O WhatsApp não confirmou. Confira no celular se ela chegou.' : $e->getMessage(), $e->incerto ? 'nao_confirmada' : 'falhou');
            if ($e->codigo === 'DEVICE_NOT_READY') {
                $c->update(['situacao' => 'desconectado']);
            } elseif ($e->codigo === 'WA_REACHOUT_TIMELOCK') {
                $c->update(['situacao' => 'restrito', 'restritoAte' => $c->restritoAte?->isFuture() ? $c->restritoAte : now()->addDay()]);
                $this->entrada->avisarGestores($c, 'foi restringido pelo WhatsApp: não dá para começar conversas novas');
            }
        }

        return true;
    }

    public function falhou(WhatsAppMensagem $m, string $motivo, string $situacao = 'falhou'): void
    {
        $m->update(['situacao' => $situacao, 'motivoFalha' => mb_substr($motivo, 0, 200)]);
        // Não saiu: a cliente continua esperando.
        $conversa = $m->conversa;
        if ($situacao === 'falhou' && $conversa->ultimaRecebidaEm && $conversa->resumoNosso && $conversa->ultimaMensagemEm?->equalTo($m->horarioEm)) {
            $conversa->esperandoDesde ??= $conversa->ultimaRecebidaEm;
            $conversa->resolvidaEm = null;
            $conversa->save();
        }
        $conversa->touch();
    }
}
