<?php

namespace App\Services;

use App\Enums\AreaAlteracao;
use App\Enums\GrupoCategoria;
use App\Exceptions\ErroNegocio;
use App\Models\Categoria;
use App\Models\CupomCategoria;
use App\Models\CupomMarca;
use App\Models\Marca;
use App\Models\Produto;
use App\Services\Importacao\MarcasDaPlanilha;
use App\Support\Pecas;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Marcas e categorias do catálogo. A importação da planilha acha as duas pelo nome: renomear ou juntar atualiza a regra de
 * cada fornecedor (marca) e os nomes da planilha (categoria), senão a próxima importação criaria a antiga de novo. O slug
 * não muda ao renomear, para os links da loja continuarem valendo.
 */
class Classificacoes
{
    /** O limite da marca é o mesmo da importação (ImportacaoController::limparRegras). */
    public const TAMANHO_MARCA = 40;

    public const TAMANHO_CATEGORIA = 60;

    /** Marcas que a importação usa no código (PlanilhaEstoque::marcaDoProduto): não mudam de nome nem saem. */
    private const MARCAS_FIXAS = ['Hering', 'Hering Intimates'];

    public function __construct(private Config $config, private Catalogo $catalogo) {}

    public static function fixa(Marca|Categoria $m): bool
    {
        return $m instanceof Marca && ($m->ehNaoInformada() || in_array($m->nome, self::MARCAS_FIXAS, true));
    }

    /** @param class-string<Marca|Categoria> $classe */
    public function criar(string $classe, string $nome, bool $noMenu, ?GrupoCategoria $grupo = null): Marca|Categoria
    {
        $nome = $this->nomeLivre($classe, $nome);
        $base = Str::slug($nome) ?: 'item';
        $slug = $base;
        for ($n = 2; $classe::query()->where('slug', $slug)->exists(); $n++) {
            $slug = "{$base}-{$n}";
        }

        return DB::transaction(function () use ($classe, $nome, $slug, $noMenu, $grupo) {
            if ($classe === Categoria::class) {
                $this->liberarNomeDaPlanilha($nome);
            }

            return $classe::query()->create(['nome' => $nome, 'slug' => $slug, 'noMenu' => $noMenu, ...($classe === Categoria::class ? ['grupo' => $grupo] : [])]);
        });
    }

    /** Muda o nome e, na categoria, o grupo. */
    public function salvar(Marca|Categoria $m, string $nome, ?GrupoCategoria $grupo = null): void
    {
        $nome = $this->nomeLivre($m::class, $nome, $m->id);
        if ($nome !== $m->nome) {
            $this->recusarFixa($m, 'mudar de nome');
        }
        DB::transaction(function () use ($m, $nome, $grupo) {
            if ($nome !== $m->nome) {
                $this->avisarImportacao($m, $nome);
                if ($m instanceof Marca) {
                    MarcasDaPlanilha::seguir($m, $m);
                }
            }
            $m->update(['nome' => $nome, ...($m instanceof Categoria ? ['grupo' => $grupo] : [])]);
        });
        $this->catalogo->invalidar();
    }

    public function mostrarNoMenu(Marca|Categoria $m, bool $noMenu): void
    {
        if ($noMenu && $m instanceof Marca && $m->ehNaoInformada()) {
            throw new ErroNegocio('As peças sem marca não entram no menu da loja.');
        }
        $m->update(['noMenu' => $noMenu]);
        $this->catalogo->invalidar();
    }

    /** Passa peças, cupons e nomes da importação para a outra e apaga esta. Devolve quantas peças mudaram. */
    public function juntar(Marca|Categoria $m, Marca|Categoria $destino): int
    {
        if ($m->is($destino)) {
            throw new ErroNegocio('Escolha outra para receber as peças.');
        }
        $this->recusarFixa($m, 'sair do catálogo');
        [$coluna, $cuponsDe] = $m instanceof Marca ? ['marcaId', CupomMarca::class] : ['categoriaId', CupomCategoria::class];
        $pecas = DB::transaction(function () use ($m, $destino, $coluna, $cuponsDe) {
            $mudam = Produto::query()->where($coluna, $m->id)->pluck('id');
            $pecas = Produto::query()->where($coluna, $m->id)->update([$coluna => $destino->id]);
            $campo = ['campo' => $m instanceof Marca ? 'Marca' : 'Categoria', 'de' => $m->nome, 'para' => $destino->nome];
            HistoricoDeAlteracoes::produtos(AreaAlteracao::Produto, $mudam->map(fn ($id) => ['produtoId' => $id, 'campos' => [$campo], 'detalhe' => "{$m->nome} saiu do catálogo"])->all(), auth()->id());
            $cupons = $cuponsDe::query()->where($coluna, $m->id)->pluck('cupomId');
            $cuponsDe::query()->insertOrIgnore($cupons->map(fn ($id) => ['cupomId' => $id, $coluna => $destino->id])->all());
            $this->avisarImportacao($m, $destino->nome);
            if ($m instanceof Marca && $destino instanceof Marca) {
                MarcasDaPlanilha::seguir($m, $destino);
            }
            $m->delete();

            return $pecas;
        });
        $this->catalogo->invalidar();

        return $pecas;
    }

