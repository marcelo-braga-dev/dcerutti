<?php

namespace App\Http\Controllers\Painel;

use App\Enums\Genero;
use App\Enums\StatusPromocao;
use App\Enums\TipoPromocao;
use App\Exceptions\ErroNegocio;
use App\Http\Controllers\Controller;
use App\Models\Categoria;
use App\Models\Marca;
use App\Models\Promocao;
use App\Services\Promocoes;
use App\Support\Datas;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Promoções agendadas e reajustes de preço em lote (docs/06), para o gerente e o gestor. */
class PromocaoController extends Controller
{
    public function __construct(private Promocoes $promocoes) {}

    public function index(): Response
    {
        $lista = Promocao::query()->with('criadoPor:id,name')->withCount('itens')->orderByRaw("FIELD(status, 'ativa', 'agendada', 'encerrada', 'cancelada')")->orderByDesc('inicioEm')->limit(100)->get();

        return Inertia::render('Painel/Promocoes/Index', ['promocoes' => $lista->map(fn (Promocao $p) => self::resumo($p))->all()]);
    }

    public function create(): Response
    {
        return Inertia::render('Painel/Promocoes/Nova', [...Promocoes::opcoes(), 'maxPecas' => Promocoes::MAX_PECAS]);
    }

    /** A prévia da tela: as peças que entram (de → por) e as que ficam de fora. */
    public function previa(Request $request): JsonResponse
    {
        try {
            return response()->json(['ok' => true, ...$this->promocoes->previa($this->dados($request, false))]);
        } catch (ErroNegocio $e) {
            return response()->json(['ok' => false, 'erro' => $e->getMessage()]);
        } catch (ValidationException $e) {
            return response()->json(['ok' => false, 'erro' => collect($e->errors())->flatten()->first()]);
        }
    }

    public function store(Request $request): RedirectResponse
    {
        $d = $this->dados($request, true);
        $p = $this->tentar(fn () => $this->promocoes->criar($request->user(), $d));
        $msg = match (true) {
            $p->tipo === TipoPromocao::Reajuste => 'Reajuste aplicado.',
            $p->status === StatusPromocao::Ativa => 'Promoção no ar.',
            default => 'Promoção agendada para '.Promocoes::dataHora($p->inicioEm).'.',
        };

        return redirect("/painel/promocoes/{$p->id}")->with('sucesso', $msg);
    }

    public function show(int $id): Response
    {
        $p = Promocao::query()->with(['criadoPor:id,name', 'itens.produto:id,referencia,nome,preco,precoCheio'])->withCount('itens')->findOrFail($id);

        return Inertia::render('Painel/Promocoes/Show', [
            'promocao' => self::resumo($p),
            'itens' => $p->itens->sortBy(fn ($i) => $i->produto?->nome)->values()->map(fn ($i) => [
                'produtoId' => $i->produtoId, 'referencia' => $i->produto?->referencia, 'nome' => $i->produto?->nome, 'de' => (float) $i->precoDe, 'por' => (float) $i->precoPor,
                'atual' => $i->produto ? (float) $i->produto->preco : null, 'situacao' => $i->situacao->value,
            ])->all(),
        ]);
    }

    /** Encerra uma promoção ativa (os preços voltam) ou cancela uma agendada. */
    public function encerrar(Request $request, int $id): RedirectResponse
    {
        $p = Promocao::query()->where('tipo', TipoPromocao::Promocao)->findOrFail($id);
        $agendada = $p->status === StatusPromocao::Agendada;
        $this->tentar(fn () => $this->promocoes->encerrar($p, $request->user()));

        return back()->with('sucesso', $agendada ? 'Promoção cancelada.' : 'Promoção encerrada: os preços voltaram.');
    }

