<?php

namespace App\Services\WhatsApp;

use App\Exceptions\ErroMotorWhatsApp;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

/** GOWA 10.x (docs/33): serviço próprio em 127.0.0.1, instalado por deploy/whatsapp-instalar.sh. */
class MotorGowa implements Motor
{
    private const TAMANHO_MAXIMO = 25 * 1024 * 1024;

    private const FOTO_MAXIMA = 3 * 1024 * 1024;

    /** Nome do campo de cada mídia no aviso e na API → tipo usado no painel. */
    public const MIDIAS = ['image' => 'imagem', 'video' => 'video', 'video_note' => 'video', 'ptv' => 'video', 'audio' => 'audio', 'ptt' => 'audio', 'document' => 'documento', 'sticker' => 'figurinha'];

    private function http(?string $aparelho = null, int $limite = 15): PendingRequest
    {
        return Http::baseUrl(rtrim((string) config('services.whatsapp.url'), '/'))
            ->withBasicAuth((string) config('services.whatsapp.usuario'), (string) config('services.whatsapp.senha'))
            ->withHeaders($aparelho ? ['X-Device-Id' => $aparelho] : [])
            ->connectTimeout(4)->timeout($limite)->withoutRedirecting();
    }

    /** @param callable(): Response $chamada */
    private function pedir(callable $chamada): Response
    {
        try {
            $r = $chamada();
        } catch (ConnectionException) {
            throw new ErroMotorWhatsApp('O serviço de WhatsApp não respondeu.', true);
        }
        if ($r->successful()) {
            return $r;
        }
        $codigo = (string) ($r->json('code') ?? '');
        throw match (true) {
            in_array($codigo, ['DEVICE_NOT_READY', 'DEVICE_NOT_FOUND'], true) => new ErroMotorWhatsApp('O número está desconectado.', false, 'DEVICE_NOT_READY'),
            $codigo === 'WA_REACHOUT_TIMELOCK' => new ErroMotorWhatsApp('O WhatsApp restringiu este número para conversas novas.', false, $codigo),
            $codigo === 'INVALID_JID' => new ErroMotorWhatsApp('Este telefone não tem WhatsApp.', false, $codigo),
            $r->serverError() => new ErroMotorWhatsApp('O WhatsApp não confirmou.', true, $codigo ?: null),
            default => new ErroMotorWhatsApp('O WhatsApp recusou ('.($codigo ?: $r->status()).').', false, $codigo ?: null),
        };
    }

    public function criarAparelho(string $aparelho): void
    {
        try {
            $this->pedir(fn () => $this->http()->post('/devices', ['device_id' => $aparelho]));
        } catch (ErroMotorWhatsApp $e) {
            if ($e->codigo !== 'DEVICE_ALREADY_EXISTS') {
                throw $e;
            }
        }
    }

    public function qr(string $aparelho): array
    {
        $r = $this->pedir(fn () => $this->http(limite: 30)->get("/devices/{$aparelho}/login"));
        // Só o caminho vale: o endereço do link é o que o motor acha que tem.
        $caminho = (string) parse_url((string) $r->json('results.qr_link'), PHP_URL_PATH);
        if (! str_starts_with($caminho, '/statics/')) {
            throw new ErroMotorWhatsApp('O QR code não veio. Tente de novo.');
        }

        return ['png' => $this->pedir(fn () => $this->http()->get($caminho))->body(), 'segundos' => (int) ($r->json('results.qr_duration') ?: 30)];
    }

    public function situacao(string $aparelho): array
    {
        $r = $this->pedir(fn () => $this->http(limite: 8)->get("/devices/{$aparelho}/status"));

        return ['conectado' => (bool) $r->json('results.is_connected'), 'logado' => (bool) $r->json('results.is_logged_in'), 'jid' => $r->json('results.jid') ?: null];
    }

    public function sair(string $aparelho): void
    {
        $this->pedir(fn () => $this->http(limite: 30)->post("/devices/{$aparelho}/logout"));
    }

    public function enviarTexto(string $aparelho, string $jid, string $texto, string $chave, ?string $respondeA = null): string
    {
        $r = $this->pedir(fn () => $this->http($aparelho, 60)->withHeaders(['Idempotency-Key' => $chave])
            ->post('/send/message', array_filter(['phone' => $jid, 'message' => $texto, 'reply_message_id' => $respondeA])));

        return $this->codigo($r);
    }

