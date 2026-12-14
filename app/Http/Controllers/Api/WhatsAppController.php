<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\ProcessarAvisoWhatsApp;
use App\Models\WhatsAppEvento;
use App\Queries\ConversasWhatsApp;
use App\Services\WhatsApp\Conversas;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

/** WhatsApp no painel (docs/33): o aviso do motor e as novidades que a tela de conversas pergunta. */
class WhatsAppController extends Controller
{
    /** Uma mensagem longa com citação cabe folgada; os arquivos não vêm no aviso. */
    private const TAMANHO_MAXIMO = 512_000;

    /**
     * Aviso (webhook) do GOWA: confere a assinatura, grava com o código único do aviso e responde na hora; a fila faz
     * o resto. Erro aqui = o motor tenta de novo.
     */
    public function aviso(Request $request): JsonResponse
    {
        $texto = $request->getContent();
        if (strlen($texto) > self::TAMANHO_MAXIMO) {
            return response()->json(null, 413);
        }
        $segredo = (string) config('services.whatsapp.segredo');
        if ($segredo === '') {
            return response()->json(['ok' => false], 503);
        }
        $horario = (string) $request->header('X-Webhook-Timestamp');
        $esperada = 'sha256='.hash_hmac('sha256', "{$horario}.{$texto}", $segredo);
        // O motor assina de novo a cada tentativa, com o horário dela.
        if (! ctype_digit($horario) || abs(time() - (int) $horario) > 300 || ! hash_equals($esperada, (string) $request->header('X-Webhook-Signature-256'))) {
            Log::warning('WhatsApp: aviso recusado (assinatura)');

            return response()->json(['ok' => false], 401);
        }
        $corpo = json_decode($texto, true);
        if (! is_array($corpo) || ! is_string($corpo['event'] ?? null)) {
            return response()->json(['ok' => true, 'ignorado' => true]);
        }
        $e = WhatsAppEvento::query()->createOrFirst(
            ['requestId' => mb_substr((string) $request->header('X-Webhook-Request-Id'), 0, 64) ?: hash('sha256', $texto)],
            ['evento' => mb_substr($corpo['event'], 0, 40), 'corpo' => $corpo, 'recebidoEm' => now()],
        );
        if ($e->wasRecentlyCreated) {
            ProcessarAvisoWhatsApp::dispatch($e->id);
        }

        return response()->json(['ok' => true]);
    }

    /** Quantas pessoas esperam resposta: o número no ícone do WhatsApp, que se atualiza sem trocar de página. */
    public function contador(Request $request): JsonResponse
    {
        $u = $request->user();

        return $u && $u->ehEquipe() ? response()->json(['ok' => true, 'esperando' => Conversas::contador($u) ?? 0]) : response()->json(['ok' => false], 401);
    }

    /** A tela pergunta a cada poucos segundos, sem gravar a sessão. Nada mudou = resposta mínima. */
    public function novidades(Request $request, ConversasWhatsApp $conversas): JsonResponse
    {
        $u = $request->user();
        if (! $u || ! $u->ehEquipe()) {
            return response()->json(['ok' => false, 'saiu' => true], 401);
        }
        $f = ConversasWhatsApp::filtros($request);
        $versao = $conversas->versao($u);
        if ($request->query('versao') === $versao) {
            return response()->json(['ok' => true, 'igual' => true]);
        }

        return response()->json(['ok' => true, 'versao' => $versao, ...$conversas->tela($u, $f)]);
    }
}