    /** @return array<string, mixed> */
    private static function resumo(Promocao $p): array
    {
        $contagem = $p->relationLoaded('itens') ? $p->itens->countBy(fn ($i) => $i->situacao->value)->all() : [];

        return [
            'id' => $p->id, 'tipo' => $p->tipo->value, 'nome' => $p->nome, 'percentual' => (float) $p->percentual, 'final90' => $p->final90, 'status' => $p->status->value,
            'inicio' => Promocoes::dataHora($p->inicioEm), 'fim' => $p->fimEm ? Promocoes::dataHora($p->fimEm) : null, 'encerrada' => $p->encerradaEm ? Promocoes::dataHora($p->encerradaEm) : null,
            'filtros' => $p->filtros, 'pecas' => $p->itens_count, 'criadoPor' => $p->criadoPor?->name, 'contagem' => $contagem,
        ];
    }

    /**
     * Lê e confere o formulário (prévia e confirmação usam o mesmo).
     *
     * @return array<string, mixed>
     */
    private function dados(Request $request, bool $completo): array
    {
        $tipo = TipoPromocao::tryFrom((string) $request->input('tipo')) ?? TipoPromocao::Promocao;
        $promo = $tipo === TipoPromocao::Promocao;
        $v = $request->validate([
            'tipo' => ['required', Rule::enum(TipoPromocao::class)],
            'nome' => [$completo ? 'required' : 'nullable', 'string', 'max:80'],
            'percentual' => ['required', 'numeric', $promo ? 'min:1' : 'min:-50', $promo ? 'max:90' : 'max:100', Rule::notIn([0])],
            'final90' => ['boolean'],
            'inicio' => ['nullable', 'date_format:Y-m-d\TH:i'], 'fim' => ['nullable', 'date_format:Y-m-d\TH:i'],
            'filtros' => ['array'], 'filtros.marcaId' => ['nullable', 'integer'], 'filtros.categoriaId' => ['nullable', 'integer'],
            'filtros.fornecedor' => ['nullable', 'string', 'max:80'], 'filtros.genero' => ['nullable', Rule::enum(Genero::class)], 'filtros.q' => ['nullable', 'string', 'max:60'],
            'excluidos' => ['array', 'max:'.Promocoes::MAX_PECAS], 'excluidos.*' => ['integer'],
        ], [
            'nome.required' => 'Dê um nome (ex.: Liquida de inverno).', 'percentual.required' => 'Informe o percentual.', 'percentual.not_in' => 'O percentual não pode ser zero.',
            'percentual.min' => $promo ? 'O desconto vai de 1% a 90%.' : 'A baixa vai até -50%.', 'percentual.max' => $promo ? 'O desconto vai de 1% a 90%.' : 'O aumento vai até 100%.',
        ]);
        $ler = fn (?string $s) => $s ? CarbonImmutable::createFromFormat('Y-m-d\TH:i', $s, Datas::FUSO)->utc() : null;
        $inicio = $promo ? $ler($v['inicio'] ?? null) : null;
        $fim = $promo ? $ler($v['fim'] ?? null) : null;
        if ($completo && $promo) {
            if ($inicio && $inicio < now()->subMinutes(5)) {
                throw ValidationException::withMessages(['inicio' => 'O início já passou: deixe em branco para começar agora.']);
            }
            if ($fim && $fim <= ($inicio ?? now())) {
                throw ValidationException::withMessages(['fim' => 'O fim precisa ser depois do início.']);
            }
        }
        $f = array_filter((array) ($v['filtros'] ?? []), fn ($x) => $x !== null && $x !== '');
        $partes = array_filter([
            isset($f['marcaId']) ? Marca::query()->whereKey($f['marcaId'])->value('nome') : null,
            isset($f['categoriaId']) ? Categoria::query()->whereKey($f['categoriaId'])->value('nome') : null,
            $f['fornecedor'] ?? null, isset($f['genero']) ? ucfirst($f['genero']) : null, isset($f['q']) ? "\"{$f['q']}\"" : null,
        ]);

        return [
            'tipo' => $tipo, 'nome' => trim((string) ($v['nome'] ?? '')), 'percentual' => (float) $v['percentual'], 'final90' => (bool) ($v['final90'] ?? false),
            'inicio' => $inicio, 'fim' => $fim, 'filtros' => $f, 'excluidos' => array_map('intval', $v['excluidos'] ?? []),
            'resumoFiltros' => $partes ? implode(' · ', $partes) : 'Todo o catálogo ativo',
        ];
    }
}
