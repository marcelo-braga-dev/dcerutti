<?php

namespace Tests\Feature;

use App\Models\Configuracao;
use App\Models\ProdutoImagem;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

/** Endereços das fotos gravados como /arquivos/... passam para /storage/... (migration fotos_servidas_em_storage). */
class FotosEmStorageTest extends TestCase
{
    use MundoDeTeste, RefreshDatabase;

    public function test_a_migration_troca_os_enderecos_antigos_e_preserva_o_resto(): void
    {
        $this->criarMundo();
        $produto = $this->produtoDeTeste()['produto'];
        $antiga = ProdutoImagem::query()->create(['produtoId' => $produto->id, 'url' => '/arquivos/produtos/T/a.webp', 'ordem' => 0]);
        $externa = ProdutoImagem::query()->create(['produtoId' => $produto->id, 'url' => 'https://fora.com/arquivos/b.webp', 'ordem' => 1]);
        $this->vendedora->update(['image' => '/arquivos/perfis/eu.webp']);
        Configuracao::query()->updateOrCreate(['chave' => 'inicio'], ['valor' => [
            'imagens' => ['banner.feminino' => '/arquivos/paginas/inicio-a.webp'], 'links' => ['x' => '/painel/conversas/arquivos/5'],
        ]]);
        // Gravado à mão, com as barras escapadas como no json_encode padrão.
        Configuracao::query()->updateOrCreate(['chave' => 'identidade'], ['valor' => []]);
        Configuracao::query()->where('chave', 'identidade')->toBase()->update(['valor' => '{"logo":"\\/arquivos\\/marca\\/logo.webp"}']);

        /** @var Migration $migration */
        $migration = require database_path('migrations/2026_12_18_004322_fotos_servidas_em_storage.php');
        $migration->up();

        $this->assertSame('/storage/produtos/T/a.webp', $antiga->fresh()->url);
        $this->assertSame('https://fora.com/arquivos/b.webp', $externa->fresh()->url);
        $this->assertSame('/storage/perfis/eu.webp', $this->vendedora->fresh()->image);
        $inicio = Configuracao::query()->find('inicio')->valor;
        $this->assertSame('/storage/paginas/inicio-a.webp', $inicio['imagens']['banner.feminino']);
        $this->assertSame('/painel/conversas/arquivos/5', $inicio['links']['x'], 'só troca o endereço que começa o texto');
        $this->assertSame('/storage/marca/logo.webp', Configuracao::query()->find('identidade')->valor['logo']);
    }
}
