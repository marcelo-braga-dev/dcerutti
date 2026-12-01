<?php

namespace App\Queries;

use App\Enums\StatusPedido;
use App\Models\CaixaTurno;
use App\Models\Cliente;
use App\Models\Pedido;
use App\Models\PedidoItem;
use App\Models\User;
use App\Models\Variante;
use App\Services\Catalogo;
use App\Services\TurnoCaixa;
use App\Support\Datas;
use App\Support\Escopo;
use Carbon\CarbonImmutable;

/**
 * O que a tela do caixa precisa (src/server/consultas/caixa.ts). O catálogo vai inteiro para o navegador: a busca e os
 * filtros respondem na hora. O servidor confere tudo ao gravar.
 */
class Caixa
{
    public function __construct(private Catalogo $catalogo, private TurnoCaixa $turnos) {}

    /** @return list<array<string, mixed>> */
    public function produtos(): array
    {
        $eans = Variante::query()->whereHas('produto', fn ($q) => $q->where('ativo', true))->pluck('ean', 'id');
        $vendidos = PedidoItem::query()->where('situacao', '<>', 'devolvido')
            ->whereHas('pedido', fn ($q) => $q->where('status', StatusPedido::Confirmado)->where('confirmadoEm', '>=', now()->subDays(90)))
            ->selectRaw('produtoId, sum(quantidade) as n')->groupBy('produtoId')->pluck('n', 'produtoId');

        return array_map(fn ($p) => [
            'id' => $p['id'], 'referencia' => $p['referencia'], 'nome' => $p['nome'], 'marca' => $p['marca'], 'marcaSlug' => $p['marcaSlug'], 'categoria' => $p['categoria'],
            'categoriaSlug' => $p['categoriaSlug'], 'genero' => $p['genero'], 'corNome' => $p['corNome'] ?? $p['cor'], 'preco' => $p['preco'], 'precoCheio' => $p['precoCheio'],
            'imperdivel' => $p['imperdivel'], 'imagem' => $p['imagens'][0] ?? null, 'modelo' => $p['modelo'] ?? null, 'vendidos' => (int) ($vendidos[$p['id']] ?? 0),
            'variantes' => array_map(fn ($v) => [...$v, 'ean' => $eans[$v['id']] ?? null], $p['variantes']),
        ], $this->catalogo->lista());
    }

    /**
     * A cliente no balcão (docs/32): compras confirmadas, quanto gastou, ticket médio, a última compra e os tamanhos que
     * mais leva. O vendedor só vê as clientes dele; null se não pode ver.
     *
     * @return ?array{compras: int, gasto: float, ticketMedio: float, ultimaEm: ?string, tamanhos: list<string>, desde: string}
     */
    public function cliente(User $u, string $id): ?array
    {
        $c = Cliente::query()->find($id, ['id', 'vendedorId', 'criadoEm']);
        if (! $c || ! Escopo::podeAcessar($u, $c->vendedorId)) {
            return null;
        }
        $pedidos = Pedido::query()->where('clienteId', $c->id)->where('status', StatusPedido::Confirmado);
        $compras = (clone $pedidos)->count();
        $gasto = round((float) (clone $pedidos)->sum('total'), 2);
        $tamanhos = PedidoItem::query()->where('situacao', '<>', 'devolvido')->whereHas('pedido', fn ($q) => $q->where('clienteId', $c->id)->where('status', StatusPedido::Confirmado))
            ->selectRaw('tamanho, sum(quantidade) as n')->groupBy('tamanho')->orderByDesc('n')->limit(3)->pluck('tamanho')->all();

        return [
            'compras' => $compras, 'gasto' => $gasto, 'ticketMedio' => $compras ? round($gasto / $compras, 2) : 0.0,
            'ultimaEm' => (clone $pedidos)->max('confirmadoEm') ? CarbonImmutable::parse((clone $pedidos)->max('confirmadoEm'))->toIso8601String() : null,
            'tamanhos' => array_values(array_filter($tamanhos)), 'desde' => CarbonImmutable::parse($c->criadoEm)->toIso8601String(),
        ];
    }

    /** @return array{dia: string, inicio: CarbonImmutable, fim: CarbonImmutable} */
    private static function intervalo(?string $dia): array
    {
        $d = $dia && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dia) ? $dia : Datas::dia();

