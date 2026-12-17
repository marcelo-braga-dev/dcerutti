<?php

namespace Tests\Feature;

use App\Enums\MotivoEstoque;
use App\Models\Alteracao;
use App\Models\Cupom;
use App\Models\Custo;
use App\Models\Marca;
use App\Models\Produto;
use App\Models\User;
use App\Models\Variante;
use App\Services\Config;
use App\Services\Importacao\ArquivosDaImportacao;
use App\Services\Importacao\Importacoes;
use App\Support\EscritorXlsx;
use App\Support\OpcoesImportacao;
use App\Support\PlanilhaEstoque;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

class HistoricoTest extends TestCase
{
    use MundoDeTeste, RefreshDatabase;

    private User $gerente;

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarMundo();
        $this->gerente = User::factory()->gerente()->create();
    }

    /** @return list<string> */
    private function campos(string $area): array
    {
        return Alteracao::query()->where('area', $area)->orderBy('id')->get()->flatMap(fn ($a) => array_map(fn ($c) => "{$c['campo']}: {$c['de']} → {$c['para']}", $a->campos))->all();
    }

    private function salvarProduto(User $u, Produto $p, array $muda): void
    {
        $this->actingAs($u)->put("/painel/produtos/{$p->id}", [
            'referencia' => $p->referencia, 'nome' => $p->nome, 'marcaId' => $p->marcaId, 'categoriaId' => $p->categoriaId, 'genero' => 'unissex', 'preco' => '100,00', 'ativo' => true, ...$muda,
        ])->assertSessionHasNoErrors();
    }

    public function test_editar_a_peca_registra_so_o_que_mudou_com_antes_e_depois(): void
    {
        ['produto' => $p] = $this->produtoDeTeste();
        $p->update(['preco' => 100, 'precoCheio' => 100, 'genero' => 'unissex', 'ativo' => true]);
        $this->salvarProduto($this->gestora, $p->fresh(), []);
        Alteracao::query()->delete();

        $this->salvarProduto($this->gestora, $p->fresh(), []);
        $this->assertSame(0, Alteracao::query()->count(), 'salvar sem mudar nada não registra');

        $this->salvarProduto($this->gestora, $p->fresh(), ['nome' => 'Nome novo', 'preco' => '80,00', 'precoCheio' => '100,00', 'custo' => '40,00']);
        $this->assertSame(["Nome: {$p->nome} → Nome novo"], $this->campos('produto'));
        $preco = Alteracao::query()->where('area', 'preco')->sole();
        $this->assertSame([$p->id, $this->gestora->id, $this->gestora->name], [$preco->produtoId, $preco->usuarioId, $preco->quem]);
        $this->assertEquals([['campo' => 'Preço de venda', 'de' => 'R$ 100,00', 'para' => 'R$ 80,00', 'variacao' => -20]], array_map(fn ($c) => [...$c, 'de' => str_replace("\u{a0}", ' ', $c['de']), 'para' => str_replace("\u{a0}", ' ', $c['para'])], $preco->campos));
        $this->assertCount(1, $this->campos('custo'));
        Custo::query()->find($p->id)->update(['valor' => 50]);
        $this->assertEquals(25, Alteracao::query()->where('area', 'custo')->latest('id')->first()->campos[0]['variacao']);

        $this->salvarProduto($this->gestora, $p->fresh(), ['nome' => 'Nome novo', 'preco' => '80,00', 'precoCheio' => '100,00', 'custo' => '']);
        $this->assertSame(['criado', 'editado', 'apagado'], Alteracao::query()->where('area', 'custo')->orderBy('id')->pluck('acao')->all());
        $this->assertNull(Custo::query()->find($p->id));
    }

    public function test_o_historico_continua_depois_de_excluir_a_peca(): void
    {
        ['produto' => $p] = $this->produtoDeTeste();
        $this->actingAs($this->gestora)->delete("/painel/produtos/{$p->id}")->assertSessionHasNoErrors();
        $this->actingAs($this->gestora)->get("/painel/historico?area=produto&produto={$p->id}")->assertInertia(fn (AssertableInertia $t) => $t
            ->where('linhas.0.acao', 'apagado')->where('linhas.0.produtoId', null)->where('linhas.0.titulo', "{$p->referencia} · {$p->nome}"));
    }

    public function test_estoque_promocao_marca_e_cupom_entram_no_historico(): void
    {
        ['produto' => $p] = $this->produtoDeTeste();
        $p->update(['preco' => 100, 'precoCheio' => 100, 'ativo' => true]);
        $v = Variante::query()->where('produtoId', $p->id)->firstOrFail();
        $nova = Marca::query()->create(['slug' => 'nova', 'nome' => 'Nova']);
        Alteracao::query()->delete();

        $this->actingAs($this->gerente)->post("/painel/produtos/{$p->id}/estoque", ['varianteId' => $v->id, 'tipo' => MotivoEstoque::Entrada->value, 'quantidade' => 3]);
        $this->assertSame(["Estoque (tam. {$v->tamanho}): {$v->estoque} → ".($v->estoque + 3)], $this->campos('estoque'));

        $this->actingAs($this->gerente)->post('/painel/promocoes', ['tipo' => 'promocao', 'nome' => 'Liquida', 'percentual' => 10])->assertSessionHasNoErrors();
        $this->assertSame('Promoção Liquida', Alteracao::query()->where('area', 'preco')->sole()->detalhe);
        $this->assertContains('Situação: Agendada → Ativa', $this->campos('promocao'));

        $this->actingAs($this->gestora)->post("/painel/marcas/{$p->marcaId}/juntar", ['destinoId' => $nova->id]);
        $antiga = $p->marca()->value('nome');
        $this->actingAs($this->gestora)->put("/painel/marcas/{$nova->id}", ['nome' => 'Nova 2'])->assertSessionHasNoErrors();
        $this->assertContains('Nome: Nova → Nova 2', $this->campos('classificacao'));
        $this->assertNotNull($antiga);

        $cupom = Cupom::query()->create(['codigo' => 'TESTE10', 'tipo' => 'percentual', 'valor' => 10, 'inicioEm' => now()]);
        $this->actingAs($this->gerente)->post("/painel/cupons/{$cupom->id}/ativo", ['ativo' => false]);
        $this->assertContains('Valor:  → 10%', $this->campos('cupom'));
    }

    public function test_a_planilha_registra_peca_nova_preco_e_estoque_com_a_origem(): void
    {
        $importar = function (int $estoque, float $preco): void {
            $arquivo = EscritorXlsx::gerar([['nome' => 'Estoque', 'linhas' => [PlanilhaEstoque::COLUNAS, ['Loja X', '1', '0201', '', 'CALCA JEANS RETA', '40', '', '', $estoque, 0, 0, $preco]]]]);
            $registro = app(Importacoes::class)->receber($arquivo, 'estoque.xlsx', new OpcoesImportacao, $this->gestora->id)['registro'];
            $this->assertArrayNotHasKey('erro', app(Importacoes::class)->confirmar($registro, true, false, $this->gestora->id));
            unlink(ArquivosDaImportacao::pasta()."/{$registro->arquivo}");
        };
        $this->actingAs($this->gestora);
        $importar(1, 100.0);
        $this->assertSame('criado', Alteracao::query()->where('area', 'produto')->where('detalhe', 'Planilha estoque.xlsx')->sole()->acao);

        Alteracao::query()->delete();
        $importar(4, 120.0);
        $this->assertSame(['Estoque (tam. 40): 1 → 4'], $this->campos('estoque'));
        $this->assertSame(['Preço de venda', 'Preço cheio'], array_column(Alteracao::query()->where('area', 'preco')->where('detalhe', 'Planilha estoque.xlsx')->sole()->campos, 'campo'));
    }

    public function test_configuracoes_registram_a_mudanca_sem_mostrar_a_chave_secreta(): void
    {
        $this->actingAs($this->gestora);
        $c = app(Config::class);
        $c->salvar(['frete' => ['valor' => 15, 'gratisAcima' => 300]]);
        Alteracao::query()->delete();
        $c->salvar(['frete' => ['valor' => 20, 'gratisAcima' => 300], 'loginGoogle' => [...$c->get('loginGoogle'), 'segredo' => 'abc-muito-secreto'], 'parcelas' => $c->get('parcelas')]);
        $this->assertSame(['Valor: R$ 15,00 → R$ 20,00', 'Chave secreta:  → (oculta)'], array_map(fn ($x) => str_replace("\u{a0}", ' ', $x), $this->campos('config')));
        $this->assertStringNotContainsString('muito-secreto', (string) Alteracao::query()->get()->toJson());
    }

    public function test_gerente_nao_ve_custo_nem_configuracoes_e_vendedora_nao_entra(): void
    {
        ['produto' => $p] = $this->produtoDeTeste();
        $this->actingAs($this->gestora);
        Alteracao::query()->delete();
        Custo::query()->updateOrCreate(['produtoId' => $p->id], ['valor' => 12]);
        app(Config::class)->salvar(['parcelas' => 5]);

        $this->actingAs($this->vendedora)->get('/painel/historico')->assertRedirect();
        $this->actingAs($this->gestora)->get('/painel/historico?area=custo')->assertInertia(fn (AssertableInertia $t) => $t->where('total', 1)->has('areas', 8));
        foreach (['', '?area=custo', '?area=config'] as $q) {
            $this->actingAs($this->gerente)->get("/painel/historico{$q}")->assertInertia(fn (AssertableInertia $t) => $t->has('areas', 6)
                ->where('linhas', fn ($l) => collect($l)->pluck('area')->intersect(['custo', 'config'])->isEmpty()));
        }
    }

    public function test_filtra_por_busca_pessoa_e_periodo(): void
    {
        ['produto' => $p] = $this->produtoDeTeste();
        Alteracao::query()->delete();
        $this->salvarProduto($this->gerente, $p->fresh(), ['nome' => 'Peça do filtro']);
        $total = fn (string $q) => $this->actingAs($this->gestora)->get("/painel/historico?{$q}")->viewData('page')['props']['total'];
        $n = Alteracao::query()->count();
        $this->assertGreaterThan(0, $n);
        $this->assertSame($n, $total('q='.$p->referencia));
        $this->assertSame(0, $total('q=naoexiste'));
        $this->assertSame($n, $total("pessoa={$this->gerente->id}"));
        $this->assertSame(0, $total("pessoa={$this->gestora->id}"));
        Alteracao::query()->update(['criadoEm' => now()->subMonths(2)]);
        $this->assertSame(0, $total(''));
        $this->assertSame($n, $total('periodo=tudo'));
    }
}
