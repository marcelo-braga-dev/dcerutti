<?php

namespace Tests\Feature;

use App\Models\AtividadeEquipe;
use App\Models\Cliente;
use App\Models\Cupom;
use App\Models\Custo;
use App\Models\HistoricoPreco;
use App\Models\Marca;
use App\Models\Notificacao;
use App\Models\Produto;
use App\Models\Sugestao;
use App\Models\User;
use App\Services\Config;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

/** Gerente (docs/06): atende a própria carteira como o vendedor e cuida de catálogo, preços, estoque e cupons, sem ver custo. */
class GerenteTest extends TestCase
{
    use MundoDeTeste, RefreshDatabase;

    private User $gerente;

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarMundo();
        $this->gerente = User::factory()->gerente()->create(['name' => 'Gerente Gil']);
    }

    /** @return array<string, mixed> */
    private function dadosProduto(Produto $p, array $extra = []): array
    {
        return ['referencia' => $p->referencia, 'nome' => $p->nome, 'marcaId' => $p->marcaId, 'categoriaId' => (string) $p->categoriaId, 'genero' => 'unissex', 'preco' => '79,90', 'precoCheio' => '100,00', 'ativo' => true, ...$extra];
    }

    public function test_ve_produtos_e_estoque_sem_nenhum_dado_de_custo(): void
    {
        ['produto' => $p] = $this->produtoDeTeste(['M' => 3], 100, 40);

        $this->actingAs($this->gerente)->get('/painel/produtos?filtro=sem-custo')->assertOk()->assertInertia(fn (AssertableInertia $x) => $x->component('Painel/Produtos/Index')
            ->where('filtros.filtro', null)->where('indicadores.pecas', 3)->where('indicadores.aVenda', 300)
            ->missing('indicadores.aCusto')->missing('indicadores.lucro')->missing('indicadores.margem')->missing('indicadores.semCusto')
            ->where('produtos.0.preco', 100)->missing('produtos.0.custo')
            ->where('usuario.permissoes', ['verTudo' => false, 'carteira' => true, 'catalogo' => true, 'cupons' => true, 'custo' => false, 'desconto' => true]));
        $this->actingAs($this->gerente)->get("/painel/produtos/{$p->id}")->assertOk()->assertInertia(fn (AssertableInertia $x) => $x->component('Painel/Produtos/Form')
            ->where('produto.preco', 100)->missing('produto.custo'));

        $this->actingAs($this->gestora)->get("/painel/produtos/{$p->id}")->assertInertia(fn (AssertableInertia $x) => $x->where('produto.custo', 40));
        $this->actingAs($this->gestora)->get('/painel/produtos')->assertInertia(fn (AssertableInertia $x) => $x->where('indicadores.aCusto', 120)->where('produtos.0.custo', 40));
    }

    public function test_muda_preco_e_promocao_sem_apagar_nem_trocar_o_custo(): void
    {
        ['produto' => $p] = $this->produtoDeTeste(['M' => 3], 100, 40);

        $this->actingAs($this->gerente)->put("/painel/produtos/{$p->id}", $this->dadosProduto($p, ['imperdivel' => true]))->assertSessionHasNoErrors();
        $p->refresh();
        $this->assertSame([79.9, 100.0, true], [(float) $p->preco, (float) $p->precoCheio, $p->imperdivel]);
        $this->assertSame(40.0, (float) Custo::query()->where('produtoId', $p->id)->value('valor'));

        $this->actingAs($this->gerente)->put("/painel/produtos/{$p->id}", $this->dadosProduto($p, ['custo' => '1,00']))->assertSessionHasNoErrors();
        $this->assertSame(40.0, (float) Custo::query()->where('produtoId', $p->id)->value('valor'));
    }

    public function test_cadastra_produto_sem_custo_e_ajusta_o_estoque(): void
    {
        $marca = Marca::query()->firstOrCreate(['slug' => 'hering'], ['nome' => 'Hering']);
        $this->actingAs($this->gerente)->post('/painel/produtos', ['referencia' => 'ger1', 'nome' => 'Camisa do Gerente', 'marcaId' => $marca->id, 'categoriaId' => 'nova', 'novaCategoria' => 'Camisas', 'genero' => 'masculino', 'preco' => '150', 'custo' => '60', 'ativo' => true])->assertRedirect();
        $p = Produto::query()->where('referencia', 'GER1')->firstOrFail();
        $this->assertFalse(Custo::query()->where('produtoId', $p->id)->exists());

        $this->actingAs($this->gerente)->post("/painel/produtos/{$p->id}/variantes", ['tamanho' => 'M', 'estoque' => 2])->assertSessionHasNoErrors();
        $varianteId = $p->variantes()->value('id');
        $this->actingAs($this->gerente)->post("/painel/produtos/{$p->id}/estoque", ['varianteId' => $varianteId, 'tipo' => 'entrada', 'quantidade' => 3])->assertSessionHasNoErrors();
        $this->assertSame(5, $this->variante($varianteId)->estoque);
    }

    public function test_nao_exclui_produto_nem_entra_na_gestao(): void
    {
        ['produto' => $p] = $this->produtoDeTeste(['M' => 1]);
        $this->actingAs($this->gerente)->delete("/painel/produtos/{$p->id}")->assertForbidden();
        $this->assertTrue(Produto::query()->whereKey($p->id)->exists());
        foreach (['/painel/resultados', '/painel/configuracoes', '/painel/vendedores', '/painel/equipe', '/painel/pagamentos', '/painel/identidade', '/editar/inicio'] as $url) {
            $this->actingAs($this->gerente)->get($url)->assertRedirect('/painel');
        }
        $this->actingAs($this->gerente)->post("/painel/vendedores/{$this->vendedora->id}/funcao", ['papel' => 'gerente'])->assertForbidden();
    }

    public function test_vendedor_continua_sem_catalogo_e_sem_cadastro_de_cupom(): void
    {
        ['produto' => $p] = $this->produtoDeTeste(['M' => 1]);
        $this->actingAs($this->vendedora)->get('/painel/produtos')->assertRedirect('/painel');
        $this->actingAs($this->vendedora)->put("/painel/produtos/{$p->id}", $this->dadosProduto($p))->assertForbidden();
        $this->actingAs($this->vendedora)->post('/painel/cupons', ['codigo' => 'X10', 'tipo' => 'percentual', 'valor' => '10', 'quemAplica' => 'ambos'])->assertForbidden();
    }

    public function test_cria_cupom_ve_os_usos_e_cuida_das_campanhas(): void
    {
        $this->actingAs($this->gerente)->post('/painel/cupons', ['codigo' => 'gerente10', 'tipo' => 'percentual', 'valor' => '10', 'quemAplica' => 'ambos', 'limitePorCliente' => '1', 'ativo' => true])->assertSessionHasNoErrors();
        $cupom = Cupom::query()->where('codigo', 'GERENTE10')->firstOrFail();
        $this->actingAs($this->gerente)->get('/painel/cupons')->assertOk()->assertInertia(fn (AssertableInertia $x) => $x->where('gestor', true)->where('cupons.0.usos', 0));
        $this->actingAs($this->gerente)->post("/painel/cupons/{$cupom->id}/ativo")->assertSessionHasNoErrors();
        $this->assertFalse($cupom->fresh()->ativo);
        $this->actingAs($this->gerente)->get('/painel/cupons/campanhas')->assertOk()->assertInertia(fn (AssertableInertia $x) => $x->component('Painel/Cupons/Campanhas'));
        $this->actingAs($this->gerente)->delete("/painel/cupons/{$cupom->id}")->assertSessionHasNoErrors();
        $this->assertFalse(Cupom::query()->whereKey($cupom->id)->exists());
    }

    public function test_aplica_cupom_no_caixa_mesmo_sem_a_liberacao_dos_vendedores(): void
    {
        app(Config::class)->salvar(['cupons' => ['ligados' => true, 'vendedorAplica' => false]]);
        Cupom::query()->create(['codigo' => 'BALCAO10', 'tipo' => 'percentual', 'valor' => 10, 'quemAplica' => 'ambos', 'origem' => 'manual', 'ativo' => true, 'inicioEm' => now()->subDay()]);
        ['v' => $v] = $this->produtoDeTeste(['M' => 5], 100);
        $linhas = [['varianteId' => $v['M'], 'quantidade' => 1]];
        $this->actingAs($this->vendedora)->postJson('/caixa/cupom', ['codigo' => 'BALCAO10', 'linhas' => $linhas])->assertJson(['ok' => false]);
        $this->actingAs($this->gerente)->postJson('/caixa/cupom', ['codigo' => 'BALCAO10', 'linhas' => $linhas])->assertJson(['ok' => true, 'desconto' => 10]);
        $this->actingAs($this->gerente)->get('/caixa')->assertInertia(fn (AssertableInertia $x) => $x->where('cupons', true)->where('vendedores', null));
    }

    public function test_atende_so_a_propria_carteira_e_conta_como_vendedor_da_loja(): void
    {
        $minha = Cliente::query()->create(['vendedorId' => $this->gerente->id, 'nome' => 'Cliente do Gil', 'telefone' => '(49) 99111-2233']);
        $this->actingAs($this->gerente)->get('/painel/clientes')->assertOk()->assertInertia(fn (AssertableInertia $x) => $x->has('clientes', 1)->where('clientes.0.id', $minha->id));
        $this->actingAs($this->gerente)->get("/painel/clientes/{$this->cliente->id}")->assertNotFound();

        $this->actingAs($this->gestora)->get('/caixa')->assertInertia(fn (AssertableInertia $x) => $x->where('vendedores', fn ($lista) => collect($lista)->pluck('id')->contains($this->gerente->id)));
        $this->actingAs($this->gestora)->post("/painel/vendedores/{$this->vendedora->id}/desativar", ['transferirPara' => $this->gerente->id])->assertSessionHasNoErrors();
        $this->assertSame($this->gerente->id, $this->cliente->fresh()->vendedorId);
    }

    public function test_cupom_direcionado_so_mostra_e_aceita_clientes_da_carteira_e_preserva_as_outras(): void
    {
        $minha = Cliente::query()->create(['vendedorId' => $this->gerente->id, 'nome' => 'Cliente do Gil', 'telefone' => '(49) 99111-2233']);
        $this->actingAs($this->gerente)->get('/painel/cupons/novo')->assertInertia(fn (AssertableInertia $x) => $x->has('opcoes.clientes', 1)->where('opcoes.clientes.0.valor', $minha->id));
        $base = ['codigo' => 'SOMINHA', 'tipo' => 'percentual', 'valor' => '10', 'quemAplica' => 'ambos', 'ativo' => true];
        $this->actingAs($this->gerente)->post('/painel/cupons', [...$base, 'clientes' => [$this->cliente->id]])->assertSessionHasErrors(['clientes' => 'Escolha clientes da sua carteira.']);

        // Cupom do gestor para uma cliente de outra carteira: o gerente edita sem ver nem perder essa cliente.
        $this->actingAs($this->gestora)->post('/painel/cupons', [...$base, 'codigo' => 'DAGESTORA', 'clientes' => [$this->cliente->id]])->assertSessionHasNoErrors();
        $cupom = Cupom::query()->where('codigo', 'DAGESTORA')->firstOrFail();
        $this->actingAs($this->gerente)->get("/painel/cupons/{$cupom->id}")->assertInertia(fn (AssertableInertia $x) => $x->where('cupom.clientes', [])->where('clientesOcultos', 1)->has('opcoes.clientes', 1));
        $this->actingAs($this->gerente)->put("/painel/cupons/{$cupom->id}", [...$base, 'codigo' => 'DAGESTORA', 'valor' => '15', 'clientes' => [$minha->id]])->assertSessionHasNoErrors();
        $this->assertEqualsCanonicalizing([$this->cliente->id, $minha->id], $cupom->clientes()->pluck('clienteId')->all());
        $this->actingAs($this->gestora)->get("/painel/cupons/{$cupom->id}")->assertInertia(fn (AssertableInertia $x) => $x->where('clientesOcultos', 0)->has('cupom.clientes', 2));
    }

    /**
     * Guardião do RN-16: abre como gerente e como vendedor todas as telas GET do painel e do caixa (e as de detalhe) e confere que
     * nenhuma resposta traz custo, margem ou lucro, em nenhum nível das props ou do JSON.
     */
    public function test_nenhuma_tela_do_gerente_nem_do_vendedor_traz_custo_margem_ou_lucro(): void
    {
        ['produto' => $p, 'v' => $v] = $this->produtoDeTeste(['M' => 5], 100, 40);
        $this->cliente->update(['vendedorId' => $this->gerente->id]);
        $pedido = $this->criarPedido([['varianteId' => $v['M'], 'quantidade' => 1]]);
        $this->actingAs($this->gerente)->postJson('/caixa/vendas', ['linhas' => [['varianteId' => $v['M'], 'quantidade' => 1]], 'clienteId' => $this->cliente->id, 'pagamentos' => [['forma' => 'pix', 'valor' => 100]]])->assertOk();
        $cupom = Cupom::query()->create(['codigo' => 'GUARDA', 'tipo' => 'valor', 'valor' => 5, 'quemAplica' => 'ambos', 'origem' => 'manual', 'ativo' => true, 'inicioEm' => now()]);

        $urls = collect(Route::getRoutes()->getRoutes())
            ->filter(fn ($r) => in_array('GET', $r->methods(), true) && ! str_contains($r->uri(), '{') && preg_match('#^(painel|caixa)(/|$)#', $r->uri()))
            ->map(fn ($r) => '/'.$r->uri())
            ->merge(["/painel/produtos/{$p->id}", "/painel/produtos/{$p->id}/midia", "/painel/cupons/{$cupom->id}", "/painel/clientes/{$this->cliente->id}", "/painel/clientes/{$this->cliente->id}/historico", "/painel/pedidos/{$pedido['id']}", "/caixa/clientes/{$this->cliente->id}", '/painel/pecas/busca?q=Produto', '/caixa/clientes?q=Juliana'])
            ->unique()->values();

        $proibidas = ['custo', 'custoUnitario', 'aCusto', 'lucro', 'margem', 'semCusto', 'valorCusto'];
        $achar = function (mixed $valor, string $caminho) use (&$achar, $proibidas): array {
            if (! is_array($valor)) {
                return [];
            }
            $achados = [];
            foreach ($valor as $chave => $filho) {
                if ($chave === 'permissoes') {
                    continue; // usuario.permissoes.custo = false é a própria regra
                }
                if (is_string($chave) && in_array($chave, $proibidas, true)) {
                    $achados[] = "{$caminho}.{$chave}";
                }
                array_push($achados, ...$achar($filho, "{$caminho}.{$chave}"));
            }

            return $achados;
        };

        // O vendedor passa pelas mesmas telas (o Início já mandou o lucro do dia para ele).
        foreach (['gerente' => $this->gerente, 'vendedor' => $this->vendedora] as $papel => $quem) {
            $abertas = 0;
            foreach ($urls as $url) {
                $r = $this->actingAs($quem)->get($url);
                if ($r->getStatusCode() !== 200) {
                    continue; // redireciona para fora (gestão) ou a área está desligada
                }
                if ($r->baseResponse instanceof BinaryFileResponse) {
                    continue; // planilhas para baixar: conferidas em ImportacaoEstoqueTest
                }
                $abertas++;
                $dados = str_contains((string) $r->headers->get('Content-Type'), 'json') ? $r->json() : ($r->viewData('page')['props'] ?? null);
                $this->assertSame([], $achar(json_decode(json_encode($dados), true), $url), "A tela {$url} manda custo para o {$papel}.");
            }
            $this->assertGreaterThan(25, $abertas);
        }
    }

    public function test_preco_mudado_pelo_gerente_fica_registrado_e_avisa_o_gestor_abaixo_do_custo(): void
    {
        ['produto' => $p] = $this->produtoDeTeste(['M' => 3], 100, 40);
        $alertas = fn () => Notificacao::query()->where('tipo', 'preco_abaixo_custo');

        // 40: igual ao custo: registra, sem alerta.
        $this->actingAs($this->gerente)->put("/painel/produtos/{$p->id}", $this->dadosProduto($p, ['preco' => '40', 'precoCheio' => '100']))->assertSessionHasNoErrors();
        $registro = AtividadeEquipe::query()->where('usuarioId', $this->gerente->id)->where('tipo', 'preco_alterado')->latest('id')->first();
        $this->assertStringContainsString($p->referencia, $registro->descricao);
        $this->assertStringContainsString('100,00', $registro->descricao);
        $this->assertStringContainsString('40,00', $registro->descricao);
        $this->assertSame(0, $alertas()->count());
        $h = HistoricoPreco::query()->where('produtoId', $p->id)->latest('id')->first();
        $this->assertSame([100.0, 40.0, 100.0, 'painel', $this->gerente->id], [(float) $h->precoDe, (float) $h->precoPara, (float) $h->precoCheioPara, $h->origem->value, $h->usuarioId]);

        // 39: abaixo do custo. Só a gestora recebe; o gerente nunca.
        $this->actingAs($this->gerente)->put("/painel/produtos/{$p->id}", $this->dadosProduto($p, ['preco' => '39']))->assertSessionHasNoErrors();
        $this->assertSame([$this->gestora->id], $alertas()->pluck('usuarioId')->all());
        $this->assertSame("Preço abaixo do custo: {$p->referencia}", $alertas()->value('titulo'));
        $this->assertStringContainsString('Gerente Gil', $alertas()->value('texto'));

        // O gestor que muda o preço já vê o custo e não gera aviso.
        $this->actingAs($this->gestora)->put("/painel/produtos/{$p->id}", $this->dadosProduto($p, ['preco' => '30', 'custo' => '40']))->assertSessionHasNoErrors();
        $this->assertSame(1, $alertas()->count());
    }

    public function test_estoque_cupom_e_edicao_ficam_no_acompanhamento(): void
    {
        ['produto' => $p, 'v' => $v] = $this->produtoDeTeste(['M' => 3]);
        $this->actingAs($this->gerente)->post("/painel/produtos/{$p->id}/estoque", ['varianteId' => $v['M'], 'tipo' => 'entrada', 'quantidade' => 2, 'observacao' => 'Reposição'])->assertSessionHasNoErrors();
        $this->actingAs($this->gerente)->put("/painel/produtos/{$p->id}", $this->dadosProduto($p, ['preco' => (string) $p->preco, 'precoCheio' => (string) $p->precoCheio, 'nome' => 'Nome novo']))->assertSessionHasNoErrors();
        $this->actingAs($this->gerente)->post('/painel/cupons', ['codigo' => 'LOG10', 'tipo' => 'percentual', 'valor' => '10', 'quemAplica' => 'ambos', 'ativo' => true])->assertSessionHasNoErrors();
        $cupom = Cupom::query()->where('codigo', 'LOG10')->firstOrFail();
        $this->actingAs($this->gerente)->delete("/painel/cupons/{$cupom->id}")->assertSessionHasNoErrors();

        $acoes = AtividadeEquipe::query()->where('usuarioId', $this->gerente->id)->orderBy('id')->get(['tipo', 'descricao']);
        $this->assertSame(['estoque_ajustado', 'produto_editado', 'cupom_criado', 'cupom_apagado'], $acoes->pluck('tipo')->map(fn ($t) => $t->value)->all());
        $this->assertSame("{$p->referencia} · tam. M: 3 → 5 (entrada) · Reposição", $acoes[0]->descricao);
        $this->assertSame('LOG10 · 10% de desconto', $acoes[2]->descricao);
    }

    public function test_quem_salva_por_cima_de_uma_versao_mais_nova_e_avisado(): void
    {
        ['produto' => $p] = $this->produtoDeTeste(['M' => 3], 100, 40);
        $versao = $p->fresh()->atualizadoEm->format('Y-m-d H:i:s.v');
        $this->travel(2)->seconds();
        $this->actingAs($this->gestora)->put("/painel/produtos/{$p->id}", $this->dadosProduto($p, ['versao' => $versao, 'preco' => '90', 'custo' => '40']))->assertSessionHasNoErrors();
        $this->actingAs($this->gerente)->put("/painel/produtos/{$p->id}", $this->dadosProduto($p, ['versao' => $versao, 'preco' => '70']))
            ->assertSessionHasErrors(['erro' => 'Alguém salvou este produto enquanto você editava. Recarregue a página para ver as mudanças e faça as suas de novo.']);
        $this->assertSame(90.0, (float) $p->fresh()->preco);
        $nova = $p->fresh()->atualizadoEm->format('Y-m-d H:i:s.v');
        $this->actingAs($this->gerente)->get("/painel/produtos/{$p->id}")->assertInertia(fn (AssertableInertia $x) => $x->where('produto.versao', $nova));
        $this->actingAs($this->gerente)->put("/painel/produtos/{$p->id}", $this->dadosProduto($p, ['versao' => $nova, 'preco' => '70']))->assertSessionHasNoErrors();
    }

    public function test_condicional_do_gerente_fica_na_carteira_dele_e_sem_limite_de_desconto(): void
    {
        ['produto' => $p] = $this->produtoDeTeste(['M' => 2], 100);
        $dele = Cliente::query()->create(['vendedorId' => $this->gerente->id, 'nome' => 'Cliente do Gil', 'telefone' => '(49) 99111-2233']);
        $condicional = fn (Cliente $c, User $quem, ?float $oferta = null) => $this->actingAs($quem)->postJson('/painel/condicional', ['clienteId' => $c->id, 'titulo' => 'Novidades', 'enviar' => false, 'itens' => [['produtoId' => $p->id, 'precoOferta' => $oferta]]])->json();

        // Cliente de outra carteira: não pode. Da própria, com 30% de desconto (o limite da vendedora é 10%): pode.
        $this->assertSame('Escolha a cliente.', $condicional($this->cliente, $this->gerente)['erro']);
        $r = $condicional($dele, $this->gerente, 70);
        $this->assertTrue($r['ok']);
        $this->assertSame($this->gerente->id, Sugestao::query()->find($r['id'])->vendedorId);

        // Na lista, só os condicionais dele.
        $condicional($this->cliente, $this->vendedora);
        $this->actingAs($this->gerente)->get('/painel/condicional')->assertInertia(fn (AssertableInertia $x) => $x->where('lista', fn ($l) => collect($l)->pluck('id')->all() === [$r['id']]));
    }
}
