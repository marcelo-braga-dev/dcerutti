<?php

namespace App\Http\Controllers\Painel;

use App\Http\Controllers\Controller;
use App\Models\AvisoEstoque;
use App\Models\User;
use App\Support\Escopo;
use App\Support\Pecas;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * "Avise-me quando chegar" (docs/31, L4), lado da equipe: quem pediu aviso de um tamanho esgotado. Os que já voltaram
 * ao estoque ficam no alto, com o botão do WhatsApp; os que seguem esgotados mostram a procura para a reposição.
 */
class AvisoEstoqueController extends Controller
{
    /** Avisos em aberto do escopo da pessoa (a vendedora vê as clientes dela). */
    private static function abertos(User $u): Builder
    {
        return AvisoEstoque::query()->whereNull('avisadoEm')
            ->whereHas('cliente', fn ($q) => Escopo::vendedor($q, $u));
    }

    /** Quantos avisos já podem ser dados (a peça voltou): contador do menu. */
    public static function prontos(User $u): int
    {
        return self::abertos($u)->whereHas('variante', fn ($q) => $q->whereColumn('estoque', '>', 'reservado')->whereHas('produto', fn ($p) => $p->where('ativo', true)))->count();
    }

    public function index(Request $request): Response
    {
        $u = $request->user();
        $avisos = self::abertos($u)->with(['cliente:id,nome,telefone,vendedorId', 'cliente.vendedor:id,name', 'variante.produto:id,nome,referencia,cor,ativo', 'variante.produto.imagens' => fn ($q) => $q->orderBy('ordem')])
            ->orderBy('criadoEm')->get();
        $linhas = $avisos->filter(fn (AvisoEstoque $a) => $a->variante?->produto)->map(function (AvisoEstoque $a) {
            $v = $a->variante;
            $p = $v->produto;

            return [
                'id' => $a->id, 'criadoEm' => $a->criadoEm->toIso8601String(),
                'cliente' => ['id' => $a->cliente->id, 'nome' => $a->cliente->nome, 'telefone' => $a->cliente->telefone, 'vendedor' => $a->cliente->vendedor?->name],
                'peca' => ['nome' => $p->nome, 'referencia' => $p->referencia, 'cor' => $p->cor, 'imagem' => $p->imagens->first()?->url, 'tamanho' => Pecas::normalizarTamanho($v->tamanho)],
                'disponivel' => $p->ativo ? max(0, $v->estoque - $v->reservado) : 0,
            ];
        })->values();

        return Inertia::render('Painel/AvisosEstoque', [
            'prontos' => $linhas->where('disponivel', '>', 0)->values(),
            'esperando' => $linhas->where('disponivel', 0)->values(),
            'gestor' => $u->ehGestor(),
        ]);
    }

    /** "Avisei": sai da lista (a cliente foi chamada). */
    public function avisado(Request $request, int $id): RedirectResponse
    {
        $a = self::abertos($request->user())->whereKey($id)->firstOrFail();
        $a->update(['avisadoEm' => now()]);

        return back()->with('sucesso', 'Aviso marcado como dado.');
    }
}
