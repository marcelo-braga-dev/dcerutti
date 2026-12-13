<?php

namespace Tests\Feature;

use App\Models\Account;
use App\Models\Cliente;
use App\Models\User;
use App\Services\Config;
use App\Services\Contas;
use App\Services\LoginGoogle;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as Enviado;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Imagick;
use ImagickPixel;
use Inertia\Testing\AssertableInertia;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

/** Login pelo Google: ida, volta, ligação com a conta, cadastro e a página do gestor. */
class LoginGoogleTest extends TestCase
{
    use MundoDeTeste, RefreshDatabase;

    private const ID = '123-abc.apps.googleusercontent.com';

    private const SEGREDO = 'GOCSPX-segredo-de-teste';

    private ?string $idToken = null;

    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        $this->criarMundo();
        $this->configurar();
    }

    /** @param array<string, mixed> $muda */
    private function configurar(array $muda = []): void
    {
        app(Config::class)->salvar(['loginGoogle' => ['ligado' => true, 'clientId' => self::ID, 'segredo' => Crypt::encryptString(self::SEGREDO), 'cadastro' => true, 'equipe' => false, ...$muda]]);
    }

    private function ligar(User $u, string $sub = 'sub-1'): void
    {
        app(LoginGoogle::class)->ligar($u, $sub);
    }

    private function temGoogle(User $u): bool
    {
        return Account::query()->where('userId', $u->id)->where('providerId', 'google')->exists();
    }

    /**
     * Ida e volta completas; `$muda` altera o conteúdo do id_token e `$query`, a volta.
     *
     * @param  array<string, mixed>  $muda
     * @param  array<string, mixed>  $query
     */
    private function entrarPeloGoogle(string $email, string $sub = 'sub-1', array $muda = [], string $ida = '/entrar/google', array $query = []): TestResponse
    {
        parse_str((string) parse_url((string) $this->get($ida)->headers->get('Location'), PHP_URL_QUERY), $q);
        $dados = ['iss' => 'https://accounts.google.com', 'aud' => self::ID, 'exp' => time() + 3600, 'nonce' => $q['nonce'], 'sub' => $sub, 'email' => $email, 'email_verified' => true, 'name' => 'Maria do Google', ...$muda];
        // O primeiro fake vale para o teste todo: a resposta lê o token da ida mais recente.
        $primeira = $this->idToken === null;
        $this->idToken = 'x.'.rtrim(strtr(base64_encode((string) json_encode($dados)), '+/', '-_'), '=').'.y';
        if ($primeira) {
            Http::fake(['oauth2.googleapis.com/token' => fn () => Http::response(['id_token' => $this->idToken])]);
        }

        return $this->get('/entrar/google/retorno?'.http_build_query(['state' => $q['state'], 'code' => 'codigo', ...$query]));
    }

    public function test_conta_ligada_entra_e_volta_para_a_pagina_pedida(): void
    {
        $u = User::factory()->create(['email' => 'maria@exemplo.com']);
        $this->ligar($u);

        $this->entrarPeloGoogle('outro@exemplo.com', ida: '/entrar/google?volta=/sacola')->assertRedirect('/sacola');

        $this->assertAuthenticatedAs($u);
        $this->assertNotNull($u->fresh()->ultimoLoginEm);
        Http::assertSent(fn (Enviado $r) => $r['client_secret'] === self::SEGREDO && $r['code'] === 'codigo' && strlen($r['code_verifier']) >= 43);
    }

    public function test_volta_externa_e_ignorada(): void
    {
        $this->ligar(User::factory()->create());

        $this->entrarPeloGoogle('m@exemplo.com', ida: '/entrar/google?volta=//golpe.com')->assertRedirect('/');
    }

    public function test_email_que_ja_tem_conta_so_liga_depois_da_senha(): void
    {
        $u = User::factory()->create(['email' => 'maria@exemplo.com']);

        $this->entrarPeloGoogle('Maria@exemplo.com')->assertRedirect('/entrar');
        $this->assertGuest();
        $this->assertFalse($this->temGoogle($u));
        $this->get('/entrar')->assertInertia(fn (AssertableInertia $p) => $p->where('google.pendente', 'maria@exemplo.com'));

        $this->post('/entrar', ['email' => 'maria@exemplo.com', 'senha' => 'senha-de-teste'])->assertRedirect('/');
        $this->assertTrue($this->temGoogle($u));
    }

    public function test_google_pendente_nao_liga_na_conta_de_outra_pessoa_nem_depois_do_prazo(): void
    {
        $maria = User::factory()->create(['email' => 'maria@exemplo.com']);
        $outra = User::factory()->create(['email' => 'outra@exemplo.com']);

        $this->entrarPeloGoogle('maria@exemplo.com');
        $this->post('/entrar', ['email' => 'outra@exemplo.com', 'senha' => 'senha-de-teste']);
        $this->assertFalse($this->temGoogle($outra));
        $this->post('/sair');

        $this->entrarPeloGoogle('maria@exemplo.com');
        $this->get('/entrar')->assertInertia(fn (AssertableInertia $p) => $p->where('google.pendente', 'maria@exemplo.com'));
        $this->travel(16)->minutes();
        $this->post('/entrar', ['email' => 'maria@exemplo.com', 'senha' => 'senha-de-teste']);
        $this->assertFalse($this->temGoogle($maria));
    }

    public function test_cliente_nova_conclui_o_cadastro_sem_senha_e_depois_cria_uma(): void
    {
        $this->entrarPeloGoogle('nova@exemplo.com', ida: '/entrar/google?volta=/sacola&v='.$this->vendedora->id)
            ->assertRedirect('/cadastro?'.http_build_query(['google' => 1, 'v' => $this->vendedora->id, 'volta' => '/sacola']));
        $this->get('/cadastro?google=1')->assertInertia(fn (AssertableInertia $p) => $p->where('google.identidade', ['nome' => 'Maria do Google', 'email' => 'nova@exemplo.com', 'foto' => null]));

        // O e-mail do formulário não vale: só o confirmado pelo Google.
        $dados = ['google' => true, 'nome' => 'Maria Nova', 'telefone' => '(49) 99999-1234', 'email' => 'gestor@exemplo.com', 'vendedorId' => $this->vendedora->id, 'volta' => '/sacola'];
        $this->post('/cadastro', $dados)->assertSessionHasErrors('aceite');
        $this->post('/cadastro', [...$dados, 'aceite' => true])->assertRedirect('/sacola');

        $u = User::query()->where('email', 'nova@exemplo.com')->sole();
        $this->assertAuthenticatedAs($u);
        $this->assertTrue($u->emailVerified);
        $this->assertSame(['google'], $u->accounts()->pluck('providerId')->all());
        $this->assertSame($this->vendedora->id, Cliente::query()->where('userId', $u->id)->value('vendedorId'));

        // Sem senha não dá para desligar o Google nem entrar com senha vazia; criar a senha resolve.
        $this->delete('/conta/google')->assertSessionHasErrors('google');
        $this->post('/sair');
        $this->post('/entrar', ['email' => 'nova@exemplo.com', 'senha' => 'qualquer'])->assertSessionHasErrors('email');
        app(Contas::class)->trocarSenha($u->id, 'senha-nova-1');
        $this->post('/entrar', ['email' => 'nova@exemplo.com', 'senha' => 'senha-nova-1'])->assertRedirect('/');
        $this->delete('/conta/google')->assertSessionHasNoErrors();
        $this->assertFalse($this->temGoogle($u));
    }

    public function test_foto_do_google_e_copiada_no_cadastro_e_sai_com_a_conta(): void
    {
        $pasta = storage_path('framework/testing/arquivos');
        File::deleteDirectory($pasta);
        config(['services.arquivos.dir' => $pasta]);
        $img = new Imagick;
        $img->newImage(96, 96, new ImagickPixel('#6d402a'));
        $img->setImageFormat('png');
        Http::fake(['lh3.googleusercontent.com/*' => Http::response($img->getImageBlob())]);

        $this->entrarPeloGoogle('foto@exemplo.com', muda: ['picture' => 'https://lh3.googleusercontent.com/a/abc=s96-c']);
        $this->concluirCadastro();

        $u = User::query()->where('email', 'foto@exemplo.com')->sole();
        $this->assertStringStartsWith('/arquivos/perfis/', (string) $u->image);
        $this->assertCount(1, File::files("{$pasta}/perfis"));
        Http::assertSent(fn (Enviado $r) => $r->url() === 'https://lh3.googleusercontent.com/a/abc=s400-c');
        $ficha = Cliente::query()->where('userId', $u->id)->value('id');
        $this->actingAs($this->gestora)->get("/painel/clientes/{$ficha}")->assertInertia(fn (AssertableInertia $p) => $p->where('cliente.foto', $u->image));

        $this->actingAs($u)->delete('/minha-conta')->assertRedirect('/entrar');
        $this->assertCount(0, File::files("{$pasta}/perfis"));
    }

    /** @return array<string, array{0: string}> */
    public static function fotosQueNaoEntram(): array
    {
        return ['outro servidor' => ['http://169.254.169.254/latest'], 'domínio parecido' => ['https://googleusercontent.com.golpe.com/a'], 'foto fora do ar' => ['https://lh3.googleusercontent.com/a/abc']];
    }

    #[DataProvider('fotosQueNaoEntram')]
    public function test_foto_invalida_ou_fora_do_ar_nao_impede_o_cadastro(string $foto): void
    {
        Http::fake(['lh3.googleusercontent.com/*' => Http::failedConnection()]);

        $this->entrarPeloGoogle('foto@exemplo.com', muda: ['picture' => $foto]);
        $this->concluirCadastro();

        $this->assertNull(User::query()->where('email', 'foto@exemplo.com')->sole()->image);
        Http::assertNotSent(fn (Enviado $r) => str_contains($r->url(), '169.254') || str_contains($r->url(), 'golpe'));
    }

    private function concluirCadastro(): void
    {
        $this->post('/cadastro', ['google' => true, 'nome' => 'Maria Foto', 'telefone' => '(49) 99999-1234', 'aceite' => true])->assertSessionHasNoErrors()->assertRedirect('/');
    }

    public function test_cadastro_pelo_google_sem_identidade_na_sessao_e_recusado(): void
    {
        $this->post('/cadastro', ['google' => true, 'nome' => 'Maria Nova', 'telefone' => '(49) 99999-1234', 'email' => 'nova@exemplo.com', 'aceite' => true])->assertSessionHasErrors('erro');
        $this->assertDatabaseMissing('user', ['email' => 'nova@exemplo.com']);
    }

    public function test_cadastro_desligado_nao_cria_conta(): void
    {
        $this->configurar(['cadastro' => false]);

        $this->entrarPeloGoogle('nova@exemplo.com')->assertRedirect('/entrar')->assertSessionHas('erro');
        $this->post('/cadastro', ['google' => true])->assertSessionHasErrors('erro');
    }

    public function test_equipe_so_entra_com_a_liberacao_do_gestor(): void
    {
        $this->ligar($this->vendedora);

        $this->entrarPeloGoogle($this->vendedora->email)->assertRedirect('/entrar')->assertSessionHas('erro', 'A equipe entra com e-mail e senha.');
        $this->assertGuest();

        $this->configurar(['equipe' => true]);
        $this->entrarPeloGoogle($this->vendedora->email)->assertRedirect('/painel');
        $this->assertAuthenticatedAs($this->vendedora);
    }

    public function test_conta_desativada_nao_entra(): void
    {
        $this->ligar(User::factory()->inativo()->create());

        $this->entrarPeloGoogle('x@exemplo.com')->assertSessionHas('erro', 'Esta conta foi desativada. Fale com a loja.');
        $this->assertGuest();
    }

    /** @return array<string, array{0: array<string, mixed>, 1?: array<string, mixed>}> */
    public static function voltasInvalidas(): array
    {
        return [
            'state trocado' => [[], ['state' => 'outro']],
            'cancelou' => [[], ['error' => 'access_denied']],
            'nonce de outra ida' => [['nonce' => 'outro']],
            'token de outro aplicativo' => [['aud' => 'outro.apps.googleusercontent.com']],
            'emissor errado' => [['iss' => 'https://golpe.com']],
            'token vencido' => [['exp' => 1]],
            'e-mail não confirmado' => [['email_verified' => false]],
        ];
    }

    /**
     * @param  array<string, mixed>  $token
     * @param  array<string, mixed>  $query
     */
    #[DataProvider('voltasInvalidas')]
    public function test_volta_invalida_nao_entra(array $token, array $query = []): void
    {
        $this->ligar(User::factory()->create(['email' => 'maria@exemplo.com']));

        $this->entrarPeloGoogle('maria@exemplo.com', muda: $token, query: $query)->assertRedirect('/entrar')->assertSessionHas('erro');
        $this->assertGuest();
    }

    public function test_google_fora_do_ar_volta_para_entrar_com_aviso(): void
    {
        parse_str((string) parse_url((string) $this->get('/entrar/google')->headers->get('Location'), PHP_URL_QUERY), $q);
        Http::fake(['oauth2.googleapis.com/token' => Http::failedConnection()]);

        $this->get('/entrar/google/retorno?code=c&state='.$q['state'])->assertRedirect('/entrar')->assertSessionHas('erro', 'O Google não respondeu. Tente de novo em instantes.');
    }

    public function test_desligado_nao_vai_ao_google_e_outro_endereco_vai_para_o_oficial(): void
    {
        $this->get('http://www.exemplo.com/entrar/google?volta=/sacola')->assertRedirect(LoginGoogle::site().'/entrar/google?volta=/sacola');

        $this->configurar(['ligado' => false]);
        $this->get('/entrar/google')->assertRedirect('/entrar')->assertSessionHas('erro');
        $this->get('/entrar')->assertInertia(fn (AssertableInertia $p) => $p->where('google.ligado', false));
    }

    public function test_trocar_o_email_da_pessoa_desliga_o_google_antigo(): void
    {
        $this->ligar($this->vendedora);
        $dados = ['nome' => 'Ana Paula', 'email' => $this->vendedora->email];

        $this->actingAs($this->gestora)->put("/painel/vendedores/{$this->vendedora->id}", $dados)->assertSessionHasNoErrors();
        $this->assertTrue($this->temGoogle($this->vendedora));
        $this->actingAs($this->gestora)->put("/painel/vendedores/{$this->vendedora->id}", [...$dados, 'email' => 'nova.ana@exemplo.com'])->assertSessionHasNoErrors();
        $this->assertFalse($this->temGoogle($this->vendedora));
    }

    public function test_configuracao_e_so_do_gestor(): void
    {
        $gerente = User::factory()->gerente()->create();

        $this->get('/painel/configuracoes/google')->assertRedirect('/entrar?volta='.urlencode('/painel/configuracoes/google'));
        $this->actingAs($this->vendedora)->put('/painel/configuracoes/google', [])->assertForbidden();
        $this->actingAs($gerente)->put('/painel/configuracoes/google', [])->assertForbidden();
        $this->actingAs($gerente)->postJson('/painel/configuracoes/google/testar')->assertForbidden();
    }

    public function test_chave_secreta_fica_criptografada_e_nunca_vai_para_a_tela(): void
    {
        $base = ['ligado' => true, 'cadastro' => true, 'equipe' => false, 'clientId' => self::ID, 'segredo' => 'GOCSPX-outra-chave-9876'];
        $this->actingAs($this->gestora)->put('/painel/configuracoes/google', $base)->assertSessionHasNoErrors();
        $this->assertStringNotContainsString('GOCSPX', (string) DB::table('configuracao')->where('chave', 'loginGoogle')->value('valor'));

        $this->get('/painel/configuracoes/google')->assertInertia(fn (AssertableInertia $p) => $p->component('Painel/Configuracoes/LoginGoogle')
            ->where('segredoFinal', '••••9876')->missing('cfg.segredo')->where('pronto', true));
        $this->get('/painel/configuracoes')->assertInertia(fn (AssertableInertia $p) => $p->missing('cfg.loginGoogle'));

        // Em branco mantém; outro ID pede a chave dele; sem credenciais não liga.
        $this->put('/painel/configuracoes/google', [...$base, 'segredo' => ''])->assertSessionHasNoErrors();
        $this->assertSame('GOCSPX-outra-chave-9876', app(LoginGoogle::class)->segredo());
        $this->put('/painel/configuracoes/google', [...$base, 'clientId' => '999-x.apps.googleusercontent.com', 'segredo' => ''])->assertSessionHasErrors('segredo');
        $this->put('/painel/configuracoes/google', [...$base, 'clientId' => '', 'segredo' => ''])->assertSessionHasErrors('ligado');
        $this->put('/painel/configuracoes/google', [...$base, 'clientId' => 'qualquer'])->assertSessionHasErrors('clientId');
    }

    public function test_testar_credenciais_diz_se_o_google_aceitou(): void
    {
        Http::fake(['oauth2.googleapis.com/token' => Http::sequence()->push(['error' => 'invalid_grant'], 400)->push(['error' => 'invalid_client'], 401)]);

        $this->actingAs($this->gestora)->postJson('/painel/configuracoes/google/testar')->assertJson(['ok' => true]);
        $this->postJson('/painel/configuracoes/google/testar')->assertJson(['ok' => false]);
    }
}
