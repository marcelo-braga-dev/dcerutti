<?php

namespace App\Services;

use App\Enums\OrigemPedido;
use App\Enums\StatusPedido;
use App\Exceptions\ErroNegocio;
use App\Models\CaixaMovimento;
use App\Models\CaixaTurno;
use App\Models\Pagamento;
use App\Models\Pedido;
use App\Models\User;
use App\Support\Datas;
use App\Support\Dinheiro;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Turno do caixa (docs/32): a gaveta da loja é uma só, então há no máximo um turno aberto. Abre com o fundo de troco,
 * recebe sangrias e suprimentos e fecha com a contagem do dinheiro às cegas: quem conta não vê o esperado antes; a
 * diferença aparece depois. Esperado = fundo + dinheiro das vendas confirmadas + suprimentos − sangrias.
 */
class TurnoCaixa
{
    public const MOTIVO_MAX = 120;

    public function __construct(private Equipe $equipe) {}

    public function atual(): ?CaixaTurno
    {
        return CaixaTurno::query()->where('status', 'aberto')->latest('abertoEm')->first();
    }

    /** Sugestão de fundo: o dinheiro contado no último fechamento (o que ficou na gaveta). */
    public function fundoSugerido(): float
    {
        return (float) (CaixaTurno::query()->where('status', 'fechado')->latest('fechadoEm')->value('contado') ?? 0);
    }

    public function abrir(User $u, float $fundo, ?string $observacao = null): CaixaTurno
    {
        if ($fundo < 0 || $fundo > 100000) {
            throw new ErroNegocio('Informe o fundo de troco (de R$ 0 a R$ 100.000).');
        }

        return Cache::lock('caixa:turno', 10)->block(5, function () use ($u, $fundo, $observacao) {
            if ($ja = $this->atual()) {
                $quem = $ja->abertoPor?->name ?? 'alguém da equipe';
                throw new ErroNegocio("O caixa já está aberto por {$quem} desde ".CarbonImmutable::instance($ja->abertoEm)->setTimezone(Datas::FUSO)->format('d/m').' às '.CarbonImmutable::instance($ja->abertoEm)->setTimezone(Datas::FUSO)->format('H:i').'.');
            }
            $t = CaixaTurno::query()->create(['status' => 'aberto', 'abertoPorId' => $u->id, 'abertoEm' => now(), 'fundo' => round($fundo, 2), 'observacao' => $observacao ? mb_substr(trim($observacao), 0, 300) : null]);
            $this->equipe->registrar($u->id, 'caixa_aberto', ['valor' => $fundo, 'descricao' => 'Fundo de troco '.Dinheiro::brl($fundo)]);

            return $t;
        });
    }

    /** Sangria (tira da gaveta) ou suprimento (põe troco). A sangria não passa do dinheiro que há na gaveta. */
    public function movimentar(User $u, string $tipo, float $valor, string $motivo): CaixaMovimento
    {
        if (! in_array($tipo, ['sangria', 'suprimento'], true)) {
            throw new ErroNegocio('Escolha sangria ou suprimento.');
        }
        $motivo = mb_substr(trim((string) preg_replace('/\s+/u', ' ', $motivo)), 0, self::MOTIVO_MAX);
        if (mb_strlen($motivo) < 3) {
            throw new ErroNegocio('Diga o motivo (ex.: depósito no banco, troco do dia).');
        }
        if ($valor <= 0 || $valor > 100000) {
            throw new ErroNegocio('Informe um valor maior que zero.');
        }

        return Cache::lock('caixa:turno', 10)->block(5, function () use ($u, $tipo, $valor, $motivo) {
            $t = $this->atual() ?? throw new ErroNegocio('O caixa está fechado. Abra o caixa primeiro.');
            if ($tipo === 'sangria') {
                $naGaveta = $this->contas($t)['esperado'];
                if (round($valor, 2) > round($naGaveta, 2) + 0.001) {
                    throw new ErroNegocio('A sangria passa do dinheiro que deveria haver na gaveta ('.Dinheiro::brl($naGaveta).'). Confira o valor.');
                }
            }
            $m = CaixaMovimento::query()->create(['turnoId' => $t->id, 'tipo' => $tipo, 'valor' => round($valor, 2), 'motivo' => $motivo, 'usuarioId' => $u->id, 'criadoEm' => now()]);
            $this->equipe->registrar($u->id, 'caixa_movimento', ['valor' => $valor, 'descricao' => ($tipo === 'sangria' ? 'Sangria' : 'Suprimento').' · '.$motivo]);

            return $m;
        });
    }

    /** Fecha o turno com o dinheiro contado; devolve o resumo completo (com o esperado e a diferença). @return array<string, mixed> */
    public function fechar(User $u, float $contado, ?string $observacao = null): array
    {
        if ($contado < 0 || $contado > 1000000) {
            throw new ErroNegocio('Informe quanto dinheiro há na gaveta.');
        }

        return Cache::lock('caixa:turno', 10)->block(5, function () use ($u, $contado, $observacao) {
            $t = $this->atual() ?? throw new ErroNegocio('O caixa já está fechado.');
            $c = $this->contas($t);
            $diferenca = round($contado - $c['esperado'], 2);
            DB::transaction(fn () => $t->update([
                'status' => 'fechado', 'fechadoPorId' => $u->id, 'fechadoEm' => now(), 'contado' => round($contado, 2), 'esperado' => $c['esperado'],
                'diferenca' => $diferenca, 'resumo' => $c, 'observacao' => trim(implode(' · ', array_filter([$t->observacao, $observacao ? mb_substr(trim($observacao), 0, 200) : null]))) ?: null,
            ]));
            $texto = abs($diferenca) < 0.005 ? 'conferido' : ($diferenca > 0 ? 'sobra de '.Dinheiro::brl($diferenca) : 'falta de '.Dinheiro::brl(-$diferenca));
            $this->equipe->registrar($u->id, 'caixa_fechado', ['valor' => $c['total'], 'descricao' => 'Dinheiro contado '.Dinheiro::brl($contado)." · {$texto}"]);

            return $this->resumo($t->fresh(), true);
        });
    }

