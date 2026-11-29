<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File;
use Imagick;
use ImagickPixel;
use Inertia\Testing\AssertableInertia;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

/** Meu perfil (equipe): dados e foto. */
class PerfilTest extends TestCase
{
    use MundoDeTeste, RefreshDatabase;

    private string $pasta;

    protected function setUp(): void
    {
        parent::setUp();
        $this->criarMundo();
        $this->pasta = storage_path('framework/testing/arquivos');
        File::deleteDirectory($this->pasta);
        config(['services.arquivos.dir' => $this->pasta]);
    }

    private function foto(int $largura, int $altura): UploadedFile
    {
        $img = new Imagick;
        $img->newImage($largura, $altura, new ImagickPixel('#6d402a'));
        $img->setImageFormat('png');
        $caminho = tempnam(sys_get_temp_dir(), 'perfil').'.png';
        file_put_contents($caminho, $img->getImageBlob());

        return new UploadedFile($caminho, 'eu.png', 'image/png', null, true);
    }

    public function test_dados_do_perfil_e_validacao(): void
    {
        $this->actingAs($this->vendedora)->get('/painel/perfil')->assertInertia(fn (AssertableInertia $p) => $p->component('Painel/Perfil')->where('perfil.nome', 'Ana Paula')->where('perfil.foto', null));
        $this->actingAs($this->vendedora)->put('/painel/perfil', ['nome' => 'A', 'telefone' => ''])->assertSessionHasErrors('nome');
        $this->actingAs($this->vendedora)->put('/painel/perfil', ['nome' => 'Ana Paula Souza', 'telefone' => '4999'])->assertSessionHasErrors('telefone');
        $this->actingAs($this->vendedora)->put('/painel/perfil', ['nome' => 'Ana Paula Souza', 'telefone' => '49999870637'])->assertSessionHasNoErrors();
        $this->assertSame('Ana Paula Souza', $this->vendedora->fresh()->name);
        $this->assertSame('(49) 99987-0637', $this->vendedora->fresh()->telefone);
    }

    public function test_foto_vira_quadrado_webp_troca_apaga_a_antiga_e_aparece_para_o_painel(): void
    {
        $this->actingAs($this->vendedora)->post('/painel/perfil/foto', ['foto' => $this->foto(900, 600)])->assertSessionHasNoErrors();
        $url = $this->vendedora->fresh()->image;
        $this->assertMatchesRegularExpression('#^/arquivos/perfis/.+\.webp$#', $url);
        $img = new Imagick($this->pasta.substr($url, strlen('/arquivos')));
        $this->assertSame([400, 400, 'WEBP'], [$img->getImageWidth(), $img->getImageHeight(), $img->getImageFormat()]);
        $this->actingAs($this->vendedora)->get('/painel/perfil')->assertInertia(fn (AssertableInertia $p) => $p->where('usuario.foto', $url));

        $this->actingAs($this->vendedora)->post('/painel/perfil/foto', ['foto' => $this->foto(300, 500)])->assertSessionHasNoErrors();
        $this->assertFileDoesNotExist($this->pasta.substr($url, strlen('/arquivos')));

        $falso = UploadedFile::fake()->createWithContent('eu.jpg', 'não é imagem');
        $this->actingAs($this->vendedora)->post('/painel/perfil/foto', ['foto' => $falso])->assertSessionHasErrors(['foto' => 'O arquivo não é uma imagem válida.']);

        $atual = $this->vendedora->fresh()->image;
        $this->actingAs($this->vendedora)->delete('/painel/perfil/foto')->assertSessionHasNoErrors();
        $this->assertNull($this->vendedora->fresh()->image);
        $this->assertFileDoesNotExist($this->pasta.substr($atual, strlen('/arquivos')));
    }

    public function test_cliente_nao_acessa(): void
    {
        $this->actingAs(User::factory()->create(['aceitouPrivacidadeEm' => now()]))->get('/painel/perfil')->assertRedirect();
    }
}
