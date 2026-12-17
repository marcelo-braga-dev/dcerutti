<?php

namespace Tests\Feature;

use App\Exceptions\ErroMotorWhatsApp;
use App\Models\Atendimento;
use App\Models\Cliente;
use App\Models\Notificacao;
use App\Models\NumeroWhatsApp;
use App\Models\Pedido;
use App\Models\User;
use App\Models\VinculoNumero;
use App\Models\WhatsAppConexao;
use App\Models\WhatsAppConversa;
use App\Models\WhatsAppEvento;
use App\Models\WhatsAppMensagem;
use App\Models\WhatsAppOcorrencia;
use App\Services\Config;
use App\Services\Manutencao;
use App\Services\WhatsApp\Avisos;
use App\Services\WhatsApp\Conexoes;
use App\Services\WhatsApp\Conversas;
use App\Services\WhatsApp\Limpeza;
use App\Services\WhatsApp\Motor;
use App\Services\WhatsApp\MotorFalso;
use App\Services\WhatsApp\MotorGowa;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Process;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

/** Conversas do WhatsApp no painel (docs/33), com o motor simulado. */
class WhatsAppConversasTest extends TestCase
{
    use MundoDeTeste, RefreshDatabase;

    private const JULIANA = '554998765432@s.whatsapp.net';

    private const NOVA = '5549988887777@s.whatsapp.net';

    private WhatsAppConexao $conexao;

    private MotorFalso $motor;

