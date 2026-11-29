<?php

namespace App\Http\Controllers\Painel;

use App\Http\Controllers\Controller;
use App\Queries\Relatorios;
use App\Services\Config;
use App\Services\Sugestoes;
use App\Support\Datas;
use App\Support\Periodo;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Resultados e lucro do gestor (porta de painel/resultados/page.tsx). */
class ResultadosController extends Controller
{
    public function __invoke(Request $request, Config $config, Sugestoes $sugestoes): Response
    {
        $atual = Datas::mes();
        // Período (docs/31): dia, mês (padrão), ano, intervalo ou todo o período.
        $per = Periodo::doRequest($request, permiteTudo: true);
        $tudo = $per['tipo'] === 'tudo';
        $mes = $per['mes'] ?? $atual;
        $periodo = $per['intervalo'];

        return Inertia::render('Painel/Resultados', [
            'mes' => $mes, 'atual' => $atual, 'tudo' => $tudo, 'periodo' => Periodo::paraTela($per),
            'r' => Relatorios::resultados($periodo), 'cupons' => Relatorios::cupons($periodo),
            'serie' => $per['tipo'] !== 'mes' ? null : ['atual' => Relatorios::serieDoMes($mes), 'anterior' => Relatorios::serieDoMes(Datas::somarMeses($mes, -1))],
            'sugestoes' => $sugestoes->conversao($request->user(), $periodo[0] ?? null, $periodo[1] ?? null),
            'atendimento' => $config->get('atendimento.ligado') ? Relatorios::atendimento($periodo) : null,
        ]);
    }
}