    public function enviarArquivo(string $aparelho, string $jid, string $tipo, string $caminho, string $nome, ?string $legenda, string $chave): string
    {
        [$rota, $campo] = match ($tipo) {
            'imagem' => ['/send/image', 'image'], 'video' => ['/send/video', 'video'], 'audio', 'voz' => ['/send/audio', 'audio'], default => ['/send/file', 'file'],
        };
        $r = $this->pedir(fn () => $this->http($aparelho, 100)->withHeaders(['Idempotency-Key' => $chave])
            ->attach($campo, (string) file_get_contents($caminho), $nome)
            ->post($rota, array_filter(['phone' => $jid, 'caption' => $campo === 'audio' ? null : $legenda, 'ptt' => $tipo === 'voz' ? 'true' : null])));

        return $this->codigo($r);
    }

    private function codigo(Response $r): string
    {
        $id = (string) $r->json('results.message_id');
        if ($id === '') {
            throw new ErroMotorWhatsApp('O WhatsApp não confirmou.', true);
        }

        return $id;
    }

    public function baixar(string $aparelho, string $jid, string $externoId): array
    {
        $r = $this->pedir(fn () => $this->http($aparelho, 90)->get('/message/'.rawurlencode($externoId).'/download', ['phone' => $jid]));
        $caminho = ltrim((string) $r->json('results.file_path'), '/');
        if (! str_starts_with($caminho, 'statics/') || str_contains($caminho, '..')) {
            throw new ErroMotorWhatsApp('O arquivo não veio.');
        }
        if ((int) $r->json('results.file_size') > self::TAMANHO_MAXIMO) {
            throw new ErroMotorWhatsApp('Arquivo grande demais.', false, 'GRANDE');
        }
        $partes = implode('/', array_map('rawurlencode', explode('/', $caminho)));

        return ['dados' => $this->pedir(fn () => $this->http(limite: 60)->get("/{$partes}"))->body(), 'nome' => $r->json('results.filename') ?: null];
    }

    public function foto(string $aparelho, string $jid, ?string $codigoAtual = null): ?array
    {
        try {
            $r = $this->pedir(fn () => $this->http($aparelho)->get('/user/avatar', ['phone' => $jid, 'is_preview' => 'false']));
        } catch (ErroMotorWhatsApp $e) {
            if (in_array($e->codigo, ['AVATAR_NOT_SET', 'AVATAR_HIDDEN'], true)) {
                return null;
            }
            throw $e;
        }
        $codigo = (string) $r->json('results.id');
        if ($codigo !== '' && $codigo === $codigoAtual) {
            return ['codigo' => $codigo, 'dados' => null];
        }
        // O endereço vem de fora do painel: só vale o servidor de fotos do WhatsApp, sem seguir desvio.
        $url = (string) $r->json('results.url');
        $host = (string) parse_url($url, PHP_URL_HOST);
        if (parse_url($url, PHP_URL_SCHEME) !== 'https' || ! str_ends_with($host, '.whatsapp.net')) {
            throw new ErroMotorWhatsApp('A foto não veio.');
        }
        $foto = $this->pedir(fn () => Http::connectTimeout(4)->timeout(20)->withoutRedirecting()->get($url))->body();
        if (strlen($foto) > self::FOTO_MAXIMA) {
            throw new ErroMotorWhatsApp('Foto grande demais.', false, 'GRANDE');
        }

        return ['codigo' => $codigo, 'dados' => $foto];
    }

    public function marcarLida(string $aparelho, string $jid, string $externoId): void
    {
        $this->pedir(fn () => $this->http($aparelho)->post('/message/'.rawurlencode($externoId).'/read', ['phone' => $jid]));
    }

    public function conversasRecentes(string $aparelho): array
    {
        $r = $this->pedir(fn () => $this->http($aparelho)->get('/chats', ['limit' => 50]));

        return array_values(array_map(fn ($c) => ['jid' => (string) $c['jid'], 'ultimaEm' => (string) ($c['last_message_time'] ?? '')], $r->json('results.data') ?? []));
    }

    public function mensagensDesde(string $aparelho, string $jid, string $desde): array
    {
        $r = $this->pedir(fn () => $this->http($aparelho)->get('/chat/'.rawurlencode($jid).'/messages', ['limit' => 100, 'start_time' => $desde]));
        $lista = [];
        foreach ($r->json('results.data') ?? [] as $m) {
            if (($m['media_type'] ?? '') === 'call') {
                continue;
            }
            $campo = (string) ($m['media_type'] ?? '');
            $lista[] = [
                'id' => $m['id'], 'chat_id' => $m['chat_jid'], 'from' => $m['sender_jid'] ?? null, 'from_name' => null, 'timestamp' => $m['timestamp'], 'is_from_me' => (bool) ($m['is_from_me'] ?? false),
                'body' => $m['content'] ?? '', ...(isset(self::MIDIAS[$campo]) ? [$campo => ['filename' => $m['filename'] ?? null]] : []),
            ];
        }

        return array_reverse($lista);
    }
}
