<?php

namespace App\Http\Controllers\Painel;

use App\Http\Controllers\Controller;
use App\Services\Config;
use App\Services\WhatsApp\Expediente;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Configurações → WhatsApp (docs/33; só o gestor): horário, avisos automáticos, limites e prazos de guarda. */
class ConfigWhatsAppController extends Controller
{
    private const DIAS = ['semana', 'sabado', 'domingo'];

    public function __construct(private Config $config) {}

    public function show(): Response
    {
        return Inertia::render('Painel/Configuracoes/WhatsApp', ['cfg' => $this->config->get('whatsapp')]);
    }

    public function salvar(Request $request): RedirectResponse
    {
        $d = $request->validate([
            'diasResposta' => ['required', 'integer', 'between:1,30'], 'retomadasPorDia' => ['required', 'integer', 'between:0,60'],
            'mesesMensagens' => ['required', 'integer', 'between:1,24'], 'mesesArquivos' => ['required', 'integer', 'between:1,24'],
            'horario' => ['required', 'array'], 'avisos' => ['required', 'array'],
            'avisos.foraDoHorario' => ['required', 'boolean'], 'avisos.pagamento' => ['required', 'boolean'], 'avisos.pedido' => ['required', 'boolean'],
            'avisos.textoForaDoHorario' => ['nullable', 'string', 'max:600', 'required_if_accepted:avisos.foraDoHorario'],
        ], [
            'diasResposta.*' => 'De 1 a 30 dias.', 'retomadasPorDia.*' => 'De 0 a 60 por dia.', 'mesesMensagens.*' => 'De 1 a 24 meses.', 'mesesArquivos.*' => 'De 1 a 24 meses.',
            'avisos.textoForaDoHorario.*' => 'Escreva a resposta, com até 600 letras.',
        ]);
        $horario = [];
        foreach (self::DIAS as $dia) {
            $abre = trim((string) $request->input("horario.{$dia}.abre"));
            $fecha = trim((string) $request->input("horario.{$dia}.fecha"));
            if (($abre !== '' || $fecha !== '') && (! Expediente::valido($abre) || ! Expediente::valido($fecha) || $abre >= $fecha)) {
                throw ValidationException::withMessages(["horario.{$dia}" => 'Informe a hora de abrir e a de fechar. Deixe as duas em branco se não atende.']);
            }
            $horario[$dia] = ['abre' => $abre, 'fecha' => $fecha];
        }
        $fora = $request->boolean('avisos.foraDoHorario');
        if ($fora && ! array_filter(array_column($horario, 'abre'))) {
            throw ValidationException::withMessages(['horario.semana' => 'Para responder fora do horário, informe quando a loja atende.']);
        }
        $this->config->salvar(['whatsapp' => [
            'diasResposta' => (int) $d['diasResposta'], 'retomadasPorDia' => (int) $d['retomadasPorDia'], 'mesesMensagens' => (int) $d['mesesMensagens'], 'mesesArquivos' => (int) $d['mesesArquivos'], 'horario' => $horario,
            'avisos' => ['foraDoHorario' => $fora, 'pagamento' => $request->boolean('avisos.pagamento'), 'pedido' => $request->boolean('avisos.pedido'), 'textoForaDoHorario' => trim((string) ($d['avisos']['textoForaDoHorario'] ?? ''))],
        ]]);

        return back()->with('sucesso', 'Configurações do WhatsApp salvas.');
    }
}
