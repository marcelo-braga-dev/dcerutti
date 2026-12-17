<?php

namespace Tests\Feature;

use App\Enums\SituacaoImportacao;
use App\Models\ImportacaoEstoque as Registro;
use App\Models\Marca;
use App\Models\MarcaPlanilha;
use App\Models\MovimentoEstoque;
use App\Models\Produto;
use App\Models\User;
use App\Models\Variante;
use App\Services\Config;
use App\Services\Importacao\ArquivosDaImportacao;
use App\Services\Importacao\Importacoes;
use App\Support\EscritorXlsx;
use App\Support\PlanilhaEstoque as P;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

/** Modos da importação de estoque, proteções, desfazer e planilhas para baixar (docs/25). */
class ImportacaoEstoqueTest extends TestCase
{
    use MundoDeTeste, RefreshDatabase;

    /** @var list<string> */
    private array $guardadasAntes;

    protected function setUp(): void
    {
        parent::setUp();
        $this->guardadasAntes = glob(ArquivosDaImportacao::pasta().'/*') ?: [];
        $this->criarMundo();
        $this->withoutDefer();
        $this->actingAs($this->gestora);
    }

    protected function tearDown(): void
    {
        array_map(unlink(...), array_diff(glob(ArquivosDaImportacao::pasta().'/*') ?: [], $this->guardadasAntes));
        parent::tearDown();
    }

    /** Peça com fornecedor e cor. @return array{produto: Produto, v: array<string, int>, ref: string} */
    private function peca(string $fornecedor, array $estoque, float $preco = 100): array
    {
        $p = $this->produtoDeTeste($estoque, $preco);
        $p['produto']->update(['fornecedor' => $fornecedor, 'cor' => 'Preto']);

        return $p;
    }

    private function codigo(int $varianteId): string
    {
        return (string) $this->variante($varianteId)->codigoInterno;
    }

    private function linha(string $fornecedor, string $codigo, string $ref, string $tamanho, ?int $estoque, ?float $preco = 100): array
    {
        return [$fornecedor, $codigo, $ref, '', 'CAMISETA MM MASC', $tamanho, 'PRETO', 'PRETO', $estoque, 0, 0, $preco];
    }

    private function enviar(array $linhas, string $modo = 'atualizacao', array $colunas = P::COLUNAS): TestResponse
    {
        $arquivo = EscritorXlsx::gerar([['nome' => 'Estoque', 'linhas' => [$colunas, ...$linhas]]]);

        return $this->post('/painel/produtos/importar', ['arquivo' => new UploadedFile($arquivo, 'parcial.xlsx', null, null, true), 'modo' => $modo]);
    }

    /** Como a tela: refaz a prévia com as escolhas e grava o que ela mostrou. */
    private function confirmar(TestResponse $envio, string $modo = 'atualizacao', array $extra = [], bool $ciente = true): array
    {
        $caminho = "/painel/produtos/importar/{$envio->json('id')}";
        $previa = $this->postJson("{$caminho}/previa", ['modo' => $modo, ...$extra])->assertOk()->json();

        return $previa['ok'] ? $this->postJson("{$caminho}/confirmar", ['assinatura' => $previa['resumo']['assinatura'], 'ciente' => $ciente])->assertOk()->json() : $previa;
    }

    private function estoque(int ...$ids): array
    {
        return array_map(fn ($id) => $this->variante($id)->estoque, $ids);
    }

