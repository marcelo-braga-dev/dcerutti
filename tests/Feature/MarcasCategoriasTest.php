<?php

namespace Tests\Feature;

use App\Models\AtividadeEquipe;
use App\Models\Categoria;
use App\Models\Cupom;
use App\Models\CupomMarca;
use App\Models\Marca;
use App\Models\User;
use App\Services\Catalogo;
use App\Services\Classificacoes;
use App\Services\Config;
use App\Services\Importacao\Planejador;
use App\Services\Importacao\PlanoPorCodigo;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

class MarcasCategoriasTest extends TestCase
{
    use MundoDeTeste, RefreshDatabase;

    private User $gerente;

    private Marca $marca;

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarMundo();
        $this->gerente = User::factory()->gerente()->create();
        $this->marca = Marca::query()->create(['slug' => 'g-l-leal', 'nome' => 'G L Leal']);
    }

    private function regras(): array
    {
        return array_column((array) app(Config::class)->get('fornecedores'), 'marca');
    }

    public function test_gerente_cria_e_renomeia_sem_mudar_o_link_e_a_importacao_acompanha(): void
    {
        app(Config::class)->salvar(['fornecedores' => ['G L LEAL LTDA' => ['marca' => 'G L Leal', 'ignorar' => false], 'CIA HERING' => ['marca' => 'Hering', 'ignorar' => false]]]);
        $this->actingAs($this->gerente)->post('/painel/marcas', ['nome' => '  Nova   Marca ', 'noMenu' => true])->assertSessionHasNoErrors();
        $this->assertTrue(Marca::query()->where(['nome' => 'Nova Marca', 'slug' => 'nova-marca'])->firstOrFail()->noMenu);

        $this->actingAs($this->gerente)->put("/painel/marcas/{$this->marca->id}", ['nome' => 'Leal'])->assertSessionHasNoErrors();
        $this->assertSame(['Leal', 'g-l-leal'], [$this->marca->fresh()->nome, $this->marca->fresh()->slug]);
        $this->assertSame(['Leal', 'Hering'], $this->regras());
        $this->assertSame('G L Leal → Leal', AtividadeEquipe::query()->where('tipo', 'marca_editada')->value('descricao'));

        $this->actingAs($this->gerente)->put("/painel/marcas/{$this->marca->id}", ['nome' => 'NOVA MARCA'])->assertSessionHasErrors(['erro' => 'Já existe Nova Marca.']);
        $this->actingAs($this->gerente)->post('/painel/marcas', ['nome' => ''])->assertSessionHasErrors('nome');
    }

    public function test_escolher_a_marca_muda_o_menu_da_loja(): void
    {
        $this->produtoDeTeste();
        $hering = Marca::query()->where('slug', 'hering')->firstOrFail();
        foreach ([[true, 1], [false, 0]] as [$noMenu, $total]) {
            $this->actingAs($this->gerente)->post("/painel/marcas/{$hering->id}/menu", ['noMenu' => $noMenu])->assertSessionHasNoErrors();
            $this->actingAs($this->gestora)->get('/catalogo')->assertInertia(fn (AssertableInertia $p) => $p->has('loja.menu.marcas', $total));
        }
    }

    public function test_juntar_leva_pecas_cupons_e_regras_da_importacao(): void
    {
        ['produto' => $produto] = $this->produtoDeTeste();
        $produto->update(['marcaId' => $this->marca->id]);
        app(Catalogo::class)->invalidar();
        $hering = Marca::query()->where('slug', 'hering')->firstOrFail();
        app(Config::class)->salvar(['fornecedores' => ['G L LEAL LTDA' => ['marca' => 'G L Leal', 'ignorar' => false]]]);
        $cupom = $this->cupomDaMarca();

        $this->actingAs($this->gestora)->post("/painel/marcas/{$this->marca->id}/juntar", ['destinoId' => $this->marca->id])->assertSessionHasErrors('erro');
        $this->actingAs($this->gestora)->post("/painel/marcas/{$this->marca->id}/juntar", ['destinoId' => $hering->id])->assertSessionHasNoErrors();

        $this->assertNull($this->marca->fresh());
        $this->assertSame($hering->id, $produto->fresh()->marcaId);
        $this->assertSame([$hering->id], CupomMarca::query()->where('cupomId', $cupom->id)->pluck('marcaId')->all());
        $this->assertSame(['Hering'], $this->regras());
        $this->assertSame('Hering', app(Catalogo::class)->lista()[0]['marca']);
    }

    public function test_apagar_marca_passa_as_pecas_para_a_nao_informada_menos_se_houver_cupom(): void
    {
        ['produto' => $produto] = $this->produtoDeTeste();
        $produto->update(['marcaId' => $this->marca->id]);
        app(Config::class)->salvar(['fornecedores' => ['G L LEAL LTDA' => ['marca' => 'G L Leal', 'ignorar' => false]]]);
        $cupom = $this->cupomDaMarca();
        $apagar = fn () => $this->actingAs($this->gestora)->delete("/painel/marcas/{$this->marca->id}");

        $apagar()->assertSessionHasErrors('erro');
        $this->assertSame($this->marca->id, $produto->fresh()->marcaId);
        $cupom->delete();
        $apagar()->assertSessionHasNoErrors();
        $this->assertNull($this->marca->fresh());
        $this->assertSame(Marca::naoInformada()->id, $produto->fresh()->marcaId);
        $this->assertSame(['Marca não informada'], $this->regras(), 'a próxima planilha não recria a marca');
    }

    public function test_categoria_com_pecas_nao_e_apagada(): void
    {
        ['produto' => $produto] = $this->produtoDeTeste();
        $this->actingAs($this->gestora)->delete("/painel/categorias/{$produto->categoriaId}")->assertSessionHasErrors('erro');
        $vazia = Categoria::query()->create(['nome' => 'Luvas', 'slug' => 'luvas']);
        $this->actingAs($this->gestora)->delete("/painel/categorias/{$vazia->id}")->assertSessionHasNoErrors();
        $this->assertNull($vazia->fresh());
        $this->assertNotNull($produto->fresh()->categoria);
    }

    public function test_marca_que_a_importacao_usa_no_codigo_nao_muda_nem_sai(): void
    {
        $hering = Marca::query()->firstOrCreate(['slug' => 'hering'], ['nome' => 'Hering']);
        $this->actingAs($this->gestora)->put("/painel/marcas/{$hering->id}", ['nome' => 'Hering Store'])->assertSessionHasErrors('erro');
        $this->actingAs($this->gestora)->post("/painel/marcas/{$hering->id}/juntar", ['destinoId' => $this->marca->id])->assertSessionHasErrors('erro');
        $this->actingAs($this->gestora)->delete("/painel/marcas/{$hering->id}")->assertSessionHasErrors('erro');
        $this->assertSame('Hering', $hering->fresh()->nome);
    }

    public function test_vendedora_nao_entra_e_gerente_nao_junta_nem_apaga(): void
    {
        $this->actingAs($this->vendedora)->get('/painel/marcas-e-categorias')->assertRedirect('/painel');
        $this->actingAs($this->gerente)->get('/painel/marcas-e-categorias')->assertOk()->assertInertia(fn (AssertableInertia $p) => $p->component('Painel/MarcasCategorias')->where('marcas.0.nome', 'G L Leal'));
        $this->actingAs($this->gerente)->deleteJson("/painel/marcas/{$this->marca->id}")->assertForbidden();
        $this->actingAs($this->gerente)->postJson("/painel/marcas/{$this->marca->id}/juntar", ['destinoId' => 1])->assertForbidden();
        $this->assertNotNull($this->marca->fresh());
    }

    public function test_produtos_filtram_pela_marca(): void
    {
        $this->produtoDeTeste();
        ['produto' => $produto, 'ref' => $ref] = $this->produtoDeTeste();
        $produto->update(['marcaId' => $this->marca->id]);
        $this->actingAs($this->gerente)->get("/painel/produtos?marca={$this->marca->id}")->assertInertia(fn (AssertableInertia $p) => $p
            ->where('total', 1)->where('produtos.0.referencia', $ref)->where('filtros.marca', ['id' => $this->marca->id, 'nome' => 'G L Leal']));
    }

    public function test_categoria_muda_de_nome_grupo_e_menu_na_loja(): void
    {
        ['produto' => $produto, 'ref' => $ref] = $this->produtoDeTeste();
        $produto->update(['genero' => 'feminino']);
        app(Catalogo::class)->invalidar();
        $camisetas = Categoria::query()->where('slug', 'camisetas')->firstOrFail();
        $this->assertSame('cima', $camisetas->grupo?->value, 'categoria nova recebe o grupo sugerido pelo nome');

        $this->actingAs($this->gerente)->put("/painel/categorias/{$camisetas->id}", ['nome' => 'Blusinhas', 'grupo' => 'baixo'])->assertSessionHasNoErrors();
        $this->actingAs($this->gestora)->get('/catalogo')->assertInertia(fn (AssertableInertia $p) => $p
            ->where('loja.menu.feminino.grupos', [['rotulo' => 'Partes de baixo', 'itens' => [['rotulo' => 'Blusinhas', 'href' => '/catalogo?genero=feminino&categoria=camisetas']]]])
            ->where('contagens.categorias.0.grupo', 'Parte de baixo'));
        $this->get("/produto/{$ref}")->assertInertia(fn (AssertableInertia $p) => $p->where('grupo', 'Parte de baixo'));

        $this->actingAs($this->gerente)->put("/painel/categorias/{$camisetas->id}", ['nome' => 'Blusinhas', 'grupo' => 'qualquer'])->assertSessionHasErrors('grupo');
        $this->actingAs($this->gerente)->post("/painel/categorias/{$camisetas->id}/menu", ['noMenu' => false])->assertSessionHasNoErrors();
        $this->actingAs($this->gestora)->get('/catalogo')->assertInertia(fn (AssertableInertia $p) => $p->where('loja.menu.feminino.grupos', [])->has('contagens.categorias', 1));
    }

    public function test_a_planilha_segue_a_categoria_renomeada_e_a_juntada(): void
    {
        $calcas = Categoria::query()->create(['nome' => 'Calças', 'slug' => 'calcas']);
        $leggings = Categoria::query()->create(['nome' => 'Leggings', 'slug' => 'leggings']);
        $this->actingAs($this->gestora)->post("/painel/categorias/{$leggings->id}/juntar", ['destinoId' => $calcas->id])->assertSessionHasNoErrors();
        $this->actingAs($this->gestora)->put("/painel/categorias/{$calcas->id}", ['nome' => 'Jeans e calças', 'grupo' => 'baixo'])->assertSessionHasNoErrors();
        $this->assertEquals(['leggings' => 'Jeans e calças', 'calcas' => 'Jeans e calças'], app(Classificacoes::class)->nomesDaPlanilha());

        $this->assertSame('Jeans e calças', $this->categoriaDaCalcaImportada());

        // O nome volta a existir: a planilha usa a categoria nova.
        $this->actingAs($this->gestora)->post('/painel/categorias', ['nome' => 'Calças', 'grupo' => 'baixo'])->assertSessionHasNoErrors();
        $this->assertSame('Calças', $this->categoriaDaCalcaImportada());
    }

    public function test_peca_sem_marca_fica_na_nao_informada_e_a_loja_nao_mostra_esse_nome(): void
    {
        ['produto' => $produto, 'ref' => $ref] = $this->produtoDeTeste();
        $this->actingAs($this->gerente)->put("/painel/produtos/{$produto->id}", [
            'referencia' => $ref, 'nome' => $produto->nome, 'marcaId' => '', 'categoriaId' => $produto->categoriaId, 'genero' => 'unissex', 'preco' => '100,00', 'ativo' => true,
        ])->assertSessionHasNoErrors();
        $semMarca = Marca::naoInformada();
        $this->assertSame($semMarca->id, $produto->fresh()->marcaId);

        $this->actingAs($this->gerente)->get("/painel/produtos/{$produto->id}")->assertInertia(fn (AssertableInertia $p) => $p->where('produto.marcaId', null));
        $this->actingAs($this->gestora)->get('/catalogo')->assertInertia(fn (AssertableInertia $p) => $p->where('produtos.0.marca', '')->where('contagens.marcas', []));

        $this->actingAs($this->gestora)->post("/painel/marcas/{$semMarca->id}/menu", ['noMenu' => true])->assertSessionHasErrors('erro');
        $this->actingAs($this->gestora)->put("/painel/marcas/{$semMarca->id}", ['nome' => 'Outra'])->assertSessionHasErrors('erro');
        $this->actingAs($this->gestora)->post("/painel/marcas/{$this->marca->id}/juntar", ['destinoId' => $semMarca->id])->assertSessionHasNoErrors();
    }

    private function categoriaDaCalcaImportada(): string
    {
        $linhas = [[
            'linha' => 2, 'fornecedor' => 'Loja X', 'codigo' => '1', 'referencia' => '0201', 'codigoBarras' => '', 'descricao' => 'CALCA JEANS RETA', 'tamanho' => '40',
            'codigoCor' => '', 'corVisual' => '', 'estoque' => 1, 'condicional' => 0, 'reservadoEc' => 0, 'preco' => 100.0,
        ]];

        return app(PlanoPorCodigo::class)->planejar($linhas, Planejador::regras($linhas, []))['produtosNovos'][0]['categoria'];
    }

    private function cupomDaMarca(): Cupom
    {
        $cupom = Cupom::query()->create(['codigo' => 'SOLEAL', 'tipo' => 'valor', 'valor' => 5, 'quemAplica' => 'ambos', 'origem' => 'manual', 'ativo' => true, 'inicioEm' => now()]);
        CupomMarca::query()->insert(['cupomId' => $cupom->id, 'marcaId' => $this->marca->id]);

        return $cupom;
    }
}