    /**
     * Contas do turno, a partir das vendas confirmadas ligadas a ele (as desfeitas saem) e dos movimentos.
     *
     * @return array{vendas: int, pecas: int, total: float, porForma: list<array{forma: string, valor: float, n: int}>, dinheiro: float, troco: float, suprimentos: float, sangrias: float, esperado: float, fundo: float}
     */
    public function contas(CaixaTurno $t): array
    {
        $pedidos = Pedido::query()->where('caixaTurnoId', $t->id)->where('origem', OrigemPedido::Balcao)->where('status', StatusPedido::Confirmado);
        $ids = (clone $pedidos)->pluck('id');
        $pagamentos = Pagamento::query()->whereIn('pedidoId', $ids)->get(['forma', 'valor', 'recebido']);
        $porForma = [];
        $troco = 0.0;
        foreach ($pagamentos as $g) {
            $f = $g->forma->value;
            $porForma[$f] ??= ['forma' => $f, 'valor' => 0.0, 'n' => 0];
            $porForma[$f]['valor'] += (float) $g->valor;
            $porForma[$f]['n']++;
            if ($f === 'dinheiro' && $g->recebido !== null) {
                $troco += max(0, (float) $g->recebido - (float) $g->valor);
            }
        }
        $porForma = array_values($porForma);
        usort($porForma, fn ($a, $b) => $b['valor'] <=> $a['valor']);
        $porForma = array_map(fn ($x) => [...$x, 'valor' => round($x['valor'], 2)], $porForma);
        $mov = CaixaMovimento::query()->where('turnoId', $t->id)->selectRaw('tipo, sum(valor) as soma')->groupBy('tipo')->pluck('soma', 'tipo');
        $dinheiro = round(collect($porForma)->firstWhere('forma', 'dinheiro')['valor'] ?? 0, 2);
        $suprimentos = round((float) ($mov['suprimento'] ?? 0), 2);
        $sangrias = round((float) ($mov['sangria'] ?? 0), 2);
        $fundo = round((float) $t->fundo, 2);

        return [
            'vendas' => $ids->count(), 'pecas' => (int) DB::table('pedido_item')->whereIn('pedidoId', $ids)->sum('quantidade'),
            'total' => round((float) (clone $pedidos)->sum('total'), 2), 'porForma' => $porForma, 'dinheiro' => $dinheiro, 'troco' => round($troco, 2),
            'suprimentos' => $suprimentos, 'sangrias' => $sangrias, 'fundo' => $fundo, 'esperado' => round($fundo + $dinheiro + $suprimentos - $sangrias, 2),
        ];
    }

    /**
     * O turno para a tela. `$revelar` = mostrar o esperado e a diferença (o gestor sempre; os outros, só depois de fechado):
     * a contagem às cegas não funciona se quem conta já sabe quanto deveria dar.
     *
     * @return array<string, mixed>
     */
    public function resumo(CaixaTurno $t, bool $revelar): array
    {
        $t->loadMissing(['abertoPor:id,name', 'fechadoPor:id,name', 'movimentos.usuario:id,name']);
        $c = $t->aberto() ? $this->contas($t) : ($t->resumo ?? $this->contas($t));
        $mostrar = $revelar || ! $t->aberto();

        return [
            'id' => $t->id, 'aberto' => $t->aberto(), 'abertoEm' => $t->abertoEm->toIso8601String(), 'abertoPor' => $t->abertoPor?->name,
            'fechadoEm' => $t->fechadoEm?->toIso8601String(), 'fechadoPor' => $t->fechadoPor?->name, 'fundo' => (float) $t->fundo,
            'vendas' => $c['vendas'], 'pecas' => $c['pecas'] ?? 0, 'total' => $c['total'], 'porForma' => $c['porForma'], 'troco' => $c['troco'],
            'suprimentos' => $c['suprimentos'], 'sangrias' => $c['sangrias'],
            'dinheiro' => $mostrar ? $c['dinheiro'] : null, 'esperado' => $mostrar ? ($t->aberto() ? $c['esperado'] : (float) $t->esperado) : null,
            'contado' => $t->contado === null ? null : (float) $t->contado, 'diferenca' => $t->diferenca === null || ! $mostrar ? null : (float) $t->diferenca,
            'observacao' => $t->observacao,
            'movimentos' => $t->movimentos->sortBy('criadoEm')->map(fn (CaixaMovimento $m) => [
                'id' => $m->id, 'tipo' => $m->tipo, 'valor' => (float) $m->valor, 'motivo' => $m->motivo, 'usuario' => $m->usuario?->name, 'criadoEm' => $m->criadoEm->toIso8601String(),
            ])->values()->all(),
        ];
    }
}