        return ['dia' => $d, 'inicio' => Datas::inicioDoDia($d), 'fim' => Datas::fimDoDia($d)];
    }

    /** Total e quantidade das vendas do caixa de hoje (topo da tela). O vendedor vê as dele. @return array{total: float, vendas: int} */
    public function resumo(User $u): array
    {
        ['inicio' => $i, 'fim' => $f] = self::intervalo(null);
        $q = Escopo::vendedor(Pedido::query(), $u)->where('origem', 'balcao')->where('status', StatusPedido::Confirmado)->whereBetween('confirmadoEm', [$i, $f]);

        return ['total' => (float) (clone $q)->sum('total'), 'vendas' => $q->count()];
    }

    /** Vendas do caixa do dia, com pagamentos, e os totais do fechamento (por forma e por vendedora). @return array<string, mixed> */
    public function vendasDoDia(User $u, ?string $dia): array
    {
        ['dia' => $d, 'inicio' => $i, 'fim' => $f] = self::intervalo($dia);
        // Confirmadas e as desfeitas depois de confirmadas; as que o caixa cancelou antes de confirmar ficam fora.
        $pedidos = Escopo::vendedor(Pedido::query(), $u)->where('origem', 'balcao')->whereBetween('criadoEm', [$i, $f])
            ->where(fn ($q) => $q->where('status', StatusPedido::Confirmado)->orWhere(fn ($c) => $c->where('status', StatusPedido::Cancelado)->whereNotNull('confirmadoEm')))
            ->with(['vendedor:id,name', 'itens:id,pedidoId,quantidade,nome,tamanho,imagem', 'pagamentos:id,pedidoId,forma,valor,parcelas,recebido'])
            ->latest('criadoEm')->get();
        $validas = $pedidos->where('status', StatusPedido::Confirmado);
        $porForma = [];
        $porVendedor = [];
        $troco = 0.0;
        foreach ($validas as $p) {
            foreach ($p->pagamentos as $g) {
                $forma = $g->forma->value;
                $porForma[$forma] ??= ['forma' => $forma, 'valor' => 0.0, 'n' => 0];
                $porForma[$forma]['valor'] += (float) $g->valor;
                $porForma[$forma]['n']++;
                if ($forma === 'dinheiro' && $g->recebido !== null) {
                    $troco += max(0, (float) $g->recebido - (float) $g->valor);
                }
            }
            $nome = $p->vendedor->name;
            $porVendedor[$nome] ??= ['nome' => $nome, 'valor' => 0.0, 'n' => 0];
            $porVendedor[$nome]['valor'] += (float) $p->total;
            $porVendedor[$nome]['n']++;
        }
        $ordenar = function (array $l): array {
            $l = array_values($l);
            usort($l, fn ($a, $b) => $b['valor'] <=> $a['valor']);

            return array_map(fn ($x) => [...$x, 'valor' => round($x['valor'], 2)], $l);
        };
        $total = round($validas->sum(fn ($p) => (float) $p->total), 2);
        // Vendas por hora (fuso da loja), para o gráfico do dia.
        $porHora = array_fill(0, 24, 0.0);
        foreach ($validas as $p) {
            $porHora[(int) CarbonImmutable::instance($p->criadoEm)->setTimezone(Datas::FUSO)->format('G')] += (float) $p->total;
        }
        // Turnos que encostam no dia (abertos nele, ou abertos antes e fechados nele ou ainda abertos).
        $turnos = CaixaTurno::query()->where('abertoEm', '<=', $f)->where(fn ($q) => $q->whereNull('fechadoEm')->orWhere('fechadoEm', '>=', $i))
            ->orderBy('abertoEm')->get()->map(fn (CaixaTurno $t) => $this->turnos->resumo($t, $u->ehGestor()))->values()->all();

        return [
            'dia' => $d, 'total' => $total, 'vendas' => $validas->count(), 'pecas' => $validas->sum(fn ($p) => $p->itens->sum('quantidade')),
            'ticketMedio' => $validas->count() ? round($total / $validas->count(), 2) : 0, 'troco' => round($troco, 2),
            'porForma' => $ordenar($porForma), 'porVendedor' => $ordenar($porVendedor), 'desfeitas' => $pedidos->where('status', StatusPedido::Cancelado)->count(),
            'porHora' => array_map(fn ($v) => round($v, 2), $porHora), 'turnos' => $turnos,
            'pedidos' => $pedidos->map(fn (Pedido $p) => [
                'id' => $p->id, 'codigo' => $p->codigo, 'status' => $p->status->value, 'criadoEm' => $p->criadoEm->toIso8601String(), 'total' => (float) $p->total,
                'nomeCliente' => $p->nomeCliente, 'codigoCupom' => $p->codigoCupom, 'vendedor' => $p->vendedor->name, 'turnoId' => $p->caixaTurnoId,
                'itens' => $p->itens->map(fn ($x) => ['quantidade' => $x->quantidade, 'nome' => $x->nome, 'tamanho' => $x->tamanho, 'imagem' => $x->imagem])->values(),
                'pagamentos' => $p->pagamentos->map(fn ($g) => ['forma' => $g->forma->value, 'valor' => (float) $g->valor, 'parcelas' => $g->parcelas, 'recebido' => $g->recebido === null ? null : (float) $g->recebido])->values(),
            ])->values(),
        ];
    }
}
