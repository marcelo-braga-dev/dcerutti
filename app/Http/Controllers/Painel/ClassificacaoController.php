<?php

namespace App\Http\Controllers\Painel;

use App\Enums\AcaoEquipe;
use App\Enums\GrupoCategoria;
use App\Http\Controllers\Controller;
use App\Models\Categoria;
use App\Models\Marca;
use App\Models\MarcaPlanilha;
use App\Models\User;
use App\Services\Classificacoes;
use App\Services\Equipe;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** Marcas e categorias: gerente e gestor criam, editam e escolhem as do menu da loja; juntar e apagar é só do gestor. */
class ClassificacaoController extends Controller
{
    public function __construct(private Classificacoes $classificacoes, private Equipe $equipe) {}

    public function index(): Response
    {
        return Inertia::render('Painel/MarcasCategorias', [
            'marcas' => $this->lista(Marca::class), 'categorias' => $this->lista(Categoria::class),
            'grupos' => array_map(fn (GrupoCategoria $g) => ['valor' => $g->value, 'rotulo' => $g->noMenu()], GrupoCategoria::cases()),
            'nomesDaPlanilha' => MarcaPlanilha::query()->orderBy('nome')->get()->map(fn (MarcaPlanilha $n) => ['id' => $n->id, 'nome' => $n->nome, 'marcaId' => $n->marcaId, 'semMarca' => $n->semMarca])->all(),
        ]);
    }

    /** Corrige para qual marca do site um nome da planilha aponta. Vale nas próximas importações; as peças de agora não mudam. */
    public function nomeDaPlanilha(Request $request, MarcaPlanilha $nome): RedirectResponse
    {
        $id = $request->validate(['marcaId' => ['present', 'nullable', 'integer', Rule::exists('marca', 'id')]], ['marcaId.*' => 'Escolha uma marca da lista.'])['marcaId'];
        $marca = $id ? Marca::query()->findOrFail($id) : null;
        $sem = ! $marca || $marca->ehNaoInformada();
        $nome->update(['marcaId' => $sem ? null : $marca->id, 'semMarca' => $sem, 'atualizadoPorId' => $request->user()->id]);
        $this->registrar($request->user(), 'marcas', 'editada', "Na planilha, {$nome->nome} → ".($sem ? 'sem marca' : $marca->nome));

        return back()->with('sucesso', "Na planilha, {$nome->nome} agora é ".($sem ? 'sem marca' : $marca->nome).'.');
    }

    public function store(Request $request, string $tipo): RedirectResponse
    {
        $d = $this->validar($request, $tipo);
        $m = $this->tentar(fn () => $this->classificacoes->criar(self::classe($tipo), $d['nome'], $request->boolean('noMenu'), GrupoCategoria::tryFrom($d['grupo'] ?? '')));
        $this->registrar($request->user(), $tipo, 'criada', $m->nome);

        return back()->with('sucesso', "{$m->nome} foi criada.");
    }

    public function update(Request $request, string $tipo, int $id): RedirectResponse
    {
        $m = $this->achar($tipo, $id);
        $antes = $m->nome;
        $d = $this->validar($request, $tipo);
        $this->tentar(fn () => $this->classificacoes->salvar($m, $d['nome'], GrupoCategoria::tryFrom($d['grupo'] ?? '')));
        if ($m->wasChanged()) {
            $this->registrar($request->user(), $tipo, 'editada', $m->nome === $antes ? "{$m->nome}: mudou de grupo" : "{$antes} → {$m->nome}");
        }

        return back()->with('sucesso', "{$m->nome} foi salva.");
    }

    public function menu(Request $request, string $tipo, int $id): RedirectResponse
    {
        $m = $this->achar($tipo, $id);
        $noMenu = (bool) $request->validate(['noMenu' => ['required', 'boolean']])['noMenu'];
        $this->tentar(fn () => $this->classificacoes->mostrarNoMenu($m, $noMenu));
        if ($m->wasChanged()) {
            $this->registrar($request->user(), $tipo, 'editada', $m->nome.($noMenu ? ': entrou no menu da loja' : ': saiu do menu da loja'));
        }

        return back();
    }

    public function juntar(Request $request, string $tipo, int $id): RedirectResponse
    {
        $m = $this->achar($tipo, $id);
        $destino = $this->achar($tipo, (int) $request->validate(['destinoId' => ['required', 'integer']], ['destinoId.*' => 'Escolha qual fica.'])['destinoId']);
        $pecas = $this->tentar(fn () => $this->classificacoes->juntar($m, $destino));
        $this->registrar($request->user(), $tipo, 'apagada', "{$m->nome}: juntada com {$destino->nome} ({$pecas} ".($pecas === 1 ? 'peça' : 'peças').')');

        return back()->with('sucesso', "{$m->nome} agora faz parte de {$destino->nome}.");
    }

    public function destroy(Request $request, string $tipo, int $id): RedirectResponse
    {
        $m = $this->achar($tipo, $id);
        $pecas = $this->tentar(fn () => $this->classificacoes->apagar($m));
        $destino = $pecas ? " ({$pecas} ".($pecas === 1 ? 'peça foi' : 'peças foram').' para "'.Marca::NAO_INFORMADA.'")' : '';
        $this->registrar($request->user(), $tipo, 'apagada', $m->nome.$destino);

        return back()->with('sucesso', "{$m->nome} foi apagada{$destino}.");
    }

    /** @return class-string<Marca|Categoria> */
    private static function classe(string $tipo): string
    {
        return $tipo === 'marcas' ? Marca::class : Categoria::class;
    }

    private function achar(string $tipo, int $id): Marca|Categoria
    {
        return self::classe($tipo)::query()->findOrFail($id);
    }

    /**
     * @param  class-string<Marca|Categoria>  $classe
     * @return list<array<string, mixed>>
     */
    private function lista(string $classe): array
    {
        return $classe::query()->orderBy('nome')->withCount([
            'produtos', 'cupons',
            'produtos as emEstoque' => fn ($q) => $q->where('ativo', true)->whereHas('variantes', fn ($v) => $v->whereColumn('estoque', '>', 'reservado')),
        ])->get()->map(fn (Marca|Categoria $m) => [
            'id' => $m->id, 'nome' => $m->nome, 'noMenu' => $m->noMenu, 'grupo' => $m instanceof Categoria ? $m->grupo?->value : null,
            'pecas' => (int) $m->produtos_count, 'emEstoque' => (int) $m->emEstoque, 'cupons' => (int) $m->cupons_count, 'fixa' => Classificacoes::fixa($m),
            'semMarca' => $m instanceof Marca && $m->ehNaoInformada(),
        ])->all();
    }

    /** @return array{nome: string, grupo?: string|null} */
    private function validar(Request $request, string $tipo): array
    {
        $max = $tipo === 'marcas' ? Classificacoes::TAMANHO_MARCA : Classificacoes::TAMANHO_CATEGORIA;

        return $request->validate(['nome' => ['required', 'string', 'min:2', "max:{$max}"], 'grupo' => ['nullable', Rule::enum(GrupoCategoria::class)]], [
            'nome.max' => "No máximo {$max} letras.", 'nome.*' => 'Escreva o nome.', 'grupo.*' => 'Escolha um grupo da lista.',
        ]);
    }

    /** @param 'criada'|'editada'|'apagada' $oQue */
    private function registrar(User $u, string $tipo, string $oQue, string $descricao): void
    {
        $this->equipe->registrar($u->id, AcaoEquipe::from(($tipo === 'marcas' ? 'marca' : 'categoria')."_{$oQue}")->value, ['descricao' => $descricao]);
    }
}
