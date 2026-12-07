<?php

namespace Tests\Feature;

use App\Enums\StatusPedido;
use App\Models\AtividadeEquipe;
use App\Models\CaixaTurno;
use App\Models\Cliente;
use App\Models\Pedido;
use App\Models\User;
use App\Services\Pedidos\Pedidos;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

/** Caixa novo (docs/32): turno, idempotência, autorização do gestor e resumo da cliente. */
class CaixaTurnoTest extends TestCase
{
    use MundoDeTeste, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarMundo();
    }

    /** @return array<string, mixed> */
    private function enviar(User $u, string $url, array $dados = []): array
    {
        return $this->actingAs($u)->postJson($url, $dados)->assertOk()->json();
    }

    /** @return array<string, mixed> */
    private function vendaDe(int $varianteId, float $valor, array $extra = []): array
    {
        return ['linhas' => [['varianteId' => $varianteId, 'quantidade' => 1]], 'pagamentos' => [['forma' => 'dinheiro', 'valor' => $valor, 'recebido' => $valor]], ...$extra];
    }

    public function test_sem_turno_nao_vende_e_so_um_turno_aberto_por_vez(): void
    {
        ['v' => $v] = $this->produtoDeTeste(['M' => 3], 50);
        $this->assertStringContainsString('caixa está fechado', $this->enviar($this->vendedora, '/caixa/vendas', $this->vendaDe($v['M'], 50))['erro']);
        $this->assertSame(3, $this->variante($v['M'])->estoque);
        $this->assertFalse(Pedido::query()->where('status', StatusPedido::Confirmado)->exists());

        $aberto = $this->enviar($this->vendedora, '/caixa/turno', ['fundo' => 150]);
        $this->assertSame([true, true, 150.0], [$aberto['ok'], $aberto['turno']['aberto'], (float) $aberto['turno']['fundo']]);
        $this->assertStringContainsString('já está aberto por Ana Paula', $this->enviar($this->gestora, '/caixa/turno', ['fundo' => 10])['erro']);
        $this->assertSame(1, CaixaTurno::query()->count());
        $this->assertTrue(AtividadeEquipe::query()->where('tipo', 'caixa_aberto')->where('usuarioId', $this->vendedora->id)->exists());

        $r = $this->enviar($this->vendedora, '/caixa/vendas', $this->vendaDe($v['M'], 50));
        $this->assertTrue($r['ok']);
        $this->assertSame(CaixaTurno::query()->value('id'), Pedido::query()->find($r['pedidoId'])->caixaTurnoId);
    }

    public function test_sangria_suprimento_e_fechamento_as_cegas_com_diferenca(): void
    {
        ['v' => $v] = $this->produtoDeTeste(['M' => 5], 80);
        $this->enviar($this->vendedora, '/caixa/turno', ['fundo' => 100]);
        $this->enviar($this->vendedora, '/caixa/vendas', ['linhas' => [['varianteId' => $v['M'], 'quantidade' => 1]], 'pagamentos' => [['forma' => 'dinheiro', 'valor' => 80, 'recebido' => 100]]]);
        $this->enviar($this->vendedora, '/caixa/vendas', ['linhas' => [['varianteId' => $v['M'], 'quantidade' => 1]], 'pagamentos' => [['forma' => 'pix', 'valor' => 80]]]);
        // Venda desfeita depois sai do esperado.
        $desfeita = $this->enviar($this->vendedora, '/caixa/vendas', $this->vendaDe($v['M'], 80));
        app(Pedidos::class)->desfazerVenda($desfeita['pedidoId'], $this->gestora->id, 'teste');

        $this->assertStringContainsString('motivo', $this->enviar($this->vendedora, '/caixa/turno/movimento', ['tipo' => 'sangria', 'valor' => 10, 'motivo' => 'x'])['erro']);
        $this->assertStringContainsString('passa do dinheiro', $this->enviar($this->vendedora, '/caixa/turno/movimento', ['tipo' => 'sangria', 'valor' => 500, 'motivo' => 'Depósito'])['erro']);
        $sup = $this->enviar($this->vendedora, '/caixa/turno/movimento', ['tipo' => 'suprimento', 'valor' => 20, 'motivo' => 'Troco extra']);
        $this->assertTrue($sup['ok']);
        $this->assertNull($sup['turno']['esperado'], 'a vendedora não vê o esperado antes de contar');
        $sangria = $this->enviar($this->gestora, '/caixa/turno/movimento', ['tipo' => 'sangria', 'valor' => 50, 'motivo' => 'Depósito no banco']);
        // Gestora vê: 100 fundo + 80 dinheiro + 20 suprimento − 50 sangria.
        $this->assertSame([150.0, 80.0], [(float) $sangria['turno']['esperado'], (float) $sangria['turno']['dinheiro']]);
        $this->assertCount(2, $sangria['turno']['movimentos']);

        $fechado = $this->enviar($this->vendedora, '/caixa/turno/fechar', ['contado' => 145.5, 'observacao' => 'Faltou uma moeda']);
        $t = $fechado['turno'];
        $this->assertSame([false, 150.0, 145.5, -4.5, 2, 160.0], [$t['aberto'], (float) $t['esperado'], (float) $t['contado'], (float) $t['diferenca'], $t['vendas'], (float) $t['total']]);
        $this->assertSame(20.0, (float) $t['troco']);
        $this->assertStringContainsString('falta de R$', AtividadeEquipe::query()->where('tipo', 'caixa_fechado')->value('descricao'));
        $this->assertStringContainsString('já está fechado', $this->enviar($this->vendedora, '/caixa/turno/fechar', ['contado' => 1])['erro']);

        // Próxima abertura sugere o que ficou na gaveta; vendas do dia mostram o turno.
        $this->actingAs($this->vendedora)->get('/caixa')->assertInertia(fn (AssertableInertia $p) => $p->where('turno', null)->where('fundoSugerido', 145.5));
        $this->actingAs($this->gestora)->get('/caixa/vendas')->assertInertia(fn (AssertableInertia $p) => $p->has('r.turnos', 1)->where('r.turnos.0.diferenca', -4.5)->has('r.porHora', 24));
    }

    public function test_mesma_chave_nao_grava_a_venda_duas_vezes(): void
    {
        ['v' => $v] = $this->produtoDeTeste(['M' => 5], 70);
        $this->enviar($this->vendedora, '/caixa/turno', ['fundo' => 0]);
        $chave = (string) Str::uuid();
        $a = $this->enviar($this->vendedora, '/caixa/vendas', $this->vendaDe($v['M'], 70, ['chave' => $chave]));
        $b = $this->enviar($this->vendedora, '/caixa/vendas', $this->vendaDe($v['M'], 70, ['chave' => $chave]));
        $this->assertSame([true, true, $a['pedidoId']], [$a['ok'], $b['repetida'], $b['pedidoId']]);
        $this->assertSame(1, Pedido::query()->where('status', StatusPedido::Confirmado)->count());
        $this->assertSame(4, $this->variante($v['M'])->estoque);
        // Outra chave é outra venda.
        $this->enviar($this->vendedora, '/caixa/vendas', $this->vendaDe($v['M'], 70, ['chave' => (string) Str::uuid()]));
        $this->assertSame(2, Pedido::query()->where('status', StatusPedido::Confirmado)->count());
    }

    public function test_autorizacao_do_gestor_para_desconto_acima_do_limite(): void
    {
        ['v' => $v] = $this->produtoDeTeste(['M' => 5], 100);
        $this->enviar($this->vendedora, '/caixa/turno', ['fundo' => 0]);
        $venda = fn (?string $token, float $pct = 20) => [
            'linhas' => [['varianteId' => $v['M'], 'quantidade' => 1]], 'descontoGeral' => ['tipo' => 'percentual', 'valor' => $pct],
            'pagamentos' => [['forma' => 'pix', 'valor' => 100 - $pct]], 'autorizacao' => $token,
        ];
        $this->assertStringContainsString('Senha não confere', $this->enviar($this->vendedora, '/caixa/autorizacao', ['gestorId' => $this->gestora->id, 'senha' => 'errada', 'desconto' => 0.2])['erro']);
        $this->assertFalse($this->enviar($this->vendedora, '/caixa/autorizacao', ['gestorId' => $this->vendedora->id, 'senha' => 'senha-de-teste', 'desconto' => 0.2])['ok'], 'só gestor autoriza');

        $ok = $this->enviar($this->vendedora, '/caixa/autorizacao', ['gestorId' => $this->gestora->id, 'senha' => 'senha-de-teste', 'desconto' => 0.2]);
        $this->assertSame([true, 'Gestora'], [$ok['ok'], $ok['gestor']]);
        // Mais desconto que o autorizado, ou outra vendedora com o mesmo token: não vale.
        $this->assertStringContainsString('autorizar', $this->enviar($this->vendedora, '/caixa/vendas', $venda($ok['token'], 25))['erro']);
        $outra = User::factory()->vendedor()->create();
        $this->assertFalse($this->enviar($outra, '/caixa/vendas', $venda($ok['token']))['ok']);

        $r = $this->enviar($this->vendedora, '/caixa/vendas', $venda($ok['token']));
        $this->assertSame([true, 80, 'Gestora'], [$r['ok'], $r['total'], $r['autorizadoPor']]);
        $this->assertTrue(AtividadeEquipe::query()->where('tipo', 'desconto_autorizado')->where('usuarioId', $this->gestora->id)->where('pedidoId', $r['pedidoId'])->exists());
        // Uso único.
        $this->assertFalse($this->enviar($this->vendedora, '/caixa/vendas', $venda($ok['token']))['ok']);
    }

    public function test_gerente_autoriza_desconto_e_registra_o_proprio_acima_do_limite(): void
    {
        ['v' => $v] = $this->produtoDeTeste(['M' => 5], 100);
        $gerente = User::factory()->gerente()->create(['name' => 'Gerente Gil']);
        $this->enviar($this->vendedora, '/caixa/turno', ['fundo' => 0]);
        $venda = fn (?string $token) => [
            'linhas' => [['varianteId' => $v['M'], 'quantidade' => 1]], 'descontoGeral' => ['tipo' => 'percentual', 'valor' => 20],
            'pagamentos' => [['forma' => 'pix', 'valor' => 80]], 'autorizacao' => $token,
        ];
        $this->actingAs($this->vendedora)->get('/caixa')->assertInertia(fn (AssertableInertia $x) => $x->where('gestores', fn ($g) => collect($g)->pluck('name')->contains('Gerente Gil')));

        $ok = $this->enviar($this->vendedora, '/caixa/autorizacao', ['gestorId' => $gerente->id, 'senha' => 'senha-de-teste', 'desconto' => 0.2]);
        $this->assertSame([true, 'Gerente Gil'], [$ok['ok'], $ok['gestor']]);
        $r = $this->enviar($this->vendedora, '/caixa/vendas', $venda($ok['token']));
        $this->assertSame([true, 'Gerente Gil'], [$r['ok'], $r['autorizadoPor']]);
        $this->assertTrue(AtividadeEquipe::query()->where('tipo', 'desconto_autorizado')->where('usuarioId', $gerente->id)->exists());

        // A venda do próprio gerente passa do limite sem pedir autorização.
        $this->assertSame([true, null], array_values(array_intersect_key($this->enviar($gerente, '/caixa/vendas', $venda(null)), ['ok' => 0, 'autorizadoPor' => 0])));
    }

    public function test_autorizacao_limita_tentativas(): void
    {
        foreach (range(1, 5) as $_) {
            $this->enviar($this->vendedora, '/caixa/autorizacao', ['gestorId' => $this->gestora->id, 'senha' => 'errada', 'desconto' => 0.3]);
        }
        $r = $this->enviar($this->vendedora, '/caixa/autorizacao', ['gestorId' => $this->gestora->id, 'senha' => 'senha-de-teste', 'desconto' => 0.3]);
        $this->assertSame(false, $r['ok']);
        $this->assertStringContainsString('Muitas tentativas', $r['erro']);
    }

    public function test_resumo_da_cliente_respeita_a_carteira(): void
    {
        ['v' => $v] = $this->produtoDeTeste(['M' => 5, 'G' => 5], 90);
        $this->enviar($this->vendedora, '/caixa/turno', ['fundo' => 0]);
        foreach (['M', 'M', 'G'] as $t) {
            $this->enviar($this->vendedora, '/caixa/vendas', ['linhas' => [['varianteId' => $v[$t], 'quantidade' => 1]], 'clienteId' => $this->cliente->id, 'pagamentos' => [['forma' => 'debito', 'valor' => 90]]]);
        }
        $this->actingAs($this->vendedora)->getJson("/caixa/clientes/{$this->cliente->id}")->assertOk()
            ->assertJson(['compras' => 3, 'gasto' => 270, 'ticketMedio' => 90, 'tamanhos' => ['M', 'G']]);
        $outra = User::factory()->vendedor()->create();
        $this->actingAs($outra)->getJson("/caixa/clientes/{$this->cliente->id}")->assertNotFound();
        $deOutra = Cliente::query()->create(['vendedorId' => $outra->id, 'nome' => 'X', 'telefone' => '(49) 99000-1111']);
        $this->actingAs($this->gestora)->getJson("/caixa/clientes/{$deOutra->id}")->assertOk()->assertJson(['compras' => 0]);
    }
}