    public function test_atualizacao_so_muda_o_que_esta_na_planilha(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5, 'G' => 4]);
        $b = $this->peca('LOJA X', ['M' => 3]);
        $envio = $this->enviar([$this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', 9)])->assertOk();
        $this->assertSame([], $envio->json('resumo.exige'));
        $this->assertSame(['pecas' => 12, 'naPlanilha' => 5, 'produtosFora' => 1, 'pecasFora' => 7], $envio->json('resumo.cobertura'));
        $this->assertTrue($this->confirmar($envio)['ok']);
        $this->assertSame([9, 4, 3], $this->estoque($a['v']['M'], $a['v']['G'], $b['v']['M']));
        $this->assertSame(2, Produto::query()->where('ativo', true)->count());
    }

    public function test_atualizacao_nao_desativa_a_peca_que_zerou(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $this->confirmar($this->enviar([$this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', 0)]));
        $this->assertSame([0], $this->estoque($a['v']['M']));
        $this->assertTrue($a['produto']->fresh()->ativo);
    }

    public function test_corrigir_fornecedores_zera_so_os_que_estao_na_planilha_e_pede_ciencia(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5, 'G' => 4]);
        $b = $this->peca('LOJA X', ['M' => 3]);
        $c = $this->peca('LOJA Y', ['M' => 2]);
        $envio = $this->enviar([$this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', 5)], 'fornecedores');
        $this->assertSame([['sai'], 1, 2, 7], [$envio->json('resumo.exige'), $envio->json('resumo.contagens.desativados'), $envio->json('resumo.contagens.zerados'), $envio->json('resumo.contagens.pecasZeradas')]);

        $this->assertFalse($this->confirmar($envio, 'fornecedores', ciente: false)['ok']);
        $this->assertSame([5, 4, 3, 2], $this->estoque($a['v']['M'], $a['v']['G'], $b['v']['M'], $c['v']['M']));

        $this->assertTrue($this->confirmar($envio, 'fornecedores')['ok']);
        $this->assertSame([5, 0, 0, 2], $this->estoque($a['v']['M'], $a['v']['G'], $b['v']['M'], $c['v']['M']));
        $this->assertSame([true, false, true], [$a['produto']->fresh()->ativo, $b['produto']->fresh()->ativo, $c['produto']->fresh()->ativo]);
    }

    public function test_corrigir_tudo_poupa_o_fornecedor_ignorado(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $b = $this->peca('LOJA Y', ['M' => 3]);
        $ignorada = $this->peca('LOJA Z', ['M' => 2]);
        app(Config::class)->salvar(['fornecedores' => ['LOJA Z' => ['marca' => 'Z', 'ignorar' => true]]]);
        $envio = $this->enviar([$this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', 5)], 'completa');
        $this->confirmar($envio, 'completa');
        $this->assertSame([5, 0, 2], $this->estoque($a['v']['M'], $b['v']['M'], $ignorada['v']['M']));
        $this->assertTrue($ignorada['produto']->fresh()->ativo);
    }

    public function test_corrigir_exige_as_colunas_e_nao_zera_linha_sem_preco(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $codigo = $this->codigo($a['v']['M']);
        $this->enviar([[$codigo, 150]], 'completa', ['Código', 'Preço Venda'])->assertStatus(400);
        $envio = $this->enviar([[$codigo, 7]], 'completa', ['Código', 'Estoque']);
        $this->assertSame([], $envio->json('resumo.exige'));
        $this->confirmar($envio, 'completa');
        $this->assertSame([7], $this->estoque($a['v']['M']));
        $this->assertSame(100.0, (float) $a['produto']->fresh()->preco);
    }

    public function test_planilha_so_de_preco_nao_mexe_no_estoque_e_as_opcoes_valem(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $codigo = $this->codigo($a['v']['M']);
        $this->confirmar($this->enviar([[$codigo, '150,50']], 'atualizacao', ['Código', 'Preço Venda']));
        $this->assertSame([5], $this->estoque($a['v']['M']));
        $this->assertSame(150.5, (float) $a['produto']->fresh()->precoCheio);

        $envio = $this->enviar([$this->linha('LOJA X', $codigo, $a['ref'], 'M', 8, 200), $this->linha('LOJA X', 'NOVO1', 'OUTRA', 'M', 1)]);
        $this->confirmar($envio, 'atualizacao', ['opcoes' => ['estoque' => true, 'precos' => false, 'novos' => false]]);
        $this->assertSame([8], $this->estoque($a['v']['M']));
        $this->assertSame(150.5, (float) $a['produto']->fresh()->precoCheio);
        $this->assertSame(1, Produto::query()->count());
    }

    public function test_tamanho_novo_sozinho_entra_no_produto_que_ja_existe(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $envio = $this->enviar([$this->linha('LOJA X', 'NOVO-G', $a['ref'], 'G', 3), $this->linha('LOJA X', 'OUTRO-M', $a['ref'], 'M', 9)]);
        $this->assertSame([0, 1, 1], [$envio->json('resumo.contagens.produtosNovos'), $envio->json('resumo.contagens.tamanhosNovos'), $envio->json('resumo.contagens.avisos')]);
        $this->confirmar($envio);
        $this->assertSame(['M' => 5, 'G' => 3], Variante::query()->where('produtoId', $a['produto']->id)->orderBy('id')->pluck('estoque', 'tamanho')->all());
    }

    public function test_referencia_que_termina_com_a_letra_do_tamanho_nao_duplica_o_produto(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $a['produto']->update(['referencia' => '5023G']);
        $sozinha = $this->enviar([$this->linha('LOJA X', 'NOVO-G', '5023G', 'G', 3)]);
        $this->assertSame([0, 1], [$sozinha->json('resumo.contagens.produtosNovos'), $sozinha->json('resumo.contagens.tamanhosNovos')]);
        $comOutra = $this->enviar([$this->linha('LOJA X', $this->codigo($a['v']['M']), '5023G', 'M', 5), $this->linha('LOJA X', 'NOVO-G', '5023G', 'G', 3)]);
        $this->assertSame([0, 1], [$comOutra->json('resumo.contagens.produtosNovos'), $comOutra->json('resumo.contagens.tamanhosNovos')]);
    }

    public function test_desfazer_volta_tudo_sem_perder_a_venda_feita_depois(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $b = $this->peca('LOJA X', ['M' => 3]);
        $envio = $this->enviar([$this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', 9, 120), $this->linha('LOJA X', 'N1', 'NOVA', 'M', 2)], 'completa');
        $id = $this->confirmar($envio, 'completa')['importacaoId'];
        Variante::query()->whereKey($a['v']['M'])->decrement('estoque', 2);

        $this->assertTrue($this->postJson("/painel/produtos/importar/{$id}/desfazer")->json('ok'));
        $this->assertSame([3, 3], $this->estoque($a['v']['M'], $b['v']['M']));
        $this->assertSame([100.0, 100.0], [(float) $a['produto']->fresh()->preco, (float) $a['produto']->fresh()->precoCheio]);
        $this->assertTrue($b['produto']->fresh()->ativo);
        $nova = Variante::query()->where('codigoInterno', 'N1')->sole();
        $this->assertSame([0, false], [$nova->estoque, $nova->produto->ativo]);
        $this->assertSame(3, (int) MovimentoEstoque::query()->where('varianteId', $b['v']['M'])->sum('delta'));
        $this->assertNotNull(Registro::query()->find($id)->desfeitaEm);
        $this->assertFalse($this->postJson("/painel/produtos/importar/{$id}/desfazer")->json('ok'));
    }

    public function test_so_a_ultima_importacao_pode_ser_desfeita_e_preco_mudado_depois_fica(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $linha = fn (int $q, float $preco) => [$this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', $q, $preco)];
        $primeira = $this->confirmar($this->enviar($linha(6, 110)))['importacaoId'];
        $this->travel(1)->minutes();
        $segunda = $this->confirmar($this->enviar($linha(7, 120)))['importacaoId'];
        $this->assertFalse($this->postJson("/painel/produtos/importar/{$primeira}/desfazer")->json('ok'));
        $a['produto']->fresh()->update(['preco' => 99]);
        $this->assertTrue($this->postJson("/painel/produtos/importar/{$segunda}/desfazer")->json('ok'));
        $this->assertSame([99.0, 110.0, 6], [(float) $a['produto']->fresh()->preco, (float) $a['produto']->fresh()->precoCheio, $this->variante($a['v']['M'])->estoque]);
        $this->assertTrue($this->postJson("/painel/produtos/importar/{$primeira}/desfazer")->json('ok'));
        $this->assertSame([5], $this->estoque($a['v']['M']));
    }

    public function test_baixar_a_planilha_enviada_o_estoque_atual_e_o_modelo(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5, 'G' => 2], 59.9);
        $baixada = $this->get('/painel/produtos/importar/estoque-atual')->assertOk()->getFile()->getPathname();
        $envio = $this->post('/painel/produtos/importar', ['arquivo' => new UploadedFile($baixada, 'estoque.xlsx', null, null, true), 'modo' => 'completa'])->assertOk();
        $c = $envio->json('resumo.contagens');
        $this->assertSame(2, $envio->json('resumo.linhas'));
        $this->assertSame(0, array_sum($c), 'Importar de volta sem editar não muda nada.');

        $id = $this->confirmar($envio, 'completa')['importacaoId'];
        $this->get("/painel/produtos/importar/{$id}/arquivo")->assertOk()->assertDownload('estoque.xlsx');
        $this->get('/painel/produtos/importar')->assertInertia(fn (AssertableInertia $x) => $x->where('historico.0.temArquivo', true)->where('historico.0.modo', 'completa')->where('historico.0.podeDesfazer', true)->missing('historico.0.resumo'));
        $this->get("/painel/produtos/importar/{$id}")->assertInertia(fn (AssertableInertia $x) => $x->component('Painel/Produtos/Importacao')->where('importacao.resumo.linhas', 2));
        $this->get('/painel/produtos/importar/modelo')->assertOk()->assertDownload('modelo-de-estoque.xlsx');
        $this->get('/painel/produtos/importar/nao-existe/arquivo')->assertNotFound();

        $this->actingAs($this->vendedora);
        foreach (["{$id}/arquivo", $id, 'estoque-atual', 'modelo'] as $caminho) {
            $this->assertNotSame(200, $this->get("/painel/produtos/importar/{$caminho}")->status());
        }
        $this->postJson("/painel/produtos/importar/{$id}/desfazer")->assertForbidden();
    }

    public function test_gerente_baixa_so_a_planilha_que_enviou_porque_o_relatorio_traz_o_custo(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $linhas = [$this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', 6)];
        $doGestor = $this->confirmar($this->enviar($linhas))['importacaoId'];
        $this->actingAs(User::factory()->gerente()->create());
        $doGerente = $this->confirmar($this->enviar($linhas))['importacaoId'];

        $this->get("/painel/produtos/importar/{$doGestor}/arquivo")->assertForbidden();
        $this->get("/painel/produtos/importar/{$doGestor}")->assertInertia(fn (AssertableInertia $x) => $x->where('importacao.temArquivo', false));
        $this->get("/painel/produtos/importar/{$doGerente}/arquivo")->assertOk();
        $this->actingAs($this->gestora)->get("/painel/produtos/importar/{$doGerente}/arquivo")->assertOk();
    }

    public function test_linha_de_comando_nao_zera_sem_a_opcao(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $b = $this->peca('LOJA X', ['M' => 3]);
        $arquivo = EscritorXlsx::gerar([['nome' => 'Estoque', 'linhas' => [P::COLUNAS, $this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', 5)]]]);
        $this->artisan('estoque:importar', ['arquivo' => $arquivo, '--modo' => 'completa', '--confirmar' => true])->assertFailed();
        $this->assertSame([3], $this->estoque($b['v']['M']));
        $this->artisan('estoque:importar', ['arquivo' => $arquivo, '--modo' => 'errado'])->assertFailed();
        $this->artisan('estoque:importar', ['arquivo' => $arquivo, '--modo' => 'completa', '--confirmar' => true, '--zerar-o-que-falta' => true])->assertSuccessful();
        $this->assertSame([0], $this->estoque($b['v']['M']));
    }

    private const POR_REFERENCIA = ['Fornecedor', 'Marca', 'Coleção', 'Refer.', 'Descrição', 'Estoq.', 'Últ. Custo', 'Custo Médio', 'Preço Venda'];

    /** Linha do relatório por referência. */
    private function ref(string $fornecedor, string $marca, string $ref, float $custo, int $q = 1, float $preco = 100): array
    {
        return [$fornecedor, $marca, 'VERAO 2026', $ref, 'CALCA FEM', $q, $custo, $custo, $preco];
    }

    public function test_relatorio_por_referencia_corrige_custo_e_marca_sem_mexer_no_estoque(): void
    {
        $lee = Marca::query()->create(['nome' => 'Lee', 'slug' => 'garra-jeans']);
        $a = $this->peca('GARRA JEANS LTDA.', ['M' => 5]);
        $a['produto']->update(['marcaId' => $lee->id]);
        Variante::query()->whereKey($a['v']['M'])->update(['referenciaLoja' => '1010L']);
        $b = $this->peca('FABRICA B', ['M' => 2]);
        $b['produto']->update(['marcaId' => Marca::naoInformada()->id]);

        $envio = $this->enviar([
            $this->ref('GARRA JEANS LTDA', 'L', '1010L', 30, 1), $this->ref('GARRA JEANS LTDA', 'L', '1010L', 60, 2), $this->ref('FABRICA B', 'LUNARA', $b['ref'], 100),
            $this->ref('FABRICA B', 'NAO', 'NOVA1', 45, 3, 90),
        ], 'atualizacao', self::POR_REFERENCIA)->assertOk();
        $this->assertSame('cadastro', $envio->json('resumo.modo'));
        $this->assertFalse($envio->json('resumo.opcoes.precos'));
        $this->assertSame(['L' => ['Lee', 'site'], 'LUNARA' => ['Lunara', 'nova'], 'NAO' => [null, 'sem']], collect($envio->json('resumo.marcas'))->sortBy('nome')->mapWithKeys(fn ($m) => [$m['nome'] => [$m['marca'], $m['situacao']]])->all());

        $id = $this->confirmar($envio, 'cadastro', ['opcoes' => $envio->json('resumo.opcoes')])['importacaoId'];
        $this->assertSame([5, 2], $this->estoque($a['v']['M'], $b['v']['M']));
        $this->assertSame(50.0, (float) $a['produto']->custo()->value('valor'), 'média pesada pela quantidade');
        $this->assertSame('GARRA JEANS LTDA.', $a['produto']->fresh()->fornecedor);
        $this->assertSame('Lunara', $b['produto']->fresh()->marca->nome);
        $this->assertSame(40.0, (float) $b['produto']->custo()->value('valor'), 'custo igual ao preço não entra');
        $nova = Produto::query()->where('referencia', 'NOVA1')->sole();
        $this->assertSame([false, 0, 45.0], [$nova->ativo, $nova->variantes()->count(), (float) $nova->custo->valor]);
        $this->assertSame([$lee->id, null, true], [MarcaPlanilha::query()->where('chave', 'L')->value('marcaId'), MarcaPlanilha::query()->where('chave', 'NAO')->value('marcaId'), MarcaPlanilha::query()->where('chave', 'NAO')->sole()->semMarca]);

        $this->assertSame('Lunara', app(Config::class)->get('fornecedores')['FABRICA B']['marca'], 'a planilha por código não traz a marca');

        $this->assertTrue($this->postJson("/painel/produtos/importar/{$id}/desfazer")->json('ok'));
        $this->assertSame([40.0, true], [(float) $a['produto']->custo()->value('valor'), $b['produto']->fresh()->marca->ehNaoInformada()]);
    }

    public function test_o_cadastro_por_referencia_recebe_os_tamanhos_da_planilha_por_codigo(): void
    {
        $this->confirmar($this->enviar([$this->ref('FABRICA B', 'LUNARA', 'NOVA1', 45, 3, 90)], 'atualizacao', self::POR_REFERENCIA), 'cadastro');
        $cor = fn (string $codigo, string $cor, string $tam) => ['FABRICA B', $codigo, 'NOVA1', '', 'CALCA FEM', $tam, $cor, $cor, 2, 0, 0, 90];
        $envio = $this->enviar([$cor('C1', 'PRETO', 'M'), $cor('C2', 'PRETO', 'G'), $cor('C3', 'AZUL', 'M')]);
        $this->assertSame([1, 2], [$envio->json('resumo.contagens.produtosNovos'), $envio->json('resumo.contagens.tamanhosNovos')]);
        $this->confirmar($envio);
        $p = Produto::query()->where('referencia', 'NOVA1')->sole();
        $this->assertSame([true, 'Calça Feminina - Preto', 'Lunara', 2], [$p->ativo, $p->nome, $p->marca->nome, $p->variantes()->count()]);
        $this->assertSame('NOVA1', $p->variantes()->value('referenciaLoja'));
    }

    public function test_cor_nova_herda_a_marca_da_referencia(): void
    {
        $a = $this->peca('CIA. HERING.', ['M' => 1]);
        $a['produto']->update(['marcaId' => Marca::query()->create(['nome' => 'Hering Sports', 'slug' => 'hering-sports'])->id]);
        Variante::query()->whereKey($a['v']['M'])->update(['referenciaLoja' => 'SC0T']);
        $this->confirmar($this->enviar([['CIA. HERING', 'Z9', 'SC0T', '', 'CAMISETA MM MASC', 'M', 'N10SI', 'PRETO', 1, 0, 0, 99]]));
        $this->assertSame('Hering Sports', Variante::query()->where('codigoInterno', 'Z9')->sole()->produto->marca->nome);
    }

    public function test_marca_escolhida_fica_guardada_e_segue_a_marca_que_muda_de_nome(): void
    {
        $linhas = [$this->linha('LOJA X', 'N1', 'R1', 'M', 1)];
        $linhas[0][] = 'AREZZO';
        $envio = $this->enviar($linhas, 'atualizacao', [...P::COLUNAS, 'Marca']);
        $this->confirmar($envio, 'atualizacao', ['marcas' => ['AREZZO' => 'Sapatos']]);
        $marca = Marca::query()->where('nome', 'Sapatos')->sole();
        $this->assertSame($marca->id, Produto::query()->where('referencia', 'R1')->value('marcaId'));

        $this->put("/painel/marcas/{$marca->id}", ['nome' => 'Hering Calçados'])->assertSessionHasNoErrors();
        $linhas = [$this->linha('LOJA X', 'N2', 'R2', 'M', 1), $this->linha('LOJA X', 'N3', 'R3', 'M', 1)];
        [$linhas[0][], $linhas[1][]] = ['Arezzo', 'SAPATOS'];
        $marcas = collect($this->enviar($linhas, 'atualizacao', [...P::COLUNAS, 'Marca'])->json('resumo.marcas'));
        $this->assertSame(['Hering Calçados', 'Hering Calçados'], $marcas->pluck('marca')->all());
        $this->assertSame(['guardada', 'guardada'], $marcas->pluck('situacao')->all());

        $nome = MarcaPlanilha::query()->where('chave', 'AREZZO')->sole();
        $this->put("/painel/marcas-da-planilha/{$nome->id}", ['marcaId' => null])->assertSessionHasNoErrors();
        $this->assertTrue($nome->fresh()->semMarca);
        $this->put("/painel/marcas-da-planilha/{$nome->id}", ['marcaId' => 999999])->assertSessionHasErrors('marcaId');
        $this->actingAs($this->vendedora)->putJson("/painel/marcas-da-planilha/{$nome->id}", ['marcaId' => $marca->id])->assertForbidden();
    }

    public function test_so_o_gestor_importa_e_ve_os_custos(): void
    {
        $linhas = [$this->ref('FABRICA B', 'LUNARA', 'NOVA1', 45, 3, 90)];
        $id = $this->confirmar($this->enviar($linhas, 'atualizacao', self::POR_REFERENCIA), 'cadastro')['importacaoId'];
        $envio = $this->enviar($linhas, 'atualizacao', self::POR_REFERENCIA);
        $this->actingAs(User::factory()->gerente()->create());
        $this->enviar($linhas, 'cadastro', self::POR_REFERENCIA)->assertStatus(400);
        $this->postJson("/painel/produtos/importar/{$envio->json('id')}/confirmar", ['assinatura' => $envio->json('resumo.assinatura')])->assertForbidden();
        $this->get("/painel/produtos/importar/{$id}")->assertForbidden();
        $this->postJson("/painel/produtos/importar/{$id}/desfazer")->assertForbidden();
    }

    private function vender(int $varianteId, int $quantidade = 1): void
    {
        Variante::query()->whereKey($varianteId)->decrement('estoque', $quantidade);
        MovimentoEstoque::query()->create(['varianteId' => $varianteId, 'delta' => -$quantidade, 'motivo' => 'venda']);
    }

    public function test_venda_do_site_depois_da_planilha_nao_volta_ao_estoque(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5, 'G' => 1]);
        $this->vender($a['v']['M']);
        $this->travel(1)->hours();
        $linhas = [$this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', 4), $this->linha('LOJA X', $this->codigo($a['v']['G']), $a['ref'], 'G', 1)];
        $arquivo = EscritorXlsx::gerar([['nome' => 'Estoque', 'linhas' => [P::COLUNAS, ...$linhas]]]);
        $this->travel(1)->hours();
        $this->vender($a['v']['G']);

        $envio = $this->post('/painel/produtos/importar', ['arquivo' => new UploadedFile($arquivo, 'manha.xlsx', null, null, true)])->assertOk();
        $this->assertSame([['nome' => $a['produto']->nome, 'tamanho' => 'G', 'planilha' => 1, 'vendidas' => 1, 'para' => 0]], $envio->json('resumo.vendasDescontadas'), 'a venda de antes da planilha já está no número dela');
        $this->confirmar($envio);
        $this->assertSame([4, 0], $this->estoque($a['v']['M'], $a['v']['G']));

        // Quem sabe que a planilha já conta as vendas desliga, e a data pode ser corrigida.
        $envio = $this->post('/painel/produtos/importar', ['arquivo' => new UploadedFile($arquivo, 'manha.xlsx', null, null, true)]);
        $previa = fn (array $dados) => $this->postJson("/painel/produtos/importar/{$envio->json('id')}/previa", $dados)->json();
        $this->assertSame(0, $previa(['opcoes' => ['vendas' => false]])['resumo']['contagens']['vendasDescontadas']);
        $this->travel(1)->minutes();
        $this->assertSame(0, $previa(['geradaEm' => now()->toIso8601String()])['resumo']['contagens']['vendasDescontadas']);
        $this->assertFalse($previa(['geradaEm' => now()->addDay()->toIso8601String()])['ok']);
    }

    public function test_se_o_site_muda_depois_da_previa_nada_e_gravado(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $envio = $this->enviar([$this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', 9)]);
        $confirmar = fn (string $assinatura) => $this->postJson("/painel/produtos/importar/{$envio->json('id')}/confirmar", ['assinatura' => $assinatura])->json();
        $this->assertFalse($confirmar('')['ok']);
        $this->travel(1)->minutes();
        $this->vender($a['v']['M']);

        $r = $confirmar($envio->json('resumo.assinatura'));
        $this->assertFalse($r['ok']);
        $this->assertSame([4], $this->estoque($a['v']['M']));
        $this->assertTrue($confirmar($r['resumo']['assinatura'])['ok']);
        $this->assertSame([8], $this->estoque($a['v']['M']));
        $this->assertFalse($confirmar($r['resumo']['assinatura'])['ok'], 'clicar duas vezes não importa duas vezes');
    }

    public function test_venda_no_instante_da_gravacao_cancela_tudo(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $envio = $this->enviar([$this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', 9, 150)]);
        Registro::updated(function (Registro $r) use ($a) {
            if ($r->situacao === SituacaoImportacao::Gravando) {
                $this->vender($a['v']['M']);
            }
        });
        $this->assertFalse($this->confirmar($envio)['ok']);
        $this->assertSame([4], $this->estoque($a['v']['M']));
        $this->assertSame(100.0, (float) $a['produto']->fresh()->precoCheio);
        $this->assertSame(SituacaoImportacao::Rascunho, Registro::query()->sole()->situacao);
    }

    public function test_falha_no_meio_nao_deixa_nada_gravado_e_da_para_tentar_de_novo(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $envio = $this->enviar([$this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', 9, 150), $this->linha('LOJA X', 'N1', 'NOVA', 'M', 2)]);
        $falhar = true;
        Produto::creating(function () use (&$falhar) {
            throw_if($falhar, new \RuntimeException('banco caiu'));
        });
        $this->assertFalse($this->confirmar($envio)['ok']);
        $this->assertSame([5], $this->estoque($a['v']['M']));
        $this->assertSame([100.0, []], [(float) $a['produto']->fresh()->precoCheio, app(Config::class)->get('fornecedores')]);
        $this->assertSame(SituacaoImportacao::Falhou, Registro::query()->sole()->situacao);
        $this->get('/painel/produtos/importar')->assertInertia(fn (AssertableInertia $x) => $x->has('abertas', 1)->has('historico', 0));
        $falhar = false;
        $this->assertTrue($this->confirmar($envio)['ok']);
        $this->assertSame([9], $this->estoque($a['v']['M']));
    }

    public function test_o_rascunho_e_so_de_quem_enviou_e_do_gestor(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $linhas = [$this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', 6)];
        $id = $this->enviar($linhas)->json('id');
        $this->get("/painel/produtos/importar/{$id}")->assertInertia(fn (AssertableInertia $x) => $x->component('Painel/Produtos/ConferirImportacao')->where('importacao.situacao', 'rascunho'));

        $this->actingAs(User::factory()->gerente()->create());
        $this->get('/painel/produtos/importar')->assertInertia(fn (AssertableInertia $x) => $x->has('abertas', 0));
        foreach (['get' => ['', '/pendencias', '/arquivo'], 'post' => ['/previa', '/confirmar', '/desfazer'], 'delete' => ['']] as $metodo => $caminhos) {
            foreach ($caminhos as $c) {
                $this->{"{$metodo}Json"}("/painel/produtos/importar/{$id}{$c}")->assertForbidden();
            }
        }
        $doGerente = $this->enviar($linhas)->json('id');
        $this->actingAs($this->gestora)->get("/painel/produtos/importar/{$doGerente}")->assertOk();
        $this->assertSame([5], $this->estoque($a['v']['M']));
    }

    public function test_avisa_planilha_repetida_e_pede_ciencia_da_mais_velha(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $gerar = fn (int $q) => EscritorXlsx::gerar([['nome' => 'Estoque', 'linhas' => [P::COLUNAS, $this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', $q)]]]);
        $enviar = fn (string $arquivo) => $this->post('/painel/produtos/importar', ['arquivo' => new UploadedFile($arquivo, 'e.xlsx', null, null, true)])->assertOk();
        $velha = $gerar(1);
        $this->travel(1)->days();
        $nova = $gerar(7);
        $this->travel(1)->hours();
        $this->confirmar($enviar($nova));

        $repetida = $enviar($nova);
        $this->assertSame([['repetida'], []], [array_column($repetida->json('resumo.alertas'), 'tipo'), $repetida->json('resumo.exige')]);
        $envio = $enviar($velha);
        $this->assertSame(['antiga'], $envio->json('resumo.exige'));
        $this->assertFalse($this->confirmar($envio, ciente: false)['ok']);
        $this->assertSame([7], $this->estoque($a['v']['M']));
        $this->assertTrue($this->confirmar($envio)['ok']);
    }

    public function test_linha_ruim_fica_de_fora_com_o_motivo_e_nao_derruba_as_outras(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $envio = $this->enviar([
            $this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', 6), $this->linha('LOJA X', str_repeat('9', 25), 'R1', 'M', 1),
            $this->linha('LOJA X', 'N2', 'R2', 'M', 789000000), $this->linha('LOJA X', '', 'R3', 'M', 1), ['', '', '', '', '', '', '', '', 8],
        ]);
        $this->assertSame([3, 4, 5], $envio->json('resumo.ignoradas.*.linha'));
        $this->get("/painel/produtos/importar/{$envio->json('id')}/pendencias")->assertOk()->assertDownload('pendencias-parcial.xlsx');
        $this->assertTrue($this->confirmar($envio)['ok']);
        $this->assertSame([6], $this->estoque($a['v']['M']));
    }

    public function test_rascunho_descartado_ou_vencido_some_com_o_arquivo(): void
    {
        $a = $this->peca('LOJA X', ['M' => 5]);
        $enviar = fn (int $q) => $this->enviar([$this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', $q)])->json('id');
        $arquivos = fn () => count(array_diff(glob(ArquivosDaImportacao::pasta().'/*') ?: [], $this->guardadasAntes));
        $this->confirmar($this->enviar([$this->linha('LOJA X', $this->codigo($a['v']['M']), $a['ref'], 'M', 6)]));
        $this->deleteJson('/painel/produtos/importar/'.Registro::query()->value('id'))->assertJson(['ok' => false]);
        $this->deleteJson("/painel/produtos/importar/{$enviar(7)}")->assertJson(['ok' => true]);
        $this->assertSame([1, 1], [Registro::query()->count(), $arquivos()]);

        $enviar(8);
        $this->travel(Importacoes::DIAS_DO_RASCUNHO - 1)->days();
        $this->assertSame(0, app(Importacoes::class)->limpar(CarbonImmutable::now()));
        $this->travel(2)->days();
        $this->assertSame(1, app(Importacoes::class)->limpar(CarbonImmutable::now()));
        $this->assertSame([1, 1], [Registro::query()->count(), $arquivos()]);
    }

    public function test_desfazer_volta_a_regra_do_fornecedor_e_o_nome_da_marca(): void
    {
        $linha = [...$this->linha('LOJA X', 'N1', 'R1', 'M', 1), 'AREZZO'];
        $id = $this->confirmar($this->enviar([$linha], 'atualizacao', [...P::COLUNAS, 'Marca']), 'atualizacao', ['marcas' => ['AREZZO' => 'Sapatos']])['importacaoId'];
        $this->assertSame([1, ['LOJA X']], [MarcaPlanilha::query()->count(), array_keys(app(Config::class)->get('fornecedores'))]);
        $this->assertTrue($this->postJson("/painel/produtos/importar/{$id}/desfazer")->json('ok'));
        $this->app->forgetScopedInstances();
        $this->assertSame([0, []], [MarcaPlanilha::query()->count(), app(Config::class)->get('fornecedores')]);
    }
}
