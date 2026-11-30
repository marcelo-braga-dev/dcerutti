<?php

namespace App\Http\Controllers\Loja;

use App\Http\Controllers\Controller;
use App\Services\Catalogo;
use App\Support\FiltroCatalogo;
use App\Support\Pecas;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** Sugestões da busca instantânea do cabeçalho (docs/30): até 6 peças e as categorias cujo nome casa com o termo. */
class BuscaController extends Controller
{
    private const PECAS = 6;

    private const CATEGORIAS = 4;

    public function __invoke(Request $request, Catalogo $catalogo): JsonResponse
    {
        $q = mb_substr(trim((string) $request->query('q')), 0, 80);
        if (mb_strlen($q) < 2) {
            return response()->json(['pecas' => [], 'categorias' => [], 'total' => 0]);
        }
        $lista = $catalogo->lista();
        $r = FiltroCatalogo::filtrar($lista, [...FiltroCatalogo::VAZIOS, 'q' => $q]);
        $termo = Pecas::normalizar($q);
        $categorias = [];
        foreach ($lista as $p) {
            if (isset($categorias[$p['categoriaSlug']]) || ! str_contains(Pecas::normalizar($p['categoria']), $termo)) {
                continue;
            }
            $categorias[$p['categoriaSlug']] = ['rotulo' => $p['categoria'], 'href' => "/catalogo?categoria={$p['categoriaSlug']}"];
        }

        return response()->json([
            'pecas' => array_map(fn (array $p) => [
                'referencia' => $p['referencia'], 'nome' => $p['nome'], 'marca' => $p['marca'], 'cor' => $p['cor'],
                'preco' => $p['preco'], 'precoCheio' => $p['precoCheio'], 'imagem' => $p['imagens'][0] ?? null,
                'disponivel' => FiltroCatalogo::emEstoque($p),
            ], array_slice($r['produtos'], 0, self::PECAS)),
            'categorias' => array_slice(array_values($categorias), 0, self::CATEGORIAS),
            'total' => $r['total'],
        ], 200, ['Cache-Control' => 'private, max-age=30']);
    }
}
