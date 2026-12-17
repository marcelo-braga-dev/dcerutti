<?php

namespace Tests\Feature;

use App\Enums\OrigemFoto;
use App\Enums\SituacaoFoto;
use App\Jobs\BuscarFotos;
use App\Models\BuscaDeFoto;
use App\Models\FotoCandidata;
use App\Models\Marca;
use App\Models\Produto;
use App\Models\User;
use App\Models\Variante;
use App\Services\Fotos\BuscaDeFotos;
use App\Services\Fotos\CandidatasDeFoto;
use App\Services\Fotos\FotosEnviadas;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Imagick;
use ImagickPixel;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

/** Fotos sugeridas para revisão: busca, aprovação, recusa e envio em lote (docs/34). */
class FotosParaRevisaoTest extends TestCase
{
    use MundoDeTeste, RefreshDatabase;

    private string $pasta;

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarMundo();
        $this->pasta = storage_path('framework/testing/fotos-para-revisao');
        File::deleteDirectory($this->pasta);
        $this->app->useStoragePath("{$this->pasta}/storage");
        config(['services.arquivos.dir' => "{$this->pasta}/armazenamento", 'services.busca_imagens.chave' => null]);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->pasta);
        parent::tearDown();
    }

    private static function jpeg(string $cor = '#c9a27e', int $largura = 900, int $altura = 1200): string
    {
        $img = new Imagick;
        $img->newImage($largura, $altura, new ImagickPixel($cor));
        $img->setImageFormat('jpeg');

        return $img->getImageBlob();
    }

    private function produto(string $marca, string $referencia, string $cor = 'Preto', ?string $ean = null): Produto
    {
        ['produto' => $p, 'v' => $v] = $this->produtoDeTeste(['M' => 2]);
        $m = Marca::query()->firstOrCreate(['nome' => $marca], ['slug' => str($marca)->slug()]);
        $p->update(['marcaId' => $m->id, 'referencia' => $referencia, 'cor' => $cor, 'nome' => "Blusa Feminina - {$cor}"]);
        Variante::query()->whereKey($v['M'])->update(['ean' => $ean]);

        return $p->fresh();
    }

    private function candidata(Produto $p, string $cor, int $confianca = 70): ?FotoCandidata
    {
        return app(CandidatasDeFoto::class)->guardar($p, self::jpeg($cor), ['origem' => OrigemFoto::Web, 'fonte' => 'loja.test', 'motivo' => 'referência na página', 'confianca' => $confianca]);
    }

    public function test_exata_da_loja_da_marca_entra_direto_e_outra_cor_fica_para_revisar(): void
    {
        $exata = $this->produto('Hering', 'K6ZQ2PSI', 'Off White', '7900290589069');
        $outraCor = $this->produto('Hering', 'K6ZW', 'Azul');
        Http::fake([
            'www.hering.com.br/api/*' => fn ($r) => Http::response(match (true) {
                str_contains($r->url(), '7900290589069') => [['productReference' => 'K6ZQ2PSI', 'productName' => 'Blusa', 'items' => [['ean' => '7900290589069', 'images' => [['imageUrl' => 'https://img.test/exata.jpg']]]]]],
                str_contains($r->url(), 'K6ZW') => [['productReference' => 'K6ZWN10SI', 'productName' => 'Blusa - Preto', 'items' => [['images' => [['imageUrl' => 'https://img.test/preta.jpg']]]]]],
                default => [],
            }),
            'www.outletespacociahering.com.br/*' => Http::response([]),
            'img.test/exata.jpg' => Http::response(self::jpeg('#111111')),
            'img.test/preta.jpg' => Http::response(self::jpeg('#222222')),
        ]);

        $r = app(BuscaDeFotos::class)->buscarSemFoto();

        $this->assertSame(['produtos' => 2, 'sugeridas' => 1, 'aprovadas' => 1, 'erro' => null], $r);
        $this->assertSame(1, $exata->imagens()->count());
        $this->assertSame(0, $outraCor->imagens()->count());
        $c = $outraCor->fotosCandidatas()->sole();
        $this->assertSame([SituacaoFoto::Pendente, OrigemFoto::Marca, 55], [$c->situacao, $c->origem, $c->confianca]);
        $this->assertFileExists(CandidatasDeFoto::caminho($c, true));
        $this->assertSame(0, BuscaDeFotos::semFotoParaBuscar()->count(), 'quem tem sugestão ou acabou de ser buscado não volta à fila');
    }

    public function test_web_da_nota_pela_referencia_e_nunca_aprova_sozinha(): void
    {
        config(['services.busca_imagens.chave' => 'chave-teste', 'services.busca_imagens.provedor' => 'brave']);
        $p = $this->produto('Lee', '5501L', 'Branco');
        Http::fake([
            'api.search.brave.com/*' => Http::response(['results' => [
                ['title' => 'Camiseta Lee 5501L Branca', 'url' => 'https://loja.test/camiseta-5501l', 'properties' => ['url' => 'https://img.test/a.jpg', 'width' => 1000, 'height' => 1300], 'meta_url' => ['hostname' => 'www.loja.test']],
                ['title' => 'Outra coisa', 'url' => 'https://blog.test/post', 'properties' => ['url' => 'https://img.test/b.jpg', 'width' => 200, 'height' => 200], 'meta_url' => ['hostname' => 'blog.test']],
                ['title' => 'Nós no Instagram 5501L', 'url' => 'https://instagram.com/x', 'properties' => ['url' => 'https://img.test/c.jpg'], 'meta_url' => ['hostname' => 'www.instagram.com']],
            ]]),
            'img.test/a.jpg' => Http::response(self::jpeg('#333333')),
        ]);

        $r = app(BuscaDeFotos::class)->buscar($p);

        $this->assertSame(1, $r['sugeridas']);
        $this->assertSame(0, $p->imagens()->count(), 'a da web vai sempre para a revisão');
        $c = $p->fotosCandidatas()->sole();
        $this->assertSame(['loja.test', 'referência na página'], [$c->fonte, $c->motivo]);
        $this->assertGreaterThanOrEqual(60, $c->confianca);
        $this->assertLessThan(90, $c->confianca);
        Http::assertSent(fn ($req) => $req->hasHeader('X-Subscription-Token', 'chave-teste') && str_contains(urldecode(str_replace('+', ' ', $req->url())), 'q=Lee 5501L'));
        $this->assertSame(1, BuscaDeFoto::query()->where('fonte', 'web')->count(), 'achou boa na primeira consulta: não gasta a segunda (EAN)');
    }

    public function test_cota_da_web_acabou_o_resto_da_rodada_segue_sem_ela(): void
    {
        config(['services.busca_imagens.chave' => 'chave-teste']);
        $this->produto('Lee', '5501L');
        $this->produto('Lee', '6046L');
        Http::fake(['api.search.brave.com/*' => Http::response(['type' => 'ErrorResponse', 'error' => ['detail' => 'Quota exceeded']], 429)]);

        $r = app(BuscaDeFotos::class)->buscarSemFoto();

        $this->assertSame('Brave: Quota exceeded', $r['erro']);
        Http::assertSentCount(1);
    }

    public function test_aprovar_poe_a_foto_e_tira_as_outras_recusada_nao_volta(): void
    {
        $p = $this->produto('Tita Catita', '2598PRETO');
        $boa = $this->candidata($p, '#101010', 80);
        $outra = $this->candidata($p, '#202020', 40);
        $candidatas = app(CandidatasDeFoto::class);

        $this->assertSame(1, $candidatas->aprovar($p, [$boa->id], $this->gestora->id));

        $url = $p->imagens()->sole()->url;
        $this->assertStringStartsWith('/arquivos/produtos/2598PRETO/', $url);
        $this->assertSame([SituacaoFoto::Aprovada, SituacaoFoto::Recusada], [$boa->fresh()->situacao, $outra->fresh()->situacao]);
        $this->assertNull($outra->fresh()->arquivo);
        $this->assertSame([], File::glob(storage_path(CandidatasDeFoto::PASTA."/{$p->id}/*")), 'os arquivos da revisão saem');
        $this->assertNull($this->candidata($p, '#202020'), 'a recusada não volta');
    }

    public function test_identifica_o_produto_pelo_caminho_do_arquivo(): void
    {
        $lee = $this->produto('Lee', '5501L');
        $hering = $this->produto('Hering', 'SC0TN10SI');
        $porEan = $this->produto('Trifil', '8737', 'Bege', '7891213213713');
        $e = app(FotosEnviadas::class);

        $this->assertSame($lee->id, $e->identificar('Fotos Lee/5501L/5501L_01.jpg')?->id);
        $this->assertSame($lee->id, $e->identificar('5501l (2).JPG')?->id);
        $this->assertSame($lee->id, $e->identificar('5501L-3.png')?->id);
        $this->assertSame($hering->id, $e->identificar('SC0T/SC0T_SC0TN10SI_09.jpg')?->id);
        $this->assertSame($porEan->id, $e->identificar('trifil/7891213213713.jpg')?->id);
        $this->assertNull($e->identificar('DSC_0001.jpg'));
    }

    public function test_painel_revisa_aprova_e_envia_em_lote(): void
    {
        $p = $this->produto('Lee', '5501L');
        $c = $this->candidata($p, '#101010', 80);
        $semSugestao = $this->produto('Lee', '6046L');
        $this->actingAs($this->gestora);

        $this->get('/painel/produtos/fotos')->assertOk()->assertInertia(fn (Assert $page) => $page->component('Painel/Produtos/Fotos')
            ->where('resumo.paraRevisar', 1)->where('resumo.web.disponivel', false)
            ->where('produtos.0.referencia', '5501L')->where('produtos.0.candidatas.0.id', $c->id)->where('produtos.0.consulta', 'Lee 5501L'));
        $this->get("/painel/produtos/fotos/arquivo/{$c->id}/mini")->assertOk()->assertHeader('Content-Type', 'image/webp');

        $this->postJson("/painel/produtos/fotos/{$p->id}/aprovar", ['ids' => [$c->id]])->assertJson(['ok' => true, 'aprovadas' => 1]);
        $this->assertSame(1, $p->imagens()->count());
        $this->get("/painel/produtos/fotos/arquivo/{$c->id}/mini")->assertNotFound();

        $foto = UploadedFile::fake()->createWithContent('6046L_01.jpg', self::jpeg('#303030'));
        $this->post('/painel/produtos/fotos/enviar', ['foto' => $foto, 'caminho' => 'Lee/6046L_01.jpg', 'aprovar' => '1'])
            ->assertJson(['ok' => true, 'aprovada' => true, 'produto' => ['referencia' => '6046L']]);
        $this->assertSame(1, $semSugestao->imagens()->count());

        $semNome = UploadedFile::fake()->createWithContent('IMG_9.jpg', self::jpeg('#404040'));
        $this->post('/painel/produtos/fotos/enviar', ['foto' => $semNome, 'caminho' => 'IMG_9.jpg', 'aprovar' => '0'])->assertJson(['ok' => false]);
        $this->post('/painel/produtos/fotos/enviar', ['foto' => $semNome, 'caminho' => 'IMG_9.jpg', 'aprovar' => '0', 'referencia' => '5501L'])->assertJson(['ok' => true, 'aprovada' => false]);
        $this->assertSame(1, $p->fotosCandidatas()->where('situacao', SituacaoFoto::Pendente)->count(), 'sem aprovar direto, vai para a revisão');
    }

    public function test_vendedora_nao_entra_e_busca_de_todos_vai_para_a_fila(): void
    {
        $this->actingAs($this->vendedora);
        $this->assertNotSame(200, $this->get('/painel/produtos/fotos')->status());
        $this->postJson('/painel/produtos/fotos/buscar')->assertForbidden();
        $this->actingAs(User::factory()->gerente()->create())->get('/painel/produtos/fotos')->assertOk();

        Queue::fake();
        $this->postJson('/painel/produtos/fotos/buscar')->assertJson(['ok' => true]);
        Queue::assertPushed(BuscarFotos::class);
        $this->postJson('/painel/produtos/fotos/buscar')->assertJson(['ok' => false]);
        Cache::forget(BuscarFotos::ANDAMENTO);
    }

    public function test_colar_a_foto_achada_na_web_poe_direto_no_produto(): void
    {
        $p = $this->produto('Lee', '5501L');
        $outro = $this->produto('Lee', '6046L');
        $this->candidata($p, '#101010', 40);
        $this->actingAs($this->gestora);

        $this->get('/painel/produtos/fotos')->assertInertia(fn (Assert $page) => $page
            ->where('resumo.naLista', 2)->where('produtos.1.referencia', '6046L')->where('produtos.1.candidatas', [])
            ->where('produtos.1.buscas.0.rotulo', 'Google Imagens')->where('produtos.1.buscas.0.url', 'https://www.google.com/search?tbm=isch&q=Lee%206046L'));

        $colada = UploadedFile::fake()->createWithContent('image.png', self::jpeg('#505050'));
        $this->post("/painel/produtos/fotos/{$p->id}/colar", ['foto' => $colada])->assertJson(['ok' => true, 'aprovada' => true]);
        $this->assertSame(1, $p->imagens()->count());
        $this->assertSame(0, $p->fotosCandidatas()->where('situacao', SituacaoFoto::Pendente)->count(), 'uma foto basta: as sugestões saem');

        Http::fake(['93.184.216.34/*' => Http::response(self::jpeg('#606060'))]);
        $this->postJson("/painel/produtos/fotos/{$outro->id}/colar", ['url' => 'https://93.184.216.34/foto.jpg'])->assertJson(['ok' => true]);
        $this->assertSame(1, $outro->imagens()->count());
        $this->assertSame(['93.184.216.34', OrigemFoto::Manual], [$outro->fotosCandidatas()->sole()->fonte, $outro->fotosCandidatas()->sole()->origem]);
        $this->get('/painel/produtos/fotos')->assertInertia(fn (Assert $page) => $page->where('resumo.naLista', 0));
    }

    public function test_colar_recusa_rede_interna_e_foto_pequena_com_motivo(): void
    {
        $p = $this->produto('Lee', '5501L');
        $this->actingAs($this->gestora);
        foreach (['http://127.0.0.1/x.jpg', 'http://169.254.169.254/latest/meta-data', 'http://10.0.0.5/a.jpg', 'file:///etc/passwd', 'ftp://exemplo.com/a.jpg'] as $url) {
            $this->postJson("/painel/produtos/fotos/{$p->id}/colar", ['url' => $url])->assertJson(['ok' => false]);
        }
        Http::assertNothingSent();

        $pequena = 'data:image/jpeg;base64,'.base64_encode(self::jpeg('#707070', 200, 260));
        $this->postJson("/painel/produtos/fotos/{$p->id}/colar", ['url' => $pequena])->assertJson(['ok' => false, 'erro' => 'Foto pequena demais (200×260 px). Abra a foto grande na busca e copie de novo.']);
        $this->postJson("/painel/produtos/fotos/{$p->id}/colar", ['url' => 'data:image/jpeg;base64,'.base64_encode('nada')])->assertJson(['ok' => false]);
        $boa = 'data:image/jpeg;base64,'.base64_encode(self::jpeg('#808080'));
        $this->postJson("/painel/produtos/fotos/{$p->id}/colar", ['url' => $boa])->assertJson(['ok' => true]);
        $this->assertSame(1, $p->imagens()->count());
        $this->postJson("/painel/produtos/fotos/{$p->id}/colar", ['url' => $boa])->assertJson(['ok' => false, 'erro' => 'Essa foto já foi sugerida (ou recusada) para este produto.']);
    }

    public function test_busca_diaria_agendada(): void
    {
        $this->artisan('schedule:list')->expectsOutputToContain('fotos:sugerir')->assertSuccessful();
    }
}