    /**
     * As peças da marca passam para "Marca não informada"; a categoria só sai sem peças. Com cupom, nenhuma sai: um cupom
     * que perde a única marca ou categoria passaria a valer para a loja inteira. Devolve quantas peças mudaram.
     */
    public function apagar(Marca|Categoria $m): int
    {
        $this->recusarFixa($m, 'sair do catálogo');
        if ($m->cupons()->exists()) {
            throw new ErroNegocio("Há cupom ligado a {$m->nome}. Tire {$m->nome} do cupom antes de apagar.");
        }
        if ($m instanceof Marca) {
            return $this->juntar($m, Marca::naoInformada());
        }
        if ($m->produtos()->exists()) {
            throw new ErroNegocio("{$m->nome} ainda tem peças. Use “Juntar” para passar as peças para outra.");
        }
        DB::transaction(function () use ($m) {
            $this->gravarNomesDaPlanilha(array_filter($this->nomesDaPlanilha(), fn ($nome) => $nome !== $m->nome));
            $m->delete();
        });

        return 0;
    }

    /** Categoria que a planilha reconhece (sem acento) → nome atual. @return array<string, string> */
    public function nomesDaPlanilha(): array
    {
        return (array) ($this->config->get('categoriasDaPlanilha') ?? []);
    }

    private function recusarFixa(Marca|Categoria $m, string $acao): void
    {
        if (self::fixa($m)) {
            throw new ErroNegocio("{$m->nome} não pode {$acao}: ".($m instanceof Marca && $m->ehNaoInformada() ? 'é a marca das peças sem marca.' : 'a importação da planilha usa este nome.'));
        }
    }

    /** @param class-string<Marca|Categoria> $classe */
    private function nomeLivre(string $classe, string $nome, ?int $menos = null): string
    {
        $nome = Str::squish($nome);
        $igual = $classe::query()->when($menos, fn ($q) => $q->whereKeyNot($menos))->pluck('nome')->first(fn ($n) => Pecas::normalizar($n) === Pecas::normalizar($nome));
        if ($igual !== null) {
            throw new ErroNegocio("Já existe {$igual}.");
        }

        return $nome;
    }

    private function avisarImportacao(Marca|Categoria $m, string $nome): void
    {
        if ($m instanceof Categoria) {
            $this->liberarNomeDaPlanilha($nome);
            $seguem = array_map(fn ($atual) => $atual === $m->nome ? $nome : $atual, $this->nomesDaPlanilha());
            $de = Pecas::normalizar($m->nome);
            $this->gravarNomesDaPlanilha($de === Pecas::normalizar($nome) ? $seguem : [...$seguem, $de => $nome]);

            return;
        }
        $regras = (array) ($this->config->get('fornecedores') ?? []);
        $this->config->salvar(['fornecedores' => array_map(fn ($r) => Pecas::normalizar((string) $r['marca']) === Pecas::normalizar($m->nome) ? [...$r, 'marca' => $nome] : $r, $regras)]);
    }

    /** Um nome que volta a existir como categoria deixa de apontar para outra. */
    private function liberarNomeDaPlanilha(string $nome): void
    {
        $nomes = $this->nomesDaPlanilha();
        if (isset($nomes[Pecas::normalizar($nome)])) {
            unset($nomes[Pecas::normalizar($nome)]);
            $this->gravarNomesDaPlanilha($nomes);
        }
    }

    /** @param array<string, string> $nomes */
    private function gravarNomesDaPlanilha(array $nomes): void
    {
        $this->config->salvar(['categoriasDaPlanilha' => $nomes]);
    }
}
