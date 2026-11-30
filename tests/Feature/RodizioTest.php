<?php

namespace Tests\Feature;

use App\Models\Cliente;
use App\Models\RodizioEncaminhamento;
use App\Models\RodizioVendedor;
use App\Models\User;
use App\Services\Config;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

/** Rodízio de clientes (docs/31): cliente que chega sozinha vai para a vendedora da vez, sem beneficiar ninguém. */
class RodizioTest extends TestCase
{
    use MundoDeTeste, RefreshDatabase;

    private int $n = 0;

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarMundo();
        config(['services.cadastro_por_ip' => 50]);
    }

    private function cadastrar(array $extra = []): Cliente
    {
        $this->n++;
        auth()->logout();
        $this->post('/cadastro', ['nome' => "Cliente Rodizio {$this->n}", 'telefone' => '4999911'.str_pad((string) $this->n, 4, '0', STR_PAD_LEFT), 'email' => "rod{$this->n}@exemplo.com", 'senha' => 'senha-forte-1', 'aceite' => true, ...$extra])
            ->assertSessionHasNoErrors();

        return Cliente::query()->where('email', "rod{$this->n}@exemplo.com")->firstOrFail();
    }

    public function test_reveza_entre_as_vendedoras_e_registra_o_encaminhamento(): void
    {
        $b = User::factory()->vendedor()->create(['name' => 'Bruna']);
        $c = User::factory()->vendedor()->create(['name' => 'Carla']);
        $recebeu = collect(range(1, 6))->map(fn () => $this->cadastrar()->vendedorId);
        // Três vendedoras: cada uma recebe duas, sem repetir em seguida.
        $this->assertEqualsCanonicalizing([$this->vendedora->id, $b->id, $c->id], $recebeu->take(3)->all());
        $this->assertSame($recebeu->take(3)->all(), $recebeu->slice(3)->values()->all());
        $this->assertSame(6, RodizioEncaminhamento::query()->where('motivo', 'rodizio')->where('origem', 'cadastro')->count());
    }

    public function test_convite_nao_gasta_a_vez_e_pausa_ou_fora_do_rodizio_nao_recebe(): void
    {
        $b = User::factory()->vendedor()->create(['name' => 'Bruna']);
        $primeira = $this->cadastrar()->vendedorId;
        $outra = $primeira === $b->id ? $this->vendedora : $b;
        $this->assertSame($primeira, $this->cadastrar(['vendedorId' => $primeira])->vendedorId);
        $this->assertSame('convite', RodizioEncaminhamento::query()->latest('id')->value('motivo'));
        $this->assertSame($outra->id, $this->cadastrar()->vendedorId, 'o convite não tirou a vez de ninguém');

        RodizioVendedor::query()->whereKey($primeira)->update(['participa' => false]);
        $this->assertSame($outra->id, $this->cadastrar()->vendedorId);
        RodizioVendedor::query()->whereKey($primeira)->update(['participa' => true, 'pausadoAte' => now()->addDays(3)]);
        $this->assertSame($outra->id, $this->cadastrar()->vendedorId);

        app(Config::class)->salvar(['rodizio' => ['ligado' => false], 'vendedorPadraoId' => $primeira]);
        $this->assertSame($primeira, $this->cadastrar()->vendedorId);
        $this->assertSame('padrao', RodizioEncaminhamento::query()->latest('id')->value('motivo'));
    }

    public function test_pagina_do_gestor_fila_passar_a_vez_e_permissao(): void
    {
        $b = User::factory()->vendedor()->create(['name' => 'Bruna']);
        $this->cadastrar();
        auth()->logout();
        $this->actingAs($this->vendedora)->get('/painel/rodizio')->assertRedirect('/painel');
        $this->actingAs($this->gestora)->get('/painel/rodizio')->assertOk()->assertInertia(fn (AssertableInertia $p) => $p->component('Painel/Rodizio')
            ->where('ligado', true)->has('fila', 2)->where('totais.recebidos', 1)->has('porVendedor', 1)->has('encaminhamentos', 1));
        $proxima = RodizioVendedor::query()->orderByRaw('ultimoEm is not null, ultimoEm')->value('vendedorId');
        $this->actingAs($this->gestora)->post("/painel/rodizio/{$proxima}/passar")->assertSessionHas('sucesso');
        $this->assertNotSame($proxima, $this->cadastrar()->vendedorId);
        $this->actingAs($this->gestora)->post("/painel/rodizio/{$b->id}", ['pausar' => true, 'pausadoAte' => now()->addDays(2)->format('Y-m-d')])->assertSessionHas('sucesso');
        $this->assertNotNull(RodizioVendedor::query()->find($b->id)->pausadoAte);
        $this->actingAs($this->gestora)->post('/painel/rodizio', ['ligado' => false])->assertSessionHas('sucesso');
        $this->assertFalse((bool) app(Config::class)->get('rodizio.ligado'));
    }
}
