<?php

namespace Tests\Feature;

use App\Models\AtividadeEquipe;
use App\Models\HistoricoPreco;
use App\Models\Marca;
use App\Models\Notificacao;
use App\Models\Produto;
use App\Models\Promocao;
use App\Models\User;
use App\Services\Promocoes;
use App\Support\Datas;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use Tests\Concerns\MundoDeTeste;
use Tests\TestCase;

class PromocoesTest extends TestCase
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
    private function dados(array $extra = []): array
    {
        return ['tipo' => 'promocao', 'nome' => 'Liquida', 'percentual' => 20, 'final90' => false, 'inicio' => '', 'fim' => '', 'filtros' => ['marcaId' => (string) Marca::query()->value('id')], 'excluidos' => [], ...$extra];
    }

    private function preco(Produto $p): float
    {
        return (float) $p->fresh()->preco;
    }

    private static function local(\DateTimeInterface $d): string
    {
        return \Carbon\CarbonImmutable::instance($d)->setTimezone(Datas::FUSO)->format('Y-m-d\TH:i');
    }

    public function test_promocao_na_hora_volta_os_precos_ao_encerrar_e_respeita_quem_mudou_no_meio(): void
    {
        $a = $this->produtoDeTeste(['M' => 2], 100)['produto'];
        $b = $this->produtoDeTeste(['M' => 2], 50)['produto'];
        $fora = $this->produtoDeTeste(['M' => 2], 80)['produto'];

        $previa = $this->actingAs($this->gerente)->postJson('/painel/promocoes/previa', $this->dados())->json();
        $this->assertSame([true, 3], [$previa['ok'], count($previa['itens'])]);
        $this->assertSame(80.0, (float) collect($previa['itens'])->firstWhere('id', $a->id)['por']);

        $this->actingAs($this->gerente)->post('/painel/promocoes', $this->dados(['excluidos' => [$fora->id]]))->assertSessionHasNoErrors()->assertRedirect();
        $promo = Promocao::query()->firstOrFail();
        $this->assertSame(['ativa', 2], [$promo->status->value, $promo->itens()->count()]);
        $this->assertSame([80.0, 40.0, 80.0], [$this->preco($a), $this->preco($b), $this->preco($fora)]);
        $this->assertSame(100.0, (float) $a->fresh()->precoCheio, 'o "de" continua o preço cheio');
        $this->assertSame(['promocao', $this->gerente->id], [HistoricoPreco::query()->where('produtoId', $a->id)->value('origem')->value, HistoricoPreco::query()->where('produtoId', $a->id)->value('usuarioId')]);
        $this->assertSame('Liquida: -20% em 2 peças, a partir de agora, sem data de fim', AtividadeEquipe::query()->where('tipo', 'promocao_criada')->value('descricao'));

        // Na ficha: o aviso da promoção e o histórico de preço.
        $this->actingAs($this->gerente)->get("/painel/produtos/{$a->id}")->assertInertia(fn (AssertableInertia $x) => $x
            ->where('promocao.nome', 'Liquida')->where('promocao.ativa', true)->where('historicoPreco.0.origem', 'Promoção')->where('historicoPreco.0.promocao.nome', 'Liquida'));

        // A gestora muda o preço de B durante a promoção: o fim não mexe em B.
        $b->update(['preco' => 45]);
        $this->actingAs($this->gerente)->post("/painel/promocoes/{$promo->id}/encerrar")->assertSessionHasNoErrors();
        $this->assertSame([100.0, 45.0], [$this->preco($a), $this->preco($b)]);
        $this->assertSame(['voltou', 'mantido'], [$promo->itens()->where('produtoId', $a->id)->value('situacao')->value, $promo->itens()->where('produtoId', $b->id)->value('situacao')->value]);
        $this->assertSame('encerrada', $promo->fresh()->status->value);
        $this->assertSame('Liquida: encerrada; 1 peças voltaram ao preço de antes', AtividadeEquipe::query()->where('tipo', 'promocao_encerrada')->value('descricao'));
    }

    public function test_promocao_agendada_liga_e_desliga_pela_agenda(): void
    {
        $a = $this->produtoDeTeste(['M' => 2], 99.9)['produto'];
        $inicio = now()->addDay();
        $this->actingAs($this->gerente)->post('/painel/promocoes', $this->dados(['final90' => true, 'inicio' => self::local($inicio), 'fim' => self::local($inicio->copy()->addDays(2))]))->assertSessionHasNoErrors();
        $promo = Promocao::query()->firstOrFail();
        $this->assertSame(['agendada', 99.9], [$promo->status->value, $this->preco($a)]);

        $agenda = app(Promocoes::class);
        $this->assertSame(['ativadas' => 0, 'encerradas' => 0], $agenda->rodarAgenda());
        $this->travelTo($inicio->copy()->addMinute());
        $this->assertSame(['ativadas' => 1, 'encerradas' => 0], $agenda->rodarAgenda());
        $this->assertSame(79.9, $this->preco($a), '20% de 99,90 = 79,92 → terminado em ,90 para baixo');
        $this->travelTo($inicio->copy()->addDays(2)->addMinute());
        $this->assertSame(['ativadas' => 0, 'encerradas' => 1], $agenda->rodarAgenda());
        $this->assertSame(99.9, $this->preco($a));
        $this->assertSame(2, HistoricoPreco::query()->where('produtoId', $a->id)->count());
    }

    public function test_peca_em_outra_promocao_ou_ja_mais_barata_fica_de_fora_e_cancelar_agendada_nao_mexe_em_preco(): void
    {
        $a = $this->produtoDeTeste(['M' => 2], 100)['produto'];
        $barata = $this->produtoDeTeste(['M' => 2], 100)['produto'];
        $barata->update(['preco' => 70]);
        $this->actingAs($this->gerente)->post('/painel/promocoes', $this->dados(['inicio' => self::local(now()->addDay())]))->assertSessionHasNoErrors();
        $agendada = Promocao::query()->firstOrFail();

        $previa = $this->actingAs($this->gestora)->postJson('/painel/promocoes/previa', $this->dados(['nome' => 'Outra']))->json();
        $this->assertSame([], $previa['itens']);
        $this->assertEqualsCanonicalizing(['Já está na promoção "Liquida"', 'O preço atual já é menor ou igual'], array_column($previa['pulados'], 'motivo'));
        $this->actingAs($this->gestora)->post('/painel/promocoes', $this->dados(['nome' => 'Outra']))->assertSessionHasErrors(['erro' => 'Nenhuma peça entra: confira os filtros e o percentual.']);

        $this->actingAs($this->gerente)->post("/painel/promocoes/{$agendada->id}/encerrar")->assertSessionHasNoErrors();
        $this->assertSame(['cancelada', 100.0], [$agendada->fresh()->status->value, $this->preco($a)]);
    }

    public function test_reajuste_em_lote_muda_preco_e_preco_cheio_na_hora(): void
    {
        $a = $this->produtoDeTeste(['M' => 2], 100)['produto'];
        $promo = $this->produtoDeTeste(['M' => 2], 100)['produto'];
        $promo->update(['preco' => 80]);
        $this->actingAs($this->gerente)->post('/painel/promocoes', $this->dados(['tipo' => 'reajuste', 'nome' => 'Reajuste de março', 'percentual' => 10, 'final90' => true]))->assertSessionHasNoErrors();
        $this->assertSame([109.9, 109.9], [(float) $a->fresh()->preco, (float) $a->fresh()->precoCheio]);
        $this->assertSame([87.9, 109.9], [(float) $promo->fresh()->preco, (float) $promo->fresh()->precoCheio], 'a peça em promoção sobe junto, mantendo o desconto');
        $r = Promocao::query()->firstOrFail();
        $this->assertSame(['reajuste', 'encerrada'], [$r->tipo->value, $r->status->value]);
        $this->assertSame('reajuste', HistoricoPreco::query()->where('produtoId', $a->id)->value('origem')->value);
        $this->assertSame('Reajuste de março: +10% em 2 peças', AtividadeEquipe::query()->where('tipo', 'reajuste_aplicado')->value('descricao'));
        // Reajuste não tem como encerrar.
        $this->actingAs($this->gerente)->post("/painel/promocoes/{$r->id}/encerrar")->assertNotFound();
    }

    public function test_preco_abaixo_do_custo_avisa_so_o_gestor_e_vendedor_nao_entra(): void
    {
        $a = $this->produtoDeTeste(['M' => 2], 100, 85)['produto'];
        $this->actingAs($this->gerente)->post('/painel/promocoes', $this->dados(['percentual' => 30]))->assertSessionHasNoErrors();
        $this->assertSame(70.0, $this->preco($a));
        $alerta = Notificacao::query()->where('tipo', 'preco_abaixo_custo')->get();
        $this->assertSame([$this->gestora->id], $alerta->pluck('usuarioId')->all());
        $this->assertStringContainsString('pela promoção "Liquida"', $alerta->first()->texto);

        $this->actingAs($this->vendedora)->get('/painel/promocoes')->assertRedirect('/painel');
        $this->actingAs($this->vendedora)->postJson('/painel/promocoes/previa', $this->dados())->assertForbidden();
    }

    public function test_validacao_do_formulario(): void
    {
        $this->produtoDeTeste(['M' => 2], 100);
        $this->actingAs($this->gerente)->post('/painel/promocoes', $this->dados(['nome' => '', 'percentual' => 95]))->assertSessionHasErrors(['nome', 'percentual']);
        $inicio = now()->addDay();
        $this->actingAs($this->gerente)->post('/painel/promocoes', $this->dados(['inicio' => self::local($inicio), 'fim' => self::local($inicio->copy()->subHour())]))->assertSessionHasErrors(['fim' => 'O fim precisa ser depois do início.']);
        $this->actingAs($this->gerente)->post('/painel/promocoes', $this->dados(['inicio' => self::local(now()->subDay())]))->assertSessionHasErrors('inicio');
        $this->assertSame(0, Promocao::query()->count());
    }
}
