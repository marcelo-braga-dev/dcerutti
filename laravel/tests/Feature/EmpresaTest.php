<?php

namespace Tests\Feature;

use App\Services\Config;
use App\Support\Politicas;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

/** Dados legais da empresa e políticas da loja (docs/31, L1 e L2). */
class EmpresaTest extends TestCase
{
    use MundoDeTeste, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarMundo();
    }

    public function test_paginas_publicas_com_o_modelo_e_os_dados_da_loja(): void
    {
        $this->get('/trocas')->assertOk()->assertInertia(fn (AssertableInertia $p) => $p->component('Conta/Politica')->where('titulo', 'Trocas e devoluções')
            ->where('texto', fn (string $t) => str_contains($t, 'Direito de arrependimento') && str_contains($t, 'art. 49') && ! str_contains($t, '{whatsapp}'))
            ->where('identidade.empresa.cnpj', '42.388.147/0001-40'));
        $this->get('/termos')->assertOk()->assertInertia(fn (AssertableInertia $p) => $p->where('titulo', 'Termos de uso')->where('texto', fn (string $t) => str_contains($t, 'CNPJ 42.388.147/0001-40')));
        $this->get('/outra-politica')->assertNotFound();
    }

    public function test_gestor_salva_dados_e_texto_proprio_e_vendedora_nao(): void
    {
        $this->actingAs($this->vendedora)->put('/painel/configuracoes/empresa', ['razaoSocial' => 'X'])->assertStatus(403);
        $this->actingAs($this->gestora)->put('/painel/configuracoes/empresa', ['cnpj' => '123'])->assertSessionHasErrors(['cnpj' => 'O CNPJ tem 14 números.']);
        $this->actingAs($this->gestora)->put('/painel/configuracoes/empresa', [
            'razaoSocial' => 'Cerutti Modas Ltda', 'cnpj' => '11222333000181', 'endereco' => 'Rua A, 10 - Centro, Maravilha/SC', 'email' => 'Contato@Loja.com',
            'horario' => 'Seg. a sex.', 'trocas' => "## Regra da loja\nTroca em 15 dias.", 'termos' => Politicas::TERMOS,
        ])->assertSessionHas('sucesso');
        $this->app->forgetScopedInstances();
        $c = app(Config::class);
        $this->assertSame(['Cerutti Modas Ltda', '11.222.333/0001-81', 'contato@loja.com'], [$c->get('empresa.razaoSocial'), $c->get('empresa.cnpj'), $c->get('empresa.email')]);
        $this->assertSame(['## Regra da loja'."\n".'Troca em 15 dias.', ''], [$c->get('politicas.trocas'), $c->get('politicas.termos')], 'igual ao modelo fica vazio');
        $this->get('/trocas')->assertInertia(fn (AssertableInertia $p) => $p->where('texto', "## Regra da loja\nTroca em 15 dias.")->where('proprio', true));
    }
}
