<?php

namespace Tests\Feature;

use App\Jobs\BuscarFotosDasMarcas;
use App\Models\Marca;
use App\Models\Produto;
use App\Models\Variante;
use App\Services\Arquivos;
use App\Services\FotosDasMarcas;
use App\Services\PendenciasDeFotos;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Imagick;
use ImagickPixel;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

/** Fotos dos produtos sem foto, buscadas nas lojas on-line das marcas (docs/25). */
class FotosDasMarcasTest extends TestCase
{
    use MundoDeTeste, RefreshDatabase;

    private string $pasta;

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarMundo();
        $this->pasta = storage_path('framework/testing/fotos-das-marcas');
        File::deleteDirectory($this->pasta);
        $this->app->useStoragePath("{$this->pasta}/storage");
        config(['services.arquivos.dir' => "{$this->pasta}/armazenamento"]);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->pasta);
        parent::tearDown();
    }

    private static function jpeg(): string
    {
        $img = new Imagick;
        $img->newImage(900, 1200, new ImagickPixel('#c9a27e'));
        $img->setImageFormat('jpeg');

        return $img->getImageBlob();
    }

    /** Produto sem foto da marca, com referência, cor e EAN próprios. */
    private function produto(string $marca, string $referencia, string $cor, ?string $ean = null, string $peca = 'Blusa Feminina'): Produto
    {
        ['produto' => $p, 'v' => $v] = $this->produtoDeTeste(['M' => 2]);
        $m = Marca::query()->firstOrCreate(['nome' => $marca], ['slug' => str($marca)->slug()]);
        $p->update(['marcaId' => $m->id, 'referencia' => $referencia, 'cor' => $cor, 'nome' => "{$peca} - {$cor}"]);
        Variante::query()->whereKey($v['M'])->update(['ean' => $ean]);

        return $p->fresh();
    }

    /** @param list<string> $fotos */
    private static function itemVtex(string $referencia, string $nome, array $fotos, ?string $ean = null): array
    {
        return [
            'productReference' => $referencia, 'productName' => $nome, 'link' => "https://www.hering.com.br/{$referencia}/p",
            'items' => [['ean' => $ean, 'images' => array_map(fn ($f) => ['imageUrl' => "{$f}?v=1"], $fotos)]],
        ];
    }

    public function test_acha_pelo_ean_e_so_grava_com_confirmar(): void
    {
        $p = $this->produto('Hering', 'K6ZQ2PSI', 'Off White', '7900290589069');
        $semLoja = $this->produto('Tita Catita', '2536', 'Marrom', '2240030135725');
        Http::fake([
            'www.hering.com.br/api/*' => fn ($r) => Http::response(str_contains($r->url(), '7900290589069')
                ? [self::itemVtex('K6ZQ2PSI', 'Blusa Texturizada', ['https://hering.vteximg.com.br/a.jpg', 'https://hering.vteximg.com.br/b.jpg'], '7900290589069')]
                : []),
            'hering.vteximg.com.br/*' => Http::response(self::jpeg()),
        ]);

        $this->artisan('fotos:buscar')->expectsOutputToContain('1 produtos com a foto da mesma peça')->assertSuccessful();
        $this->assertSame(0, $p->imagens()->count(), 'sem --confirmar, nada é gravado');
        $this->assertCount(1, File::files(storage_path('app/private/fotos-das-marcas')), 'o relatório sai mesmo sem gravar');

        $this->artisan('fotos:buscar', ['--confirmar' => true])->assertSuccessful();
        $urls = $p->imagens()->orderBy('ordem')->pluck('url');
        $this->assertCount(2, $urls);
        $this->assertStringStartsWith('/arquivos/produtos/K6ZQ2PSI/', $urls[0]);
        $this->assertFileExists("{$this->pasta}/armazenamento".substr($urls[0], strlen('/arquivos')));
        $this->assertSame(0, $semLoja->imagens()->count());
        Http::assertNotSent(fn ($r) => str_contains($r->url(), '2536'));
    }

    public function test_outra_cor_so_com_aproximadas_e_o_mesmo_nome_de_cor_vale_como_exata(): void
    {
        $vermelho = $this->produto('Hering', 'K6ZV', 'Vermelho');
        $azul = $this->produto('Hering', 'K6ZW', 'Azul');
        $calcinha = $this->produto('Hering', 'KCH1ASI', 'Preto', null, 'Calcinha Feminina');
        Http::fake([
            'www.hering.com.br/api/*' => fn ($r) => Http::response(match (true) {
                str_contains($r->url(), 'K6ZV') => [self::itemVtex('K6ZVN10SI', 'Blusa - Preto', ['https://x.test/p.jpg']), self::itemVtex('K6ZVRX8SI', 'Blusa - Vermelho', ['https://x.test/v.jpg'])],
                str_contains($r->url(), 'KCH1') => [self::itemVtex('KCH1N10SI', 'Kit Com 2 Cuecas Boxer - Preto', ['https://x.test/cueca.jpg'])],
                str_contains($r->url(), 'K6ZW') => [self::itemVtex('K6ZWN10SI', 'Blusa - Preto', ['https://x.test/p.jpg'])],
                default => [],
            }),
            'www.outletespacociahering.com.br/*' => Http::response([]),
        ]);
        $fotos = app(FotosDasMarcas::class);

        $plano = $fotos->planejar();
        $this->assertSame([$vermelho->id], array_map(fn ($a) => $a['produto']->id, $plano['achados']));
        $this->assertTrue($plano['achados'][0]['exata']);
        $this->assertSame(['https://x.test/v.jpg'], $plano['achados'][0]['urls']);

        $comOutraCor = collect($fotos->planejar(null, true)['achados'])->keyBy(fn ($a) => $a['produto']->id);
        $this->assertFalse($comOutraCor[$azul->id]['exata']);
        $this->assertArrayNotHasKey($calcinha->id, $comOutraCor->all(), 'mesmo prefixo, outra peça (cueca): não serve');
        $this->assertSame('outra cor', $comOutraCor[$azul->id]['como']);
    }

    public function test_acostamento_pelo_codigo_nos_tags_e_pela_cor(): void
    {
        $p = $this->produto('Acostamento', '321529000BRANCO', 'Branco', null, 'Chinelo Masculino Flip Flop');
        $produto = fn (string $cor, string $foto) => ['title' => "Chinelo Essential {$cor}", 'handle' => 'chinelo-'.strtolower($cor), 'tags' => ['321529000', 'Chinelo'], 'variants' => [['option1' => mb_strtoupper($cor)]], 'images' => [['src' => $foto]]];
        Http::fake([
            'www.acostamento.com.br/products.json*' => fn ($r) => Http::response(['products' => str_contains($r->url(), 'page=1') ? [$produto('Preto', 'https://cdn.test/p.jpg'), $produto('Branco', 'https://cdn.test/b.jpg')] : []]),
        ]);

        $plano = app(FotosDasMarcas::class)->planejar();

        $this->assertSame($p->id, $plano['achados'][0]['produto']->id);
        $this->assertSame(['https://cdn.test/b.jpg'], $plano['achados'][0]['urls']);
        $this->assertTrue($plano['achados'][0]['exata']);
    }

    public function test_aproximada_do_proprio_site_copia_a_foto_do_mesmo_modelo(): void
    {
        $semFoto = $this->produto('Tita Catita', '2598PRETO', 'Preto');
        $comFoto = $this->produto('Tita Catita', '2598AZUL', 'Azul');
        $url = app(Arquivos::class)->salvarFotoProduto('2598AZUL', self::jpeg());
        $comFoto->imagens()->create(['url' => $url, 'ordem' => 0]);
        $fotos = app(FotosDasMarcas::class);

        $this->assertSame([], $fotos->planejar()['achados'], 'sem aproximadas, nada');
        $plano = $fotos->planejar([$semFoto->id], true);
        $this->assertSame('outra cor no site', $plano['achados'][0]['como']);

        $r = $fotos->aplicar($plano['achados']);
        $this->assertSame(1, $r['produtos']);
        $nova = $semFoto->imagens()->value('url');
        $this->assertStringStartsWith('/arquivos/produtos/2598PRETO/', $nova);
        $this->assertNotSame($url, $nova, 'cada produto tem o próprio arquivo');
    }

    public function test_produto_que_ganhou_foto_enquanto_baixava_nao_muda(): void
    {
        $p = $this->produto('Hering', 'K6ZQ2PSI', 'Off White', '7900290589069');
        Http::fake([
            'www.hering.com.br/api/*' => Http::response([self::itemVtex('K6ZQ2PSI', 'Blusa', ['https://x.test/a.jpg'], '7900290589069')]),
            'x.test/*' => Http::response(self::jpeg()),
        ]);
        $fotos = app(FotosDasMarcas::class);
        $plano = $fotos->planejar();
        $p->imagens()->create(['url' => 'https://exemplo.test/manual.jpg', 'ordem' => 0]);

        $this->assertSame(0, $fotos->aplicar($plano['achados'])['produtos']);
        $this->assertSame(['https://exemplo.test/manual.jpg'], $p->imagens()->pluck('url')->all());
        $this->assertSame([], File::glob("{$this->pasta}/armazenamento/produtos/K6ZQ2PSI/*.webp"), 'a foto baixada que sobrou é apagada');
    }

    public function test_pendencias_uma_planilha_por_fornecedor(): void
    {
        $this->produto('Lee', '5501L', 'Branco')->update(['fornecedor' => 'GARRA JEANS INDUSTRIA E COMERCIO EIRELI']);
        $this->produto('Trifil', '8737', 'Bege')->update(['fornecedor' => 'MACROPAMPA DISTRIBUIDORA LTDA']);

        $this->artisan('fotos:pendencias', ['pasta' => "{$this->pasta}/pendentes"])->assertSuccessful();

        $this->assertFileExists("{$this->pasta}/pendentes/garra-jeans-industria-e-comercio-eireli.xlsx");
        $this->assertFileExists("{$this->pasta}/pendentes/macropampa-distribuidora-ltda.xlsx");
        $this->assertSame('5501L', app(PendenciasDeFotos::class)->porFornecedor()['GARRA JEANS INDUSTRIA E COMERCIO EIRELI'][0][0]);
    }

    public function test_a_busca_semanal_esta_agendada_e_o_job_usa_so_as_exatas(): void
    {
        $this->artisan('schedule:list')->expectsOutputToContain('fotos:buscar --confirmar')->assertSuccessful();
        $p = $this->produto('Hering', 'K6ZW', 'Azul');
        Http::fake([
            '*/api/*' => Http::response([self::itemVtex('K6ZWN10SI', 'Blusa - Preto', ['https://x.test/p.jpg'])]),
            'x.test/*' => Http::response(self::jpeg()),
        ]);

        BuscarFotosDasMarcas::dispatchSync();

        $this->assertSame(0, $p->imagens()->count(), 'outra cor não entra sozinha');
    }
}
