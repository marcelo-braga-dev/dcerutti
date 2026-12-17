<?php

namespace Tests\Feature;

use App\Models\ImportacaoEstoque;
use App\Models\Variante;
use App\Services\FotosPorReferencia;
use App\Support\EscritorXlsx;
use App\Support\PlanilhaEstoque as P;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Imagick;
use ImagickPixel;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

/** Pasta de fotos com uma subpasta por referência (docs/25). */
class FotosPorReferenciaTest extends TestCase
{
    use MundoDeTeste, RefreshDatabase;

    private string $pasta;

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarMundo();
        $this->pasta = storage_path('framework/testing/fotos-por-referencia');
        File::deleteDirectory($this->pasta);
        $this->app->useStoragePath("{$this->pasta}/storage");
        config(['services.arquivos.dir' => "{$this->pasta}/armazenamento"]);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->pasta);
        parent::tearDown();
    }

    private function foto(string $ref, string $nome): void
    {
        File::ensureDirectoryExists("{$this->pasta}/entrada/{$ref}");
        $img = new Imagick;
        $img->newImage(900, 1200, new ImagickPixel('#c9a27e'));
        $img->writeImage("jpeg:{$this->pasta}/entrada/{$ref}/{$nome}");
    }

    public function test_sobe_pela_referencia_na_ordem_e_guarda_os_originais(): void
    {
        ['produto' => $p, 'ref' => $ref] = $this->produtoDeTeste();
        ['produto' => $comFoto, 'ref' => $refComFoto] = $this->produtoDeTeste();
        ['produto' => $duvida, 'ref' => $refDuvida] = $this->produtoDeTeste();
        $comFoto->imagens()->create(['url' => 'https://exemplo.test/a.jpg', 'ordem' => 0]);
        foreach ([[$ref, "{$ref}_02.jpg"], [$ref, "{$ref}_01.jpg"], [$refComFoto, "{$refComFoto}_01.jpg"], [$refDuvida, "{$refDuvida}_01.jpg"], ['NAOEXISTE', 'NAOEXISTE_01.jpg']] as [$r, $n]) {
            $this->foto($r, $n);
        }
        File::put("{$this->pasta}/entrada/{$ref}/{$ref}_03.jpg", 'não é foto');

        $this->artisan('fotos:importar', ['pasta' => "{$this->pasta}/entrada", '--fora' => $refDuvida])->assertSuccessful();
        $this->assertSame(0, $p->imagens()->count(), 'sem --confirmar, nada é gravado');
        $this->artisan('fotos:importar', ['pasta' => "{$this->pasta}/entrada", '--fora' => $refDuvida, '--confirmar' => true])->assertFailed();

        $urls = $p->imagens()->orderBy('ordem')->pluck('url');
        $this->assertCount(2, $urls);
        foreach ($urls as $url) {
            $this->assertStringStartsWith("/arquivos/produtos/{$ref}/", $url);
            $this->assertFileExists("{$this->pasta}/armazenamento".substr($url, strlen('/arquivos')));
        }
        $this->assertSame([1, 0], [$comFoto->imagens()->count(), $duvida->imagens()->count()]);
        $this->assertFileExists(storage_path(FotosPorReferencia::ORIGINAIS."/{$ref}/{$ref}_01.jpg"));
        $this->assertFileDoesNotExist("{$this->pasta}/entrada/{$ref}/{$ref}_01.jpg");
        $this->assertFileExists("{$this->pasta}/entrada/{$ref}/{$ref}_03.jpg", 'o que deu erro continua na pasta');
        $this->assertFileExists("{$this->pasta}/entrada/{$refDuvida}/{$refDuvida}_01.jpg");
    }

    public function test_foto_com_o_codigo_da_cor_vai_para_o_produto_daquela_cor(): void
    {
        $preto = $this->produtoDeTeste(['M' => 1]);
        $azul = $this->produtoDeTeste(['M' => 1]);
        $codigo = fn (array $p) => Variante::query()->whereKey($p['v']['M'])->value('codigoInterno');
        $linha = fn (array $p, string $cor) => ['HERING', $codigo($p), $preto['ref'], '', 'CAMISETA', 'M', $cor, '', 1, 0, 0, 100];
        File::ensureDirectoryExists(storage_path('app/planilhas'));
        File::move(app(EscritorXlsx::class)->gerar([['nome' => 'Estoque', 'linhas' => [P::COLUNAS, $linha($preto, 'N10SI'), $linha($azul, 'A68SI')]]]), storage_path('app/planilhas/estoque-teste.xlsx'));
        ImportacaoEstoque::query()->create(['arquivo' => 'estoque-teste.xlsx', 'nomeOriginal' => 'estoque.xlsx', 'modo' => 'completa', 'resumo' => []]);
        foreach (['N10SI_01', 'A68SI_02', 'RX8SI_03'] as $cor) {
            $this->foto($preto['ref'], "{$preto['ref']}_{$preto['ref']}{$cor}.jpg");
        }

        $plano = app(FotosPorReferencia::class)->planejar("{$this->pasta}/entrada");
        $this->assertEqualsCanonicalizing([$preto['produto']->id, $azul['produto']->id], array_keys($plano['subir']));
        $this->assertStringContainsString('A68SI', $plano['subir'][$azul['produto']->id]['arquivos'][0]);
        $this->assertSame(['A loja não tem esta cor'], array_column($plano['fora'], 'motivo'));
    }
}
