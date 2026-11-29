<?php

namespace App\Support;

use Carbon\CarbonImmutable;
use Illuminate\Http\Request;

/**
 * Período escolhido nos relatórios (Histórico de vendas, Resultados): dia, mês, ano, intervalo ou tudo.
 * Parâmetros: periodo=dia&data=AAAA-MM-DD · periodo=mes&mes=AAAA-MM (padrão) · periodo=ano&ano=AAAA ·
 * periodo=intervalo&de=AAAA-MM-DD&ate=AAAA-MM-DD · periodo=tudo (quando permitido). Nunca passa de hoje.
 */
class Periodo
{
    /** @return array{tipo: string, mes: ?string, data: ?string, ano: ?string, de: ?string, ate: ?string, intervalo: ?array{0: CarbonImmutable, 1: CarbonImmutable}, rotulo: string} */
    public static function doRequest(Request $r, bool $permiteTudo = false): array
    {
        $hoje = Datas::dia();
        $mesAtual = Datas::mes();
        $tipo = (string) $r->query('periodo', 'mes');
        $dataValida = fn ($d) => is_string($d) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) && checkdate((int) substr($d, 5, 2), (int) substr($d, 8, 2), (int) substr($d, 0, 4));
        $base = ['mes' => null, 'data' => null, 'ano' => null, 'de' => null, 'ate' => null];

        if ($tipo === 'tudo' && $permiteTudo) {
            return [...$base, 'tipo' => 'tudo', 'intervalo' => null, 'rotulo' => 'Todo o período'];
        }
        if ($tipo === 'dia') {
            $d = $dataValida($r->query('data')) && $r->query('data') <= $hoje ? $r->query('data') : $hoje;
            $ini = Datas::inicioDoDia($d);

            return [...$base, 'tipo' => 'dia', 'data' => $d, 'intervalo' => [$ini, $ini->addDay()], 'rotulo' => $ini->setTimezone(Datas::FUSO)->locale('pt_BR')->isoFormat('dddd, D [de] MMMM [de] YYYY')];
        }
        if ($tipo === 'ano') {
            $ano = preg_match('/^\d{4}$/', (string) $r->query('ano')) && (int) $r->query('ano') <= (int) substr($hoje, 0, 4) && (int) $r->query('ano') >= 2020 ? (string) $r->query('ano') : substr($hoje, 0, 4);

            return [...$base, 'tipo' => 'ano', 'ano' => $ano, 'intervalo' => [Datas::inicioDoDia("{$ano}-01-01"), Datas::inicioDoDia(((int) $ano + 1).'-01-01')], 'rotulo' => "Ano de {$ano}"];
        }
        if ($tipo === 'intervalo') {
            $de = $dataValida($r->query('de')) ? $r->query('de') : substr($hoje, 0, 8).'01';
            $ate = $dataValida($r->query('ate')) ? min($r->query('ate'), $hoje) : $hoje;
            if ($de > $ate) {
                [$de, $ate] = [$ate, $de];
            }
            $f = fn ($d) => substr($d, 8, 2).'/'.substr($d, 5, 2).'/'.substr($d, 0, 4);

            return [...$base, 'tipo' => 'intervalo', 'de' => $de, 'ate' => $ate, 'intervalo' => [Datas::inicioDoDia($de), Datas::inicioDoDia($ate)->addDay()], 'rotulo' => "De {$f($de)} a {$f($ate)}"];
        }
        $mes = Datas::mesValido($r->query('mes')) && $r->query('mes') <= $mesAtual ? (string) $r->query('mes') : $mesAtual;
        $ini = Datas::inicioDoDia("{$mes}-01");

        return [...$base, 'tipo' => 'mes', 'mes' => $mes, 'intervalo' => Datas::intervaloDoMes($mes), 'rotulo' => ucfirst($ini->setTimezone(Datas::FUSO)->locale('pt_BR')->isoFormat('MMMM [de] YYYY'))];
    }

    /** O que vai para a tela (sem as datas internas). @return array<string, mixed> */
    public static function paraTela(array $p): array
    {
        return array_diff_key($p, ['intervalo' => 0]);
    }
}