    private User $outra;

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarMundo();
        $this->withoutDefer();
        Storage::fake('local');
        $this->outra = User::factory()->vendedor()->create(['name' => 'Bruna Reis']);
        $n = NumeroWhatsApp::query()->create(['apelido' => 'Loja', 'telefone' => '49999110001', 'criadoPorId' => $this->gestora->id]);
        $this->conexao = WhatsAppConexao::query()->create(['numeroId' => $n->id, 'dispositivo' => 'loja-1', 'situacao' => 'conectado', 'conectadaEm' => now()->subDay()]);
        $this->motor = app(MotorFalso::class);
        $this->ligar($this->vendedora);
        $this->ligar($this->outra);
        $this->ligar($this->gestora);
    }

    private function ligar(User $u, bool $supervisor = false, ?WhatsAppConexao $c = null): VinculoNumero
    {
        return VinculoNumero::query()->create(['numeroId' => ($c ?? $this->conexao)->numeroId, 'usuarioId' => $u->id, 'supervisor' => $supervisor, 'vinculadoPorId' => $this->gestora->id]);
    }

    private function supervisora(User $u): User
    {
        VinculoNumero::query()->where('usuarioId', $u->id)->update(['supervisor' => true]);

        return $u;
    }

    private function outroNumero(string $apelido = 'Atacado', string $telefone = '49999110002'): WhatsAppConexao
    {
        $n = NumeroWhatsApp::query()->create(['apelido' => $apelido, 'telefone' => $telefone, 'criadoPorId' => $this->gestora->id]);

        return WhatsAppConexao::query()->create(['numeroId' => $n->id, 'dispositivo' => "loja-{$n->id}", 'situacao' => 'conectado', 'conectadaEm' => now()->subDay()]);
    }

    private function conversaEm(WhatsAppConexao $c, ?User $responsavel = null, string $telefone = '49988887777'): WhatsAppConversa
    {
        return WhatsAppConversa::query()->create(['conexaoId' => $c->id, 'contatoJid' => "55{$telefone}@s.whatsapp.net", 'telefone' => $telefone, 'nome' => 'Contato', 'responsavelId' => $responsavel?->id, 'resumo' => 'Oi', 'ultimaMensagemEm' => now(), 'ultimaRecebidaEm' => now(), 'esperandoDesde' => now(), 'naoLidas' => 1]);
    }

    /** @param array<string, mixed> $payload */
    private function aviso(string $evento, array $payload, ?string $requestId = null, string $segredo = 'segredo-de-teste'): TestResponse
    {
        $corpo = (string) json_encode(['event' => $evento, 'device_id' => 'loja-1', 'payload' => $payload]);
        $t = (string) time();

        return $this->call('POST', '/api/whatsapp/aviso', [], [], [], [
            'CONTENT_TYPE' => 'application/json', 'HTTP_X_WEBHOOK_TIMESTAMP' => $t, 'HTTP_X_WEBHOOK_REQUEST_ID' => $requestId ?? (string) Str::uuid(),
            'HTTP_X_WEBHOOK_SIGNATURE_256' => 'sha256='.hash_hmac('sha256', "{$t}.{$corpo}", $segredo),
        ], $corpo);
    }

    /** @param array<string, mixed> $extra */
    private function chega(string $jid, string $texto = 'Oi, tem no M?', array $extra = []): WhatsAppConversa
    {
        $this->aviso('message', ['id' => Str::upper(Str::random(20)), 'chat_id' => $jid, 'from' => $jid, 'from_name' => 'Ju', 'timestamp' => now()->toIso8601ZuluString(), 'is_from_me' => false, 'body' => $texto, ...$extra])->assertOk();

        return WhatsAppConversa::query()->where('contatoJid', $extra['chat_id'] ?? $jid)->firstOrFail();
    }

    private function enviar(User $u, WhatsAppConversa $c, string $texto = 'Tem sim!', ?string $chave = null): TestResponse
    {
        return $this->actingAs($u)->postJson("/painel/conversas/{$c->id}/enviar", ['texto' => $texto, 'chave' => $chave ?? (string) Str::uuid()]);
    }

    public function test_aviso_exige_a_assinatura_e_nao_repete(): void
    {
        $p = ['id' => 'A1', 'chat_id' => self::NOVA, 'is_from_me' => false, 'body' => 'Oi', 'timestamp' => now()->toIso8601ZuluString()];
        $this->aviso('message', $p, 'r1', 'outro-segredo')->assertUnauthorized();
        $this->assertSame(0, WhatsAppEvento::query()->count());

        $this->aviso('message', $p, 'r1')->assertOk();
        $this->aviso('message', $p, 'r1')->assertOk();
        $this->aviso('message', $p, 'r2')->assertOk();
        $this->assertSame(2, WhatsAppEvento::query()->whereNotNull('processadoEm')->count());
        $this->assertSame(1, WhatsAppMensagem::query()->count());
    }

    public function test_cliente_com_ficha_vai_para_a_vendedora_dela_mesmo_sem_o_nono_digito(): void
    {
        $c = $this->chega(self::JULIANA);

        $this->assertSame($this->cliente->id, $c->clienteId);
        $this->assertSame($this->vendedora->id, $c->responsavelId);
        $this->assertSame('49998765432', $c->telefone);
        $this->assertSame(1, $c->naoLidas);
        $this->assertNotNull($c->esperandoDesde);
    }

    public function test_grupo_e_status_sao_ignorados(): void
    {
        foreach (['120363@g.us', 'status@broadcast', '123@newsletter'] as $jid) {
            $this->aviso('message', ['id' => 'X'.$jid, 'chat_id' => $jid, 'body' => 'x'])->assertOk();
        }
        $this->assertSame(0, WhatsAppConversa::query()->count());
    }

    public function test_codigo_interno_e_telefone_da_mesma_pessoa_viram_uma_conversa(): void
    {
        $this->chega('99887766554433@lid', 'primeira');
        $this->assertNull(WhatsAppConversa::query()->value('telefone'));
        $this->chega(self::NOVA, 'segunda', ['chat_lid' => '99887766554433@lid']);

        $c = WhatsAppConversa::query()->sole();
        $this->assertSame('49988887777', $c->telefone);
        $this->assertSame(2, $c->mensagens()->count());
    }

    public function test_toda_a_equipe_acessa_e_cliente_nao(): void
    {
        $gerente = User::factory()->create(['papel' => 'gerente']);
        foreach ([$this->vendedora, $gerente, $this->gestora] as $u) {
            $this->actingAs($u)->get('/painel/conversas')->assertOk()->assertInertia(fn (AssertableInertia $p) => $p->component('Painel/Conversas/Index'));
        }
        $c = $this->chega(self::NOVA);
        $cliente = User::factory()->create(['papel' => 'cliente']);
        $this->actingAs($cliente)->get('/painel/conversas')->assertRedirect();
        $this->actingAs($cliente)->getJson('/api/whatsapp/novidades')->assertUnauthorized();
        $this->enviar($cliente, $c)->assertRedirect();
        $this->assertSame([], $this->motor->enviadas);
    }

    /** @return list<int> */
    private function veem(User $u, string $busca = ''): array
    {
        return collect($this->actingAs($u)->getJson("/api/whatsapp/novidades{$busca}")->assertOk()->json('conversas'))->pluck('id')->sort()->values()->all();
    }

    public function test_supervisor_ve_todas_e_os_outros_so_as_suas(): void
    {
        $dela = $this->chega(self::JULIANA);
        $nova = $this->chega(self::NOVA);

        $this->assertSame([$dela->id], $this->veem($this->vendedora));
        $this->assertSame([], $this->veem($this->outra));
        $this->assertSame([$dela->id, $nova->id], $this->veem($this->gestora));
        foreach ([$dela, $nova] as $c) {
            $this->enviar($this->outra, $c)->assertStatus(422);
            $this->actingAs($this->outra)->getJson("/painel/conversas/{$c->id}/antigas")->assertStatus(422);
            $this->actingAs($this->outra)->postJson("/painel/conversas/{$c->id}/assumir")->assertStatus(422);
        }
        $this->assertSame([], $this->motor->enviadas);

        $this->supervisora($this->outra);
        $this->assertSame([$dela->id, $nova->id], $this->veem($this->outra));
    }

    public function test_supervisor_assume_a_nova_e_responde_a_da_colega_sem_tomar(): void
    {
        $this->supervisora($this->outra);
        $nova = $this->chega(self::NOVA);
        $dela = $this->chega(self::JULIANA);
        $this->enviar($this->gestora, $nova)->assertOk();
        $this->assertNull($nova->fresh()->responsavelId);
        $this->enviar($this->outra, $nova)->assertOk();
        $this->assertSame($this->outra->id, $nova->fresh()->responsavelId);

        $this->enviar($this->outra, $dela, 'A Ana já volta!')->assertOk();
        $this->assertSame($this->vendedora->id, $dela->fresh()->responsavelId);
        // Ver a conversa não abre a carteira da colega, nem deixa abrir atendimento no nome dela.
        $this->actingAs($this->outra)->getJson("/painel/conversas/janela?c={$dela->id}")->assertJsonPath('tela.aberta.id', $dela->id)->assertJsonPath('tela.aberta.ficha', null);
        app(Config::class)->salvar(['atendimento' => [...Config::PADRAO['atendimento'], 'ligado' => true]]);
        $this->actingAs($this->outra)->postJson("/painel/conversas/{$dela->id}/atendimento", ['nome' => 'Ju'])->assertStatus(422);
    }

    public function test_so_a_supervisao_passa_a_conversa_e_so_para_quem_atende_pelo_numero(): void
    {
        $c = $this->chega(self::JULIANA);
        $passar = fn (User $u, User $para) => $this->actingAs($u)->postJson("/painel/conversas/{$c->id}/passar", ['para' => $para->id]);
        $passar($this->vendedora, $this->outra)->assertStatus(422);
        $this->getJson("/painel/conversas/janela?c={$c->id}")->assertJsonPath('tela.aberta.equipe', null);

        $deFora = User::factory()->vendedor()->create();
        $passar($this->gestora, $deFora)->assertStatus(422)->assertJsonPath('errors.erro.0', 'Escolha alguém que atende por este número.');
        $this->assertSame([$this->vendedora->id, $this->outra->id], collect($this->getJson("/painel/conversas/janela?c={$c->id}")->json('tela.aberta.equipe'))->pluck('id')->all());
        $passar($this->gestora, $this->outra)->assertOk();
        $this->assertSame($this->outra->id, $c->fresh()->responsavelId);
        $this->assertSame([], $this->veem($this->vendedora));
    }

    public function test_cada_pessoa_escolhe_so_entre_os_numeros_a_que_esta_ligada(): void
    {
        $atacado = $this->outroNumero();
        $c = $this->conversaEm($atacado, $this->outra);
        $aqui = $this->conversaEm($this->conexao, $this->outra, '49988886666');
        $this->ligar($this->outra, false, $atacado);
        $numeros = fn (User $u) => collect($this->actingAs($u)->getJson('/painel/conversas/janela')->json('tela.conexoes'))->pluck('numeroId')->sort()->values()->all();

        $this->assertSame([$this->conexao->numeroId], $numeros($this->vendedora));
        $this->assertSame([$this->conexao->numeroId, $atacado->numeroId], $numeros($this->outra));
        // Nem a gestora: um número só aparece para quem está ligado a ele.
        $this->assertSame([$this->conexao->numeroId], $numeros($this->gestora));
        $this->assertSame([$aqui->id], $this->veem($this->gestora, "?n={$atacado->numeroId}"));

        $this->assertSame([$c->id], $this->veem($this->outra, "?n={$atacado->numeroId}"));
        $this->assertSame([$aqui->id], $this->veem($this->outra, "?n={$this->conexao->numeroId}"));
        // O endereço de uma conversa leva ao número dela, e o ícone soma os números da pessoa.
        $this->getJson("/painel/conversas/janela?c={$c->id}&n={$this->conexao->numeroId}")->assertJsonPath('filtros.n', $atacado->numeroId)->assertJsonPath('tela.conexoes.0.esperando', 1)->assertJsonPath('tela.contagens.esperando', 1);
        $this->getJson('/api/whatsapp/contador')->assertExactJson(['ok' => true, 'esperando' => 2]);
    }

    public function test_supervisor_de_um_numero_nao_supervisiona_o_outro(): void
    {
        $atacado = $this->outroNumero();
        $this->ligar($this->outra, true, $atacado);
        $daqui = $this->conversaEm($this->conexao, $this->vendedora);
        $dela = $this->conversaEm($atacado, null);

        $this->assertSame([], $this->veem($this->outra, "?n={$this->conexao->numeroId}"));
        $this->assertSame([$dela->id], $this->veem($this->outra, "?n={$atacado->numeroId}"));
        $this->enviar($this->outra, $daqui)->assertStatus(422);
    }

    public function test_sair_do_numero_tira_o_acesso_na_hora_e_devolve_as_conversas_a_supervisao(): void
    {
        $c = $this->chega(self::JULIANA);
        $versao = $this->actingAs($this->vendedora)->getJson('/api/whatsapp/novidades')->json('versao');
        $this->actingAs($this->gestora)->getJson("/painel/numeros/{$this->conexao->numeroId}/impacto?usuarioId={$this->vendedora->id}")->assertJsonPath('conversas', 1);
        $this->post("/painel/numeros/{$this->conexao->numeroId}/tirar", ['usuarioId' => $this->vendedora->id])->assertSessionHasNoErrors();

        $this->assertNull($c->fresh()->responsavelId);
        $this->enviar($this->vendedora, $c)->assertStatus(422);
        $this->actingAs($this->vendedora)->getJson("/api/whatsapp/novidades?versao={$versao}")->assertJsonPath('conexoes', [])->assertJsonPath('numero', null);
        $this->get('/painel/clientes')->assertInertia(fn (AssertableInertia $p) => $p->where('esperandoWhatsApp', null)->where('enviaWhatsApp', false)->etc());
        $this->assertSame([$c->id], $this->veem($this->gestora, '?quem=novas'));

        // De volta ao número, as clientes da carteira voltam para ela.
        $this->actingAs($this->gestora)->post("/painel/numeros/{$this->conexao->numeroId}/ligar", ['usuarioId' => $this->vendedora->id])->assertSessionHasNoErrors();
        $this->assertSame($this->vendedora->id, $c->fresh()->responsavelId);
    }

    public function test_cliente_de_quem_nao_atende_pelo_numero_vai_para_a_supervisao(): void
    {
        VinculoNumero::query()->where('usuarioId', $this->vendedora->id)->delete();
        $this->assertNull($this->chega(self::JULIANA)->responsavelId);
    }

    public function test_contato_novo_vai_direto_para_a_unica_pessoa_do_numero(): void
    {
        VinculoNumero::query()->where('usuarioId', $this->outra->id)->delete();
        $this->assertSame($this->vendedora->id, $this->chega(self::NOVA)->responsavelId);
    }

    public function test_so_a_gestora_define_o_supervisor_do_numero(): void
    {
        $v = VinculoNumero::query()->where('usuarioId', $this->outra->id)->sole();
        $url = "/painel/numeros/vinculos/{$v->id}/supervisor";
        $this->actingAs($this->vendedora)->post($url, ['supervisor' => true])->assertForbidden();
        $this->actingAs($this->gestora)->post($url, ['supervisor' => true])->assertSessionHasNoErrors();
        $this->assertTrue($v->fresh()->supervisor);
        $this->assertSame(1, Notificacao::query()->where('usuarioId', $this->outra->id)->count());
        $this->post($url, ['supervisor' => false])->assertSessionHasNoErrors();
        $this->assertFalse($v->fresh()->supervisor);

        $daGestora = VinculoNumero::query()->where('usuarioId', $this->gestora->id)->sole();
        $this->post("/painel/numeros/vinculos/{$daGestora->id}/supervisor", ['supervisor' => false])->assertSessionHasErrors('erro');
        $v->update(['fimEm' => now()]);
        $this->post($url, ['supervisor' => true])->assertSessionHasErrors('erro');
    }

    public function test_quadro_de_numeros_mostra_a_conexao_e_quem_espera(): void
    {
        $this->chega(self::JULIANA);
        $this->chega(self::NOVA);
        NumeroWhatsApp::query()->create(['apelido' => 'Reserva', 'telefone' => '49999110003', 'criadoPorId' => $this->gestora->id]);

        $this->actingAs($this->gestora)->get('/painel/numeros')->assertInertia(fn (AssertableInertia $p) => $p->component('Painel/Numeros/Index')
            ->where('numeros.0.whatsapp.situacao', 'conectado')->where('numeros.0.whatsapp.conversas', 2)->where('numeros.0.whatsapp.esperando', 2)->where('numeros.0.whatsapp.semResponsavel', 1)
            ->where('numeros.0.vinculos', fn ($v) => collect($v)->firstWhere('usuarioId', $this->vendedora->id)['conversas'] === 1 && collect($v)->firstWhere('usuarioId', $this->gestora->id)['supervisor'])
            ->where('numeros.1.whatsapp', null));
    }

    public function test_dois_cliques_enviam_uma_vez_e_a_conversa_sai_da_espera(): void
    {
        $c = $this->chega(self::JULIANA);
        $chave = (string) Str::uuid();
        $this->enviar($this->vendedora, $c, 'Tem sim!', $chave)->assertOk()->assertJsonPath('mensagem.autor', 'Ana Paula');
        $this->enviar($this->vendedora, $c, 'Tem sim!', $chave)->assertOk();

        $this->assertCount(1, $this->motor->enviadas);
        $this->assertSame(self::JULIANA, $this->motor->enviadas[0]['jid']);
        $m = WhatsAppMensagem::query()->where('direcao', 'saida')->sole();
        $this->assertSame('enviada', $m->situacao);
        $this->assertNull($c->fresh()->esperandoDesde);
        $this->assertSame(0, $c->fresh()->naoLidas);
    }

    public function test_entregue_e_lida_so_avancam(): void
    {
        $c = $this->chega(self::JULIANA);
        $this->enviar($this->vendedora, $c);
        $m = WhatsAppMensagem::query()->where('direcao', 'saida')->sole();
        $this->aviso('message.ack', ['ids' => [$m->externoId], 'receipt_type' => 'read']);
        $this->aviso('message.ack', ['ids' => [$m->externoId], 'receipt_type' => 'delivered']);

        $this->assertSame('lida', $m->fresh()->situacao);
        $this->assertNotNull($m->fresh()->entregueEm);
    }

    public function test_recusa_mostra_o_motivo_e_devolve_a_cliente_para_a_espera(): void
    {
        $c = $this->chega(self::JULIANA);
        $this->motor->falhas = [new ErroMotorWhatsApp('O número está desconectado.', false, 'DEVICE_NOT_READY')];
        $this->enviar($this->vendedora, $c)->assertOk();

        $m = WhatsAppMensagem::query()->where('direcao', 'saida')->sole();
        $this->assertSame(['falhou', 'O número está desconectado.'], [$m->situacao, $m->motivoFalha]);
        $this->assertNotNull($c->fresh()->esperandoDesde);
        $this->assertSame('desconectado', $this->conexao->fresh()->situacao);

        $this->conexao->fresh()->update(['situacao' => 'conectado']);
        $this->actingAs($this->vendedora)->postJson("/painel/conversas/{$c->id}/tentar/{$m->id}")->assertOk();
        $this->assertSame('enviada', $m->fresh()->situacao);
    }

    public function test_envio_sem_confirmacao_fica_em_duvida_e_se_resolve_quando_aparece(): void
    {
        $c = $this->chega(self::JULIANA);
        $this->motor->falhas = [new ErroMotorWhatsApp('sem resposta', true)];
        $this->enviar($this->vendedora, $c, 'Separei para você');
        $m = WhatsAppMensagem::query()->where('direcao', 'saida')->sole();
        $this->assertSame('nao_confirmada', $m->situacao);

        $this->aviso('message', ['id' => 'ECO1', 'chat_id' => self::JULIANA, 'is_from_me' => true, 'body' => 'Separei para você', 'timestamp' => now()->toIso8601ZuluString()]);
        $this->assertSame(['enviada', 'ECO1'], [$m->fresh()->situacao, $m->fresh()->externoId]);
        $this->assertSame(1, WhatsAppMensagem::query()->where('direcao', 'saida')->count());
    }

    public function test_resposta_pelo_celular_aparece_e_tira_da_espera(): void
    {
        $c = $this->chega(self::JULIANA);
        $this->travel(1)->minutes();
        $this->aviso('message', ['id' => 'CEL1', 'chat_id' => self::JULIANA, 'is_from_me' => true, 'body' => 'Respondi do celular', 'timestamp' => now()->toIso8601ZuluString()]);

        $this->assertNull($c->fresh()->esperandoDesde);
        $this->assertSame('Respondi do celular', $c->fresh()->resumo);
        $this->assertSame([], $this->motor->enviadas);
    }

    public function test_retomar_conversa_antiga_tem_intervalo_e_limite_por_dia(): void
    {
        app(Config::class)->salvar(['whatsapp' => ['diasResposta' => 7, 'retomadasPorDia' => 2, 'mesesMensagens' => 12, 'mesesArquivos' => 6]]);
        $c = $this->chega(self::JULIANA);
        $c->update(['ultimaRecebidaEm' => now()->subDays(30)]);
        $this->travelTo(CarbonImmutable::parse('2026-12-14 15:00:00'));
        $nova = $this->comecar($this->vendedora, '49911112222');
        $terceira = $this->comecar($this->vendedora, '49911113333');

        $this->enviar($this->vendedora, $c)->assertOk();
        $this->enviar($this->vendedora, $c, 'E a foto')->assertOk();
        $this->enviar($this->vendedora, $nova)->assertStatus(422)->assertJsonPath('errors.erro.0', 'Espere um minuto entre chamar uma pessoa e outra, para proteger o número.');
        $this->travel(2)->minutes();
        $this->enviar($this->vendedora, $nova)->assertOk();
        $this->travel(2)->minutes();
        $this->enviar($this->vendedora, $terceira)->assertStatus(422)->assertJsonPath('errors.erro.0', 'Este número já chamou 2 pessoas hoje. Continue amanhã, para não correr risco de bloqueio.');
        $this->assertCount(3, $this->motor->enviadas);
    }

    public function test_insistir_sem_resposta_tem_fim_e_a_resposta_libera(): void
    {
        $c = $this->comecar($this->vendedora, '49911112222');
        foreach (range(1, 5) as $n) {
            $this->enviar($this->vendedora, $c, "Mensagem {$n}")->assertOk();
        }
        $this->enviar($this->vendedora, $c)->assertStatus(422);
        $this->chega('5549911112222@s.whatsapp.net', 'Oi!');
        $this->enviar($this->vendedora, $c->fresh())->assertOk();
    }

    /** O mesmo caminho dos botões de WhatsApp das outras telas. */
    private function comecar(User $u, string $telefone): WhatsAppConversa
    {
        return WhatsAppConversa::query()->findOrFail($this->actingAs($u)->postJson('/painel/conversas/do-telefone', ['telefone' => $telefone])->assertOk()->json('id'));
    }

    public function test_numero_restrito_responde_quem_escreveu_mas_nao_retoma(): void
    {
        $c = $this->chega(self::JULIANA);
        $this->aviso('device.reachout_timelock', ['is_active' => true, 'ends_at' => now()->addHours(5)->toIso8601ZuluString()]);
        $this->assertSame('restrito', $this->conexao->fresh()->situacao);
        $this->assertSame(1, Notificacao::query()->where('usuarioId', $this->gestora->id)->count());

        $this->enviar($this->vendedora, $c)->assertOk();
        $c->update(['ultimaRecebidaEm' => now()->subDays(30)]);
        $this->enviar($this->vendedora, $c)->assertStatus(422);
    }

    public function test_numero_so_para_leitura_nao_envia(): void
    {
        $c = $this->chega(self::JULIANA);
        $this->conexao->update(['modo' => 'leitura']);
        $this->enviar($this->vendedora, $c)->assertStatus(422);
        $this->assertSame([], $this->motor->enviadas);
    }

    public function test_arquivo_de_envio_recusado_nao_fica_na_pasta(): void
    {
        $c = $this->chega(self::JULIANA);
        $this->conexao->update(['modo' => 'leitura']);

        $this->actingAs($this->vendedora)->post("/painel/conversas/{$c->id}/enviar", ['chave' => (string) Str::uuid(), 'arquivo' => UploadedFile::fake()->image('peca.png', 40, 40)], ['Accept' => 'application/json'])->assertStatus(422);

        $this->assertSame([], Storage::disk('local')->allFiles('whatsapp'));
        $this->assertSame(0, WhatsAppMensagem::query()->where('direcao', 'saida')->count());
    }

    public function test_tentar_de_novo_so_vale_uma_vez(): void
    {
        $c = $this->chega(self::JULIANA);
        $this->motor->falhas = [new ErroMotorWhatsApp('O WhatsApp recusou (X).', false, 'X')];
        $this->enviar($this->vendedora, $c)->assertOk();
        $m = WhatsAppMensagem::query()->where('direcao', 'saida')->sole();

        $this->actingAs($this->vendedora)->postJson("/painel/conversas/{$c->id}/tentar/{$m->id}")->assertOk();
        $this->actingAs($this->vendedora)->postJson("/painel/conversas/{$c->id}/tentar/{$m->id}")->assertStatus(422);
        $this->assertCount(1, $this->motor->enviadas);
    }

    public function test_queda_que_o_motor_refaz_sozinho_nao_vai_para_o_historico(): void
    {
        $this->aviso('device.disconnected', ['auto_reconnect' => true, 'reason' => 'connection_lost'])->assertOk();
        $this->assertSame('reconectando', $this->conexao->fresh()->situacao);
        $this->aviso('device.connected', [])->assertOk();
        $this->assertSame('conectado', $this->conexao->fresh()->situacao);
        $this->assertSame(0, WhatsAppOcorrencia::query()->count());

        // Demorou: a conferência de cada minuto contou a falha, e a volta fica anotada.
        $this->aviso('device.disconnected', ['auto_reconnect' => true])->assertOk();
        $this->conexao->fresh()->update(['falhas' => 2]);
        $this->aviso('device.connected', [])->assertOk();
        $this->assertSame(['device.connected'], WhatsAppOcorrencia::query()->pluck('tipo')->all());

        // Queda de verdade: anotada e avisada.
        $this->aviso('device.disconnected', ['auto_reconnect' => false, 'reason' => 'connection_lost'])->assertOk();
        $this->assertSame(2, WhatsAppOcorrencia::query()->count());
        $this->assertSame(1, Notificacao::query()->where('usuarioId', $this->gestora->id)->count());
    }

    public function test_nota_interna_nunca_sai(): void
    {
        $c = $this->chega(self::JULIANA);
        $this->actingAs($this->vendedora)->postJson("/painel/conversas/{$c->id}/nota", ['chave' => (string) Str::uuid(), 'texto' => 'Prefere retirar'])->assertOk();

        $this->assertSame([], $this->motor->enviadas);
        $this->assertNotNull($c->fresh()->esperandoDesde);
    }

    public function test_arquivo_recebido_e_privado_e_tipo_perigoso_e_recusado(): void
    {
        $c = $this->chega(self::JULIANA, '', ['document' => ['url' => 'x', 'filename' => 'comprovante.pdf']]);
        $midia = WhatsAppMensagem::query()->where('conversaId', $c->id)->sole()->midia;
        $this->assertSame('pronta', $midia->situacao);
        $this->actingAs($this->vendedora)->get("/painel/conversas/arquivos/{$midia->id}")->assertOk()->assertDownload('comprovante.pdf')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->actingAs($this->outra)->get("/painel/conversas/arquivos/{$midia->id}")->assertNotFound();

        $this->motor->arquivo = '<html><script>alert(1)</script></html>';
        $this->chega(self::JULIANA, '', ['document' => ['filename' => 'nota.pdf']]);
        $this->assertSame('recusada', WhatsAppMensagem::query()->latest('id')->first()->midia->situacao);
    }

    public function test_envia_foto_com_legenda(): void
    {
        $c = $this->chega(self::JULIANA);
        $this->actingAs($this->vendedora)->post("/painel/conversas/{$c->id}/enviar", ['chave' => (string) Str::uuid(), 'texto' => 'Olha ela', 'arquivo' => UploadedFile::fake()->image('peca.png', 40, 40)], ['Accept' => 'application/json'])->assertOk()->assertJsonPath('mensagem.tipo', 'imagem');

        $this->assertSame(['imagem', 'Olha ela'], [$this->motor->enviadas[0]['tipo'], $this->motor->enviadas[0]['texto']]);
    }

    public function test_envia_peca_do_catalogo_com_o_preco_de_agora(): void
    {
        $p = $this->produtoDeTeste(preco: 129.9);
        $c = $this->chega(self::JULIANA);
        $this->actingAs($this->vendedora)->postJson("/painel/conversas/{$c->id}/peca", ['chave' => (string) Str::uuid(), 'referencia' => $p['ref']])->assertOk();

        $this->assertStringContainsString('129,90', (string) $this->motor->enviadas[0]['texto']);
        $this->assertDatabaseHas('atividade_equipe', ['usuarioId' => $this->vendedora->id, 'tipo' => 'peca_enviada']);
    }

    public function test_mensagem_apagada_some_do_painel(): void
    {
        $c = $this->chega(self::JULIANA, 'me arrependi');
        $m = $c->mensagens()->sole();
        $this->aviso('message.revoked', ['revoked_message_id' => $m->externoId]);

        $this->assertNull($m->fresh()->texto);
        $this->assertSame('Mensagem apagada', $c->fresh()->resumo);
    }

    public function test_cliente_que_escreve_volta_o_atendimento_para_agora(): void
    {
        app(Config::class)->salvar(['atendimento' => [...Config::PADRAO['atendimento'], 'ligado' => true]]);
        $c = $this->chega(self::NOVA);
        $this->actingAs($this->supervisora($this->outra))->postJson("/painel/conversas/{$c->id}/atendimento", ['nome' => 'Marina'])->assertOk()->assertJsonPath('para', null);
        $a = Atendimento::query()->sole();
        $this->assertSame($a->clienteId, $c->fresh()->clienteId);
        $this->assertSame($this->outra->id, $c->fresh()->responsavelId);

        $this->enviar($this->outra, $c)->assertOk();
        $this->assertTrue($a->fresh()->proximoContatoEm->isFuture());
        $this->travel(1)->minutes();
        $this->chega(self::NOVA, 'quero!');
        $this->assertFalse($a->fresh()->proximoContatoEm->isFuture());
    }

    public function test_qr_so_para_a_gestora_e_so_vale_com_o_telefone_do_cadastro(): void
    {
        $this->conexao->delete();
        $n = NumeroWhatsApp::query()->sole();
        $url = "/painel/numeros/{$n->id}/whatsapp";
        $this->actingAs($this->vendedora)->postJson("{$url}/qr")->assertForbidden();
        $this->actingAs($this->gestora)->postJson("{$url}/qr")->assertOk()->assertJsonPath('segundos', 30);
        $this->postJson("{$url}/leitura")->assertOk()->assertJsonPath('conectado', false);

        $this->motor->jid = '554988880000:3@s.whatsapp.net';
        $this->postJson("{$url}/leitura")->assertOk()->assertJsonPath('conectado', false)->assertJsonPath('erro', 'Este aparelho é do número (49) 98888-0000, e o cadastro é (49) 99911-0001. A conexão foi desfeita.');
        $this->assertNull($this->motor->jid);

        $this->postJson("{$url}/qr")->assertOk();
        $this->motor->jid = '554999110001:3@s.whatsapp.net';
        $this->postJson("{$url}/leitura")->assertOk()->assertJsonPath('conectado', true);
        $this->assertSame('conectado', WhatsAppConexao::query()->sole()->situacao);
        $this->postJson("{$url}/qr")->assertStatus(422);
    }

    public function test_aparelho_ainda_nao_conferido_nao_grava_conversa(): void
    {
        $this->conexao->update(['situacao' => 'pareando']);
        $this->aviso('message', ['id' => 'P1', 'chat_id' => self::NOVA, 'body' => 'Oi', 'timestamp' => now()->toIso8601ZuluString()])->assertOk();

        $this->assertSame(0, WhatsAppConversa::query()->count());
    }

    public function test_conferencia_avisa_uma_vez_e_recupera_mensagens_que_faltaram(): void
    {
        $this->motor->fora = true;
        for ($i = 0; $i < 5; $i++) {
            app(Conexoes::class)->conferir();
        }
        $this->assertSame('reconectando', $this->conexao->fresh()->situacao);
        $this->assertSame(1, Notificacao::query()->count());

        $this->motor->fora = false;
        $this->motor->jid = '554999110001@s.whatsapp.net';
        app(Conexoes::class)->conferir();
        $this->assertSame('conectado', $this->conexao->fresh()->situacao);

        $hora = now()->subHour()->toIso8601ZuluString();
        $this->motor->recentes = [['jid' => self::NOVA, 'ultimaEm' => $hora], ['jid' => '1@g.us', 'ultimaEm' => $hora]];
        $this->motor->historico = [['id' => 'H1', 'chat_id' => self::NOVA, 'timestamp' => $hora, 'is_from_me' => false, 'body' => 'Alguém aí?'], ['id' => 'H0', 'chat_id' => self::NOVA, 'timestamp' => now()->subDays(9)->toIso8601ZuluString(), 'is_from_me' => false, 'body' => 'antiga']];
        $this->assertSame(1, app(Conexoes::class)->conferirMensagens());
        $this->assertSame(0, app(Conexoes::class)->conferirMensagens());
    }

    public function test_limpeza_e_exclusao_da_conta_apagam_mensagens_e_arquivos(): void
    {
        $velha = $this->chega(self::NOVA, '', ['document' => ['filename' => 'a.pdf']]);
        $caminho = $velha->mensagens()->sole()->midia->caminho;
        Storage::disk('local')->assertExists($caminho);
        $velha->mensagens()->update(['horarioEm' => now()->subMonths(13)]);
        $velha->update(['ultimaMensagemEm' => now()->subMonths(13)]);
        app(Manutencao::class)->rodar();
        $this->assertModelMissing($velha);
        Storage::disk('local')->assertMissing($caminho);

        $conta = User::factory()->create(['papel' => 'cliente']);
        $this->cliente->update(['userId' => $conta->id]);
        $c = $this->chega(self::JULIANA);
        $this->assertSame($this->cliente->id, $c->clienteId);
        $rota = collect(app('router')->getRoutes())->first(fn ($r) => str_ends_with($r->getActionName(), 'MinhaContaController@excluir'));
        $this->actingAs($conta)->call($rota->methods()[0], $rota->uri(), ['confirmacao' => 'EXCLUIR']);
        $this->assertModelMissing($c);
    }

    public function test_novidades_respondem_pouco_quando_nada_mudou(): void
    {
        $this->chega(self::JULIANA);
        $versao = $this->actingAs($this->vendedora)->getJson('/api/whatsapp/novidades')->json('versao');
        $this->getJson("/api/whatsapp/novidades?versao={$versao}")->assertExactJson(['ok' => true, 'igual' => true]);
        $this->travel(1)->seconds();
        $this->chega(self::JULIANA, 'e no G?');
        $this->getJson("/api/whatsapp/novidades?versao={$versao}")->assertJsonPath('conversas.0.naoLidas', 2);
    }

    public function test_gowa_recebe_o_pedido_certo_e_os_erros_sao_traduzidos(): void
    {
        config(['services.whatsapp.motor' => 'gowa']);
        $motor = app(Motor::class);
        $this->assertInstanceOf(MotorGowa::class, $motor);
        Http::fake(['whatsapp.teste/send/message' => Http::sequence()->push(['results' => ['message_id' => 'M1']])->push(['code' => 'DEVICE_NOT_READY'], 400)->push('', 500)]);

        $this->assertSame('M1', $motor->enviarTexto('loja-1', self::NOVA, 'Oi', 'chave-1'));
        Http::assertSent(fn ($r) => $r->hasHeader('X-Device-Id', 'loja-1') && $r->hasHeader('Idempotency-Key', 'chave-1') && $r['phone'] === self::NOVA && $r->hasHeader('Authorization'));
        foreach ([false, true] as $incerto) {
            try {
                $motor->enviarTexto('loja-1', self::NOVA, 'Oi', 'chave-2');
                $this->fail('Deveria ter falhado.');
            } catch (ErroMotorWhatsApp $e) {
                $this->assertSame($incerto, $e->incerto);
            }
        }
    }

    public function test_cliente_de_outra_carteira_nao_mostra_a_ficha(): void
    {
        $c = $this->chega(self::JULIANA);
        $this->actingAs($this->gestora)->postJson("/painel/conversas/{$c->id}/passar", ['para' => $this->outra->id])->assertOk();

        $this->actingAs($this->outra)->getJson("/api/whatsapp/novidades?c={$c->id}")->assertJsonPath('aberta.id', $c->id)->assertJsonPath('aberta.ficha', null);
        $this->actingAs($this->gestora)->getJson("/api/whatsapp/novidades?c={$c->id}")->assertJsonPath('aberta.ficha.id', $this->cliente->id);
        $this->assertSame($this->vendedora->id, Cliente::query()->find($this->cliente->id)->vendedorId);
    }

    /** @param array<string, mixed> $avisos */
    private function ligarAvisos(array $avisos): void
    {
        $atual = app(Config::class)->get('whatsapp');
        app(Config::class)->salvar(['whatsapp' => [...$atual, 'avisos' => [...$atual['avisos'], ...$avisos]]]);
    }

    /** @param array<string, mixed> $mudar */
    private function pedidoCom(array $mudar = []): Pedido
    {
        $p = $this->pedido($this->criarPedido([['varianteId' => $this->produtoDeTeste()['v']['M'], 'quantidade' => 1]])['id']);
        $p->update($mudar);

        return $p;
    }

    public function test_botao_de_whatsapp_abre_a_conversa_que_ja_existe(): void
    {
        $c = $this->chega(self::JULIANA);

        $this->assertSame($c->id, $this->comecar($this->vendedora, '5549998765432')->id);
        $this->assertSame($c->id, $this->comecar($this->gestora, '(49) 99876-5432')->id);
        $this->conexao->update(['situacao' => 'desconectado']);
        $this->assertSame($c->id, $this->comecar($this->vendedora, '49998765432')->id);
        $this->assertSame(1, WhatsAppConversa::query()->count());
    }

    public function test_botao_de_whatsapp_comeca_a_conversa_e_a_resposta_cai_nela(): void
    {
        $c = $this->comecar($this->vendedora, $this->cliente->telefone);
        $this->assertSame([$this->cliente->id, $this->vendedora->id], [$c->clienteId, $c->responsavelId]);
        $this->getJson('/painel/conversas/janela')->assertJsonPath('tela.conversas', []);
        $this->getJson("/painel/conversas/janela?c={$c->id}")->assertJsonPath('tela.aberta.naoEnvia', null);

        $this->enviar($this->vendedora, $c, 'Chegou a camiseta')->assertOk();
        // O WhatsApp devolve o endereço sem o nono dígito: é a mesma pessoa.
        $resposta = $this->chega('55'.substr(preg_replace('/\D/', '', $this->cliente->telefone), 0, 2).substr(preg_replace('/\D/', '', $this->cliente->telefone), 3).'@s.whatsapp.net', 'Que bom!');
        $this->assertSame($c->id, $resposta->id);
        $this->assertSame(2, $resposta->mensagens()->count());
        $this->getJson('/painel/conversas/janela')->assertJsonCount(1, 'tela.conversas');
    }

    public function test_botao_de_whatsapp_recusa_cliente_de_outra_telefone_incompleto_e_o_numero_da_loja(): void
    {
        $recusa = fn (User $u, string $t) => $this->actingAs($u)->postJson('/painel/conversas/do-telefone', ['telefone' => $t])->assertStatus(422)->json('errors.erro.0');

        $this->assertStringContainsString('Quem atende esta pessoa', $recusa($this->outra, $this->cliente->telefone));
        $this->assertStringContainsString('incompleto', $recusa($this->vendedora, '99876543'));
        $this->assertStringContainsString('própria loja', $recusa($this->vendedora, '49999110001'));
        VinculoNumero::query()->where('usuarioId', $this->vendedora->id)->delete();
        $this->assertStringContainsString('Nenhum número', $recusa($this->vendedora, '49911112222'));
        $this->assertSame(0, WhatsAppConversa::query()->count());
    }

    public function test_busca_do_chat_acha_cliente_da_carteira_que_ainda_nao_conversou(): void
    {
        $busca = '/painel/conversas/janela?q='.urlencode(explode(' ', $this->cliente->nome)[0]);
        $this->actingAs($this->vendedora)->getJson($busca)->assertJsonPath('tela.pessoas.0.nome', $this->cliente->nome);
        $this->actingAs($this->outra)->getJson($busca)->assertJsonPath('tela.pessoas', []);
    }

    public function test_conversa_aberta_e_nunca_usada_some_em_dois_dias(): void
    {
        $vazia = $this->comecar($this->vendedora, '49911112222');
        $comNota = $this->comecar($this->vendedora, '49911113333');
        $this->actingAs($this->vendedora)->postJson("/painel/conversas/{$comNota->id}/nota", ['chave' => (string) Str::uuid(), 'texto' => 'Ligar amanhã'])->assertOk();

        app(Limpeza::class)->rodar(CarbonImmutable::now()->addDays(3));
        $this->assertNull($vazia->fresh());
        $this->assertNotNull($comNota->fresh());
    }

    public function test_ofertas_da_conversa_so_para_quem_cuida_da_cliente(): void
    {
        $c = $this->chega(self::JULIANA);
        $c->update(['responsavelId' => $this->outra->id]);
        $id = $this->actingAs($this->vendedora)->postJson('/painel/condicional', ['clienteId' => $this->cliente->id, 'titulo' => 'No seu tamanho', 'itens' => [['produtoId' => $this->produtoDeTeste()['produto']->id]]])->assertJsonPath('ok', true)->json('id');

        $this->actingAs($this->gestora)->getJson("/painel/conversas/{$c->id}/ofertas")->assertOk()->assertJsonPath('condicionais.0.id', $id);
        $this->actingAs($this->outra)->getJson("/painel/conversas/{$c->id}/ofertas")->assertOk()->assertJsonPath('condicionais', []);
    }

    public function test_audio_gravado_vira_mensagem_de_voz(): void
    {
        Process::fake(['*' => function ($p) {
            if (end($p->command) !== '-') {
                file_put_contents(end($p->command), "OggS\x00\x02".str_repeat("\x00", 20)."\x01\x13OpusHead\x01\x01\x00\x00\x80\xbb\x00\x00\x00\x00\x00");
            }

            return Process::result();
        }]);
        $c = $this->chega(self::JULIANA);

        $this->actingAs($this->vendedora)->post("/painel/conversas/{$c->id}/enviar", ['chave' => (string) Str::uuid(), 'voz' => '1', 'arquivo' => UploadedFile::fake()->createWithContent('voz.webm', 'gravado')], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('mensagem.tipo', 'audio');
        $this->assertSame('voz', $this->motor->enviadas[0]['tipo']);
    }

    public function test_audio_que_nao_converte_nao_sai(): void
    {
        Process::fake(['*' => Process::result(exitCode: 1)]);
        $c = $this->chega(self::JULIANA);

        $this->actingAs($this->vendedora)->post("/painel/conversas/{$c->id}/enviar", ['chave' => (string) Str::uuid(), 'voz' => '1', 'arquivo' => UploadedFile::fake()->createWithContent('voz.webm', 'x')], ['Accept' => 'application/json'])->assertUnprocessable();
        $this->assertSame([], $this->motor->enviadas);
    }

    public function test_motor_gowa_marca_a_gravacao_como_voz(): void
    {
        config(['services.whatsapp.url' => 'http://motor.teste']);
        Http::fake(['motor.teste/send/audio' => Http::response(['results' => ['message_id' => 'V1']])]);
        Storage::disk('local')->put('voz.ogg', 'OggS');

        (new MotorGowa)->enviarArquivo('loja-1', self::JULIANA, 'voz', Storage::disk('local')->path('voz.ogg'), 'voz.ogg', 'sem legenda', 'k1');

        Http::assertSent(fn ($r) => str_contains($r->body(), 'name="ptt"') && ! str_contains($r->body(), 'sem legenda'));
    }

    public function test_avisos_automaticos_nascem_desligados(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-13 23:00', 'America/Sao_Paulo'));
        $this->chega(self::JULIANA);
        $p = $this->pedidoCom(['pagamentoSituacao' => 'pago']);
        Avisos::pagamentoAprovado($p->id);

        $this->assertSame([], $this->motor->enviadas);
    }

    public function test_fora_do_horario_responde_uma_vez_e_a_cliente_continua_esperando(): void
    {
        $this->ligarAvisos(['foraDoHorario' => true, 'textoForaDoHorario' => 'Estamos fechados.']);
        $this->travelTo(CarbonImmutable::parse('2026-12-14 22:00', 'America/Sao_Paulo'));
        $c = $this->chega(self::JULIANA);
        $this->chega(self::JULIANA, 'alguém?');

        $this->assertSame(['Estamos fechados.'], array_column($this->motor->enviadas, 'texto'));
        $c->refresh();
        $this->assertNotNull($c->esperandoDesde);
        $this->assertSame(2, $c->naoLidas);

        $this->travelTo(CarbonImmutable::parse('2026-12-15 10:00', 'America/Sao_Paulo'));
        $this->chega(self::NOVA);
        $this->assertCount(1, $this->motor->enviadas);
    }

    public function test_fora_do_horario_nao_interrompe_conversa_com_a_equipe(): void
    {
        $this->ligarAvisos(['foraDoHorario' => true]);
        $this->travelTo(CarbonImmutable::parse('2026-12-14 17:50', 'America/Sao_Paulo'));
        $c = $this->chega(self::JULIANA);
        $this->enviar($this->vendedora, $c)->assertOk();
        $this->travelTo(CarbonImmutable::parse('2026-12-14 18:10', 'America/Sao_Paulo'));
        $this->chega(self::JULIANA, 'Quero!');

        $this->assertSame(['Tem sim!'], array_column($this->motor->enviadas, 'texto'));
    }

    public function test_pagamento_aprovado_avisa_uma_vez_so_quem_ja_escreveu(): void
    {
        $this->ligarAvisos(['pagamento' => true]);
        $this->travelTo(CarbonImmutable::parse('2026-12-14 10:00', 'America/Sao_Paulo'));
        $p = $this->pedidoCom(['pagamentoSituacao' => 'pago']);
        Avisos::pagamentoAprovado($p->id);
        $this->assertSame([], $this->motor->enviadas);

        $this->chega(self::JULIANA);
        Avisos::pagamentoAprovado($p->id);
        Avisos::pagamentoAprovado($p->id);

        $this->assertCount(1, $this->motor->enviadas);
        $this->assertStringContainsString($p->codigo, (string) $this->motor->enviadas[0]['texto']);
        $this->assertTrue(WhatsAppMensagem::query()->where('direcao', 'saida')->sole()->automatica);
    }

    public function test_aviso_de_andamento_sai_pela_tela_do_pedido_e_e_descartado_se_mudou(): void
    {
        $this->ligarAvisos(['pedido' => true]);
        $this->travelTo(CarbonImmutable::parse('2026-12-14 10:00', 'America/Sao_Paulo'));
        $this->chega(self::JULIANA);
        $p = $this->pedidoCom();
        $salvar = fn (string $entrega) => $this->actingAs($this->vendedora)->post("/painel/pedidos/{$p->id}/situacao", ['pagamento' => 'a_combinar', 'entrega' => $entrega])->assertSessionHasNoErrors();

        $salvar('separando');
        $salvar('separando');
        $this->assertCount(1, $this->motor->enviadas);

        $this->assertNull(app(Avisos::class)->avisar('pedido', $p->id, 'enviado'));
        $this->assertCount(1, $this->motor->enviadas);
    }

    public function test_aviso_de_pedido_espera_a_manha(): void
    {
        $hora = fn (string $h) => Avisos::horaBoa(CarbonImmutable::parse($h, 'America/Sao_Paulo'))?->format('Y-m-d H:i');

        $this->assertNull($hora('2026-12-14 19:59'));
        $this->assertSame('2026-12-15 08:00', $hora('2026-12-14 20:00'));
        $this->assertSame('2026-12-14 08:00', $hora('2026-12-14 03:00'));
    }

    public function test_configuracoes_do_whatsapp_so_o_gestor_e_conferem_o_horario(): void
    {
        $dados = ['diasResposta' => 5, 'retomadasPorDia' => 10, 'mesesMensagens' => 6, 'mesesArquivos' => 3, 'horario' => ['semana' => ['abre' => '08:30', 'fecha' => '18:30'], 'sabado' => ['abre' => '', 'fecha' => ''], 'domingo' => ['abre' => '', 'fecha' => '']],
            'avisos' => ['foraDoHorario' => true, 'pagamento' => false, 'pedido' => false, 'textoForaDoHorario' => 'Já voltamos.']];
        $this->actingAs($this->vendedora)->put('/painel/configuracoes/whatsapp', $dados)->assertForbidden();

        $this->actingAs($this->gestora)->put('/painel/configuracoes/whatsapp', [...$dados, 'horario' => [...$dados['horario'], 'sabado' => ['abre' => '12:00', 'fecha' => '08:00']]])->assertSessionHasErrors('horario.sabado');
        $this->actingAs($this->gestora)->put('/painel/configuracoes/whatsapp', [...$dados, 'avisos' => [...$dados['avisos'], 'textoForaDoHorario' => '']])->assertSessionHasErrors('avisos.textoForaDoHorario');
        $this->actingAs($this->gestora)->put('/painel/configuracoes/whatsapp', $dados)->assertSessionHasNoErrors();

        $this->assertSame(5, app(Config::class)->get('whatsapp.diasResposta'));
        $this->assertSame('', app(Config::class)->get('whatsapp.horario.sabado.abre'));
        $this->actingAs($this->gestora)->get('/painel/configuracoes/whatsapp')->assertInertia(fn (AssertableInertia $p) => $p->component('Painel/Configuracoes/WhatsApp')->where('cfg.avisos.foraDoHorario', true));
    }

    public function test_indicadores_contam_a_espera_a_partir_da_abertura(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-12-15 03:00', 'America/Sao_Paulo'));
        $c = $this->chega(self::JULIANA);
        $this->travelTo(CarbonImmutable::parse('2026-12-15 08:12', 'America/Sao_Paulo'));
        $this->enviar($this->vendedora, $c)->assertOk();
        $this->chega(self::NOVA);

        $this->actingAs($this->vendedora)->get('/painel/conversas/indicadores')->assertRedirect();
        $this->actingAs($this->gestora)->get('/painel/conversas/indicadores')->assertInertia(fn (AssertableInertia $p) => $p->component('Painel/Conversas/Indicadores')
            ->where('r.conversas', 2)->where('r.minutosResposta', 12)->where('r.esperando', 1)->where('r.semResponsavel', 1)
            ->where('r.equipe', fn ($e) => collect($e)->firstWhere('id', $this->vendedora->id)['enviadas'] === 1));
    }

    private function imagem(string $cor): string
    {
        $img = new \Imagick;
        $img->newImage(640, 640, $cor, 'jpeg');

        return $img->getImageBlob();
    }

    public function test_foto_do_contato_e_guardada_uma_vez_por_dia_e_so_aparece_para_quem_ve_a_conversa(): void
    {
        $this->motor->foto = $this->imagem('red');
        $c = $this->chega('554998765432@s.whatsapp.net');
        $this->chega('554998765432@s.whatsapp.net', 'Alguém aí?');
        $this->assertSame(1, $this->motor->fotosPedidas);
        $c->refresh();
        Storage::disk('local')->assertExists($c->foto);
        $c->update(['responsavelId' => $this->vendedora->id]);
        $this->actingAs($this->vendedora)->get("/painel/conversas/{$c->id}/foto")->assertOk()->assertHeader('Content-Type', 'image/webp');
        $this->actingAs($this->outra)->get("/painel/conversas/{$c->id}/foto")->assertNotFound();

        // No dia seguinte a pessoa tirou a foto: some do painel e do disco.
        $antiga = $c->foto;
        $this->motor->foto = null;
        $this->travel(25)->hours();
        $this->chega('554998765432@s.whatsapp.net', 'Bom dia');
        $this->assertNull($c->refresh()->foto);
        Storage::disk('local')->assertMissing($antiga);
    }

    public function test_foto_some_quando_a_pessoa_nao_e_cliente(): void
    {
        $this->motor->foto = $this->imagem('blue');
        $c = $this->chega('5511988887777@s.whatsapp.net')->refresh();
        $antiga = $c->foto;
        $this->actingAs($this->gestora)->postJson("/painel/conversas/{$c->id}/contato", ['tipo' => 'nao_cliente'])->assertOk();
        $this->assertNull($c->refresh()->foto);
        Storage::disk('local')->assertMissing($antiga);
    }

    public function test_foto_so_vem_do_servidor_do_whatsapp(): void
    {
        Http::fake(['*/user/avatar*' => Http::response(['code' => 'SUCCESS', 'results' => ['id' => '1', 'url' => 'https://whatsapp.net.exemplo.test/x.jpg']])]);
        config(['services.whatsapp.url' => 'http://motor.test']);
        try {
            (new MotorGowa)->foto('loja-1', '5511988887777@s.whatsapp.net');
            $this->fail('Aceitou um endereço de fora.');
        } catch (ErroMotorWhatsApp) {
            Http::assertSentCount(1);
        }
    }

    public function test_status_muda_pelos_botoes_e_volta_sozinho_com_mensagem_nova(): void
    {
        $c = $this->chega('554998765432@s.whatsapp.net', 'Obrigada!');
        $c->update(['responsavelId' => $this->vendedora->id]);
        $mudar = fn (string $status) => $this->postJson("/painel/conversas/{$c->id}/status", ['status' => $status]);
        $this->actingAs($this->outra);
        $mudar('resolvida')->assertUnprocessable();
        $this->actingAs($this->vendedora);
        $mudar('encerrada')->assertUnprocessable();

        $mudar('resolvida')->assertOk()->assertJson(['ok' => true]);
        $this->assertSame('resolvida', $c->refresh()->status());
        $this->assertNull($c->esperandoDesde);
        $this->assertSame(0, $c->naoLidas);

        $mudar('esperando')->assertOk();
        $this->assertTrue($c->refresh()->esperandoDesde->equalTo($c->ultimaRecebidaEm));
        $mudar('atendendo')->assertOk();
        $this->assertSame('atendendo', $c->refresh()->status());

        $mudar('resolvida')->assertOk();
        $this->chega('554998765432@s.whatsapp.net', 'Ah, mais uma coisa');
        $this->assertSame('esperando', $c->refresh()->status());

        $mudar('resolvida')->assertOk();
        $this->enviar($this->vendedora, $c->refresh())->assertOk();
        $this->assertSame('atendendo', $c->refresh()->status());

        $c->update(['tipoContato' => 'nao_cliente']);
        $mudar('resolvida')->assertUnprocessable();
    }

    public function test_lista_vai_sempre_da_mensagem_mais_recente_para_a_mais_antiga(): void
    {
        $em = function (string $telefone, int $minutos, array $mais) {
            $c = $this->conversaEm($this->conexao, $this->vendedora, $telefone);
            $c->update(['ultimaMensagemEm' => now()->subMinutes($minutos), 'esperandoDesde' => null, ...$mais]);

            return $c->id;
        };
        $esperaVelha = $em('49988880001', 300, ['esperandoDesde' => now()->subMinutes(300)]);
        $resolvida = $em('49988880002', 5, ['resolvidaEm' => now()]);
        $esperaNova = $em('49988880003', 20, ['esperandoDesde' => now()->subMinutes(400)]);
        $atendendo = $em('49988880004', 60, []);
        $ids = fn (string $busca) => array_column($this->actingAs($this->vendedora)->getJson("/painel/conversas/janela?{$busca}")->assertOk()->json('tela.conversas'), 'id');

        $this->assertSame([$resolvida, $esperaNova, $atendendo, $esperaVelha], $ids(''));
        $this->assertSame([$esperaNova, $esperaVelha], $ids('filtro=esperando'));
        $this->assertSame([$atendendo], $ids('filtro=atendendo'));
        $this->assertSame([$resolvida], $ids('filtro=resolvida'));
        $this->getJson('/painel/conversas/janela')->assertJsonPath('tela.contagens', ['todas' => 4, 'esperando' => 2, 'atendendo' => 1, 'resolvida' => 1, 'novas' => 0])->assertJsonPath('tela.temMais', false);
    }

    public function test_duas_conversas_da_mesma_pessoa_unidas_mantem_a_ultima_mensagem(): void
    {
        $this->chega('99887766@lid', 'Escrevi agora');
        $antiga = $this->conversaEm($this->conexao, $this->vendedora, '49988880009');
        $antiga->update(['ultimaMensagemEm' => now()->subDays(3), 'ultimaRecebidaEm' => now()->subDays(3), 'esperandoDesde' => null, 'naoLidas' => 0, 'resumo' => 'Antiga']);
        app(Conversas::class)->achar($this->conexao, $antiga->contatoJid, '99887766@lid', null);

        $antiga->refresh();
        $this->assertSame('Escrevi agora', $antiga->resumo);
        $this->assertTrue($antiga->ultimaMensagemEm->isAfter(now()->subMinute()));
        $this->assertSame('esperando', $antiga->status());
        $this->assertSame(1, WhatsAppConversa::query()->count());
    }

    public function test_janela_abre_de_qualquer_pagina_so_com_o_que_a_pessoa_pode_ver(): void
    {
        $dela = $this->chega(self::JULIANA);
        $dela->update(['responsavelId' => $this->vendedora->id]);
        $this->actingAs($this->vendedora)->getJson("/painel/conversas/janela?c={$dela->id}")->assertOk()->assertJsonPath('tela.aberta.id', $dela->id)->assertJsonPath('tela.aberta.equipe', null);
        $this->getJson('/api/whatsapp/contador')->assertExactJson(['ok' => true, 'esperando' => 1]);
        $this->get('/painel/clientes')->assertInertia(fn (AssertableInertia $p) => $p->where('esperandoWhatsApp', 1)->etc());

        $this->actingAs($this->outra)->getJson("/painel/conversas/janela?c={$dela->id}")->assertOk()->assertJsonPath('tela.aberta', null)->assertJsonPath('tela.conversas', []);
        $this->getJson('/api/whatsapp/contador')->assertExactJson(['ok' => true, 'esperando' => 0]);
    }

    public function test_contador_e_janela_exigem_a_equipe(): void
    {
        $this->getJson('/api/whatsapp/contador')->assertUnauthorized();
        $this->getJson('/painel/conversas/janela')->assertUnauthorized();
    }

    public function test_supervisor_comeca_conversa_com_cliente_da_colega_que_continua_responsavel(): void
    {
        $this->supervisora($this->outra);
        $c = $this->comecar($this->outra, $this->cliente->telefone);
        $this->assertSame($this->vendedora->id, $c->responsavelId);
        $this->enviar($this->outra, $c)->assertOk();
    }

    public function test_conversa_comecada_e_de_quem_comecou_e_fica_no_numero_escolhido(): void
    {
        $atacado = $this->outroNumero();
        $this->ligar($this->outra, false, $atacado);
        $this->ligar($this->vendedora, false, $atacado);
        $id = $this->actingAs($this->outra)->postJson('/painel/conversas/do-telefone', ['telefone' => '49911112222', 'numeroId' => $atacado->numeroId])->assertOk()->json('id');
        $c = WhatsAppConversa::query()->findOrFail($id);
        $this->assertSame([$atacado->id, $this->outra->id], [$c->conexaoId, $c->responsavelId]);

        $deFora = $this->outroNumero('Fora', '49999110009');
        $this->postJson('/painel/conversas/do-telefone', ['telefone' => '49911112222', 'numeroId' => $deFora->numeroId])->assertStatus(422);
        // Contato que já espera a supervisão não se toma pelo telefone.
        $this->chega(self::NOVA);
        $this->postJson('/painel/conversas/do-telefone', ['telefone' => '49988887777'])->assertStatus(422)->assertJsonPath('errors.erro.0', 'Esta conversa ainda não tem responsável. Peça à supervisão do número para passar para você.');
    }
}
