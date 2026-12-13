<?php

namespace Tests\Feature;

use App\Models\AtividadeEquipe;
use App\Models\Cliente;
use App\Models\Meta;
use App\Models\Notificacao;
use App\Models\Pedido;
use App\Models\User;
use App\Support\Datas;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

/** Vendedores do gestor (porta das regras de src/server/acoes/gestao.ts). */
class PainelVendedoresTest extends TestCase
{
    use MundoDeTeste, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarMundo();
    }

    public function test_cadastra_com_senha_e_meta_do_mes_e_recusa_email_repetido(): void
    {
        $this->actingAs($this->gestora)->post('/painel/vendedores', ['nome' => 'Bia Costa', 'email' => 'Bia@Loja.com', 'senha' => 'curta'])->assertSessionHasErrors(['senha' => 'Defina uma senha com pelo menos 8 caracteres.']);
        $this->actingAs($this->gestora)->post('/painel/vendedores', ['nome' => 'Bia Costa', 'email' => 'Bia@Loja.com', 'senha' => 'senha-forte-1', 'meta' => '12.000,00', 'telefone' => '49999112233'])->assertRedirect();
        $bia = User::query()->where('email', 'bia@loja.com')->first();
        $this->assertSame(['vendedor', '(49) 99911-2233'], [$bia->papel->value, $bia->telefone]);
        $this->assertSame(12000.0, (float) Meta::query()->where('vendedorId', $bia->id)->where('mes', Datas::mes())->value('valor'));
        $this->actingAs($this->gestora)->post('/painel/vendedores', ['nome' => 'Outra', 'email' => 'bia@loja.com', 'senha' => 'senha-forte-1'])->assertSessionHasErrors(['email' => 'Este e-mail já está em uso.']);
        $this->actingAs($this->vendedora)->get('/painel/vendedores')->assertRedirect('/painel');
    }

    public function test_desativar_exige_transferir_e_leva_clientes_e_pedidos_em_aberto(): void
    {
        $v = $this->produtoDeTeste(['M' => 5])['v'];
        $p = $this->criarPedido([['varianteId' => $v['M'], 'quantidade' => 1]]);
        $nova = User::factory()->vendedor()->create();
        $this->vendedora->forceFill(['remember_token' => 'lembrar-de-mim'])->save();
        $this->actingAs($this->gestora)->post("/painel/vendedores/{$this->vendedora->id}/desativar")->assertSessionHasErrors(['transferirPara' => 'Escolha para quem transferir os clientes e os pedidos em aberto.']);
        $this->actingAs($this->gestora)->post("/painel/vendedores/{$this->vendedora->id}/desativar", ['transferirPara' => $nova->id])->assertSessionHasNoErrors();
        $this->assertFalse($this->vendedora->fresh()->ativo);
        $this->assertNull($this->vendedora->fresh()->remember_token, 'o "lembrar de mim" também cai');
        $this->assertSame($nova->id, Cliente::query()->find($this->cliente->id)->vendedorId);
        $this->assertSame($nova->id, Pedido::query()->find($p['id'])->vendedorId);
        $this->actingAs($this->gestora)->post("/painel/vendedores/{$this->vendedora->id}/reativar")->assertSessionHasNoErrors();
        $this->assertTrue($this->vendedora->fresh()->ativo);
    }

    public function test_perfil_lista_e_meta_de_outro_mes(): void
    {
        $this->actingAs($this->gestora)->get('/painel/vendedores')->assertOk()->assertInertia(fn (AssertableInertia $x) => $x->component('Painel/Vendedores/Index')->has('vendedores', 2));
        $this->actingAs($this->gestora)->get("/painel/vendedores/{$this->vendedora->id}")->assertOk()->assertInertia(fn (AssertableInertia $x) => $x->component('Painel/Vendedores/Show')->where('perfil.clientes', 1));
        $this->actingAs($this->gestora)->post("/painel/vendedores/{$this->vendedora->id}/metas", ['mes' => '2030-01', 'valor' => '9.500'])->assertSessionHasNoErrors();
        $this->assertSame(9500.0, (float) Meta::query()->where('vendedorId', $this->vendedora->id)->where('mes', '2030-01')->value('valor'));
    }

    public function test_editar_os_dados_sem_o_campo_da_meta_mantem_a_meta_do_mes(): void
    {
        $perfil = "/painel/vendedores/{$this->vendedora->id}";
        $meta = fn () => (float) Meta::query()->where('vendedorId', $this->vendedora->id)->where('mes', Datas::mes())->value('valor');
        $this->actingAs($this->gestora)->post("{$perfil}/metas", ['mes' => Datas::mes(), 'valor' => '8.000'])->assertSessionHasNoErrors();
        $this->put($perfil, ['nome' => 'Ana Paula Reis', 'email' => $this->vendedora->email])->assertSessionHasNoErrors();
        $this->assertSame(['Ana Paula Reis', 8000.0], [$this->vendedora->fresh()->name, $meta()]);
        $this->put($perfil, ['nome' => 'Ana Paula Reis', 'email' => $this->vendedora->email, 'meta' => ''])->assertSessionHasNoErrors();
        $this->assertSame(0.0, $meta());
    }

    public function test_cadastra_ja_como_gerente_ou_gestor(): void
    {
        $this->actingAs($this->gestora)->post('/painel/vendedores', ['nome' => 'Gil Souza', 'email' => 'gil@loja.com', 'senha' => 'senha-forte-1', 'papel' => 'gerente'])->assertSessionHasNoErrors();
        $this->assertSame('gerente', User::query()->where('email', 'gil@loja.com')->value('papel')->value);
        $this->actingAs($this->gestora)->post('/painel/vendedores', ['nome' => 'Rita Lima', 'email' => 'rita@loja.com', 'senha' => 'senha-forte-1', 'papel' => 'gestor', 'meta' => '5000'])->assertSessionHasNoErrors();
        $rita = User::query()->where('email', 'rita@loja.com')->first();
        $this->assertSame('gestor', $rita->papel->value);
        $this->assertFalse(Meta::query()->where('vendedorId', $rita->id)->exists());
        $this->actingAs($this->gestora)->post('/painel/vendedores', ['nome' => 'Zé', 'email' => 'ze@loja.com', 'senha' => 'senha-forte-1', 'papel' => 'cliente'])->assertSessionHasErrors(['papel' => 'Escolha a função.']);
        $this->actingAs($this->gestora)->put("/painel/vendedores/{$rita->id}", ['nome' => 'Rita Lima', 'email' => 'rita@loja.com', 'papel' => 'vendedor'])->assertSessionHasErrors('papel');
    }

    public function test_muda_a_funcao_entre_vendedor_e_gerente_mantendo_a_carteira(): void
    {
        $this->actingAs($this->gestora)->post("/painel/vendedores/{$this->vendedora->id}/funcao", ['papel' => 'gerente'])->assertSessionHasNoErrors()->assertSessionHas('sucesso', 'Ana Paula agora é Gerente.');
        $this->assertSame('gerente', $this->vendedora->fresh()->papel->value);
        $this->assertSame($this->vendedora->id, $this->cliente->fresh()->vendedorId);
        $aviso = Notificacao::query()->where('usuarioId', $this->vendedora->id)->where('tipo', 'funcao_alterada')->first();
        $this->assertSame(['Sua função agora é Gerente', '/painel/tutorial'], [$aviso->titulo, $aviso->link]);
        $this->assertSame('Vendedor → Gerente · por Gestora', AtividadeEquipe::query()->where('usuarioId', $this->vendedora->id)->where('tipo', 'funcao_alterada')->value('descricao'));
        $this->get("/painel/vendedores/{$this->vendedora->id}")->assertInertia(fn (AssertableInertia $x) => $x->where('funcoes.0.descricao', 'Vendedor → Gerente · por Gestora'));
        $this->actingAs($this->vendedora->fresh())->get('/painel/produtos')->assertOk();

        $this->actingAs($this->gestora)->post("/painel/vendedores/{$this->vendedora->id}/funcao", ['papel' => 'gerente'])->assertSessionHasErrors(['erro' => 'Ana Paula já é Gerente.']);
        $this->actingAs($this->gestora)->post("/painel/vendedores/{$this->vendedora->id}/funcao", ['papel' => 'vendedor'])->assertSessionHasNoErrors();
        $this->actingAs($this->vendedora->fresh())->get('/painel/produtos')->assertRedirect('/painel');
    }

    public function test_quem_vira_gestor_passa_a_carteira_e_quem_era_gestor_vira_vendedor(): void
    {
        $nova = User::factory()->vendedor()->create();
        $senha = ['senhaAtual' => 'senha-de-teste'];
        $this->actingAs($this->gestora)->post("/painel/vendedores/{$this->vendedora->id}/funcao", ['papel' => 'gestor', 'transferirPara' => $nova->id])->assertSessionHasErrors(['senhaAtual' => 'Digite a sua senha para confirmar.']);
        $this->actingAs($this->gestora)->post("/painel/vendedores/{$this->vendedora->id}/funcao", ['papel' => 'gestor', ...$senha])->assertSessionHasErrors('transferirPara');
        $this->assertSame('vendedor', $this->vendedora->fresh()->papel->value);
        $this->actingAs($this->gestora)->post("/painel/vendedores/{$this->vendedora->id}/funcao", ['papel' => 'gestor', 'transferirPara' => $nova->id, ...$senha])->assertSessionHasNoErrors();
        $this->assertSame(['gestor', $nova->id], [$this->vendedora->fresh()->papel->value, $this->cliente->fresh()->vendedorId]);

        // Com dois gestores, um pode rebaixar o outro (com a senha); ninguém muda a própria função.
        $this->actingAs($this->gestora)->post("/painel/vendedores/{$this->gestora->id}/funcao", ['papel' => 'vendedor', ...$senha])->assertSessionHasErrors(['erro' => 'Você não pode mudar a sua própria função. Peça a outro gestor.']);
        $this->actingAs($this->vendedora->fresh())->post("/painel/vendedores/{$this->gestora->id}/funcao", ['papel' => 'vendedor', 'senhaAtual' => 'errada'])->assertSessionHasErrors(['senhaAtual' => 'Senha incorreta.']);
        $this->actingAs($this->vendedora->fresh())->post("/painel/vendedores/{$this->gestora->id}/funcao", ['papel' => 'vendedor', ...$senha])->assertSessionHasNoErrors();
        $this->assertSame('vendedor', $this->gestora->fresh()->papel->value);
    }

    public function test_mexer_no_acesso_de_outro_gestor_pede_a_propria_senha(): void
    {
        $outro = User::factory()->gestor()->create(['email' => 'outro@loja.com', 'name' => 'Outro Gestor']);
        $dados = ['nome' => 'Outro Gestor', 'email' => 'outro@loja.com'];
        // Só o nome: não pede senha.
        $this->actingAs($this->gestora)->put("/painel/vendedores/{$outro->id}", [...$dados, 'nome' => 'Outro Gestor Silva'])->assertSessionHasNoErrors();
        $this->actingAs($this->gestora)->put("/painel/vendedores/{$outro->id}", [...$dados, 'senha' => 'nova-senha-123'])->assertSessionHasErrors('senhaAtual');
        $this->actingAs($this->gestora)->put("/painel/vendedores/{$outro->id}", [...$dados, 'email' => 'tomada@loja.com'])->assertSessionHasErrors('senhaAtual');
        $this->assertSame('outro@loja.com', $outro->fresh()->email);
        $this->actingAs($this->gestora)->put("/painel/vendedores/{$outro->id}", [...$dados, 'email' => 'novo@loja.com', 'senhaAtual' => 'senha-de-teste'])->assertSessionHasNoErrors();
        $this->assertSame('novo@loja.com', $outro->fresh()->email);

        $this->actingAs($this->gestora)->post("/painel/vendedores/{$outro->id}/desativar")->assertSessionHasErrors('senhaAtual');
        $this->assertTrue($outro->fresh()->ativo);
        $this->actingAs($this->gestora)->post("/painel/vendedores/{$outro->id}/desativar", ['senhaAtual' => 'senha-de-teste'])->assertSessionHasNoErrors();
        $this->assertFalse($outro->fresh()->ativo);

        // Vendedor: editar e-mail e senha continua sem pedir a senha do gestor.
        $this->actingAs($this->gestora)->put("/painel/vendedores/{$this->vendedora->id}", ['nome' => 'Ana Paula', 'email' => 'ana@loja.com', 'senha' => 'outra-senha-1'])->assertSessionHasNoErrors();
    }

    public function test_senha_errada_repetida_bloqueia_por_um_minuto(): void
    {
        $outro = User::factory()->gestor()->create();
        foreach (range(1, 5) as $i) {
            $this->actingAs($this->gestora)->post("/painel/vendedores/{$outro->id}/funcao", ['papel' => 'gerente', 'senhaAtual' => "errada{$i}"])->assertSessionHasErrors(['senhaAtual' => 'Senha incorreta.']);
        }
        $this->actingAs($this->gestora)->post("/painel/vendedores/{$outro->id}/funcao", ['papel' => 'gerente', 'senhaAtual' => 'senha-de-teste'])->assertSessionHasErrors(['senhaAtual' => 'Muitas tentativas. Espere um minuto e tente de novo.']);
        $this->assertSame('gestor', $outro->fresh()->papel->value);
    }

    public function test_o_unico_gestor_nao_se_rebaixa_nem_se_desativa_e_vendedor_nao_muda_funcao(): void
    {
        $this->actingAs($this->gestora)->post("/painel/vendedores/{$this->gestora->id}/funcao", ['papel' => 'gerente'])->assertSessionHasErrors('erro');
        $this->actingAs($this->gestora)->post("/painel/vendedores/{$this->gestora->id}/desativar")->assertSessionHasErrors('erro');
        $this->assertSame(['gestor', true], [$this->gestora->fresh()->papel->value, $this->gestora->fresh()->ativo]);
        $this->actingAs($this->vendedora)->post("/painel/vendedores/{$this->gestora->id}/funcao", ['papel' => 'vendedor'])->assertForbidden();
    }
}
