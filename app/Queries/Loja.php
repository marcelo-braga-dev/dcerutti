<?php

namespace App\Queries;

use App\Enums\GrupoCategoria;
use App\Enums\Papel;
use App\Models\AvisoEstoque;
use App\Models\Cliente;
use App\Models\Favorito;
use App\Models\User;
use App\Services\Config;
use App\Support\Contato;
use App\Support\FiltroCatalogo;

/** Consultas da loja e da conta da cliente (src/server/consultas/clientes.ts, parte da loja). */
class Loja
{
    public function __construct(private Config $config) {}

    /**
     * Peça como o card da vitrine precisa (sem descrição, destaques, composição e vídeos).
     *
     * @param  array<string, mixed>  $p
     * @return array<string, mixed>
     */
    public static function cartao(array $p): array
    {
        return [
            'id' => $p['id'], 'referencia' => $p['referencia'], 'nome' => $p['nome'], 'marca' => $p['marca'], 'marcaSlug' => $p['marcaSlug'],
            'categoria' => $p['categoria'], 'categoriaSlug' => $p['categoriaSlug'], 'genero' => $p['genero'], 'cor' => $p['cor'],
            'preco' => $p['preco'], 'precoCheio' => $p['precoCheio'], 'imperdivel' => $p['imperdivel'], 'imagens' => array_slice($p['imagens'], 0, 2),
            'variantes' => $p['variantes'], 'modelo' => $p['modelo'] ?? null, 'corNome' => $p['corNome'] ?? null, 'cores' => $p['cores'] ?? [],
        ];
    }

    /**
     * Menu do celular e atalhos da busca: as 10 categorias com mais peças disponíveis.
     *
     * @param  list<array<string, mixed>>  $lista
     * @return list<array{rotulo: string, href: string}>
     */
    public static function atalhos(array $lista): array
    {
        $porCategoria = [];
        foreach ($lista as $p) {
            if (! FiltroCatalogo::emEstoque($p)) {
                continue;
            }
            $porCategoria[$p['categoriaSlug']] ??= ['rotulo' => $p['categoria'], 'href' => "/catalogo?categoria={$p['categoriaSlug']}", 'n' => 0];
            $porCategoria[$p['categoriaSlug']]['n']++;
        }
        $l = array_values($porCategoria);
        usort($l, fn ($a, $b) => $b['n'] <=> $a['n']);

        return array_map(fn ($c) => ['rotulo' => $c['rotulo'], 'href' => $c['href']], array_slice($l, 0, 10));
    }

    /**
     * Menu da loja: por gênero, as categorias em grupos; e as marcas, escolhidas no painel
     * (Marcas e categorias). Só entra o que tem peça disponível, com mais
     * modelos primeiro. Unissex tem endereço próprio.
     *
     * @param  list<array<string, mixed>>  $lista
     * @return array{feminino: array<string, mixed>, masculino: array<string, mixed>, unissex: bool, marcas: list<array{rotulo: string, href: string}>}
     */
    public static function menu(array $lista): array
    {
        $generos = ['feminino' => [], 'masculino' => []];
        $marcas = [];
        $somar = function (?array &$c, array $p, string $rotulo, string $href): void {
            $c ??= ['rotulo' => $rotulo, 'href' => $href, 'modelos' => [], 'disponivel' => false];
            $c['modelos'][FiltroCatalogo::modeloDe($p)] = true;
            if (FiltroCatalogo::emEstoque($p)) {
                $c['disponivel'] = true;
            }
        };
        foreach ($lista as $p) {
            if ($p['categoriaNoMenu'] && isset($generos[$p['genero']])) {
                $somar($generos[$p['genero']][$p['categoriaSlug']], $p, $p['categoria'], "/catalogo?genero={$p['genero']}&categoria={$p['categoriaSlug']}");
                $generos[$p['genero']][$p['categoriaSlug']]['grupo'] = (string) $p['categoriaGrupo'];
            }
            if ($p['marcaNoMenu']) {
                $somar($marcas[$p['marcaSlug']], $p, $p['marca'], "/catalogo?marca={$p['marcaSlug']}");
            }
        }
        $link = fn (array $c) => ['rotulo' => $c['rotulo'], 'href' => $c['href']];
        $disponiveis = function (array $l): array {
            $l = array_values(array_filter($l, fn ($c) => $c['disponivel']));
            usort($l, fn ($a, $b) => count($b['modelos']) <=> count($a['modelos']));

            return $l;
        };
        $menu = [];
        foreach (['feminino', 'masculino'] as $genero) {
            $categorias = $disponiveis($generos[$genero]);
            $grupos = array_fill_keys([...array_map(fn ($g) => $g->noMenu(), GrupoCategoria::cases()), 'Outras peças'], []);
            foreach ($categorias as $c) {
                $grupos[GrupoCategoria::tryFrom($c['grupo'])?->noMenu() ?? 'Outras peças'][] = $link($c);
            }
            $menu[$genero] = [
                'foto' => self::fotoDoGenero($lista, $genero),
                'grupos' => array_values(array_map(fn ($rotulo, $itens) => ['rotulo' => $rotulo, 'itens' => $itens], array_keys(array_filter($grupos)), array_filter($grupos))),
            ];
        }
        $unissex = in_array('unissex', array_column($lista, 'genero'), true);

        return [...$menu, 'unissex' => $unissex, 'marcas' => array_map($link, $disponiveis($marcas))];
    }

    /** A segunda foto costuma ser a peça no corpo; sem nenhuma assim, a primeira foto que houver. @param list<array<string, mixed>> $lista */
    private static function fotoDoGenero(array $lista, string $genero): ?string
    {
        $reserva = null;
        foreach ($lista as $p) {
            if ($p['genero'] !== $genero || ! FiltroCatalogo::emEstoque($p)) {
                continue;
            }
            if (isset($p['imagens'][1])) {
                return $p['imagens'][1];
            }
            $reserva ??= $p['imagens'][0] ?? null;
        }

        return $reserva;
    }

    public static function ehCliente(?User $u): bool
    {
        return $u?->papel === Papel::Cliente;
    }

    /** Ficha da cliente logada, com a vendedora e o número dela. */
    public function ficha(?User $u): ?Cliente
    {
        if (! self::ehCliente($u)) {
            return null;
        }

        return Cliente::query()->where('userId', $u->id)->with(['vendedor:id,name,ativo,numeroPrincipalId', 'vendedor.'.Contato::COM])->first();
    }

    /** @return list<int> Produtos favoritos da cliente logada, do mais recente para o mais antigo. */
    public function favoritos(?User $u): array
    {
        if (! self::ehCliente($u)) {
            return [];
        }
        $clienteId = Cliente::query()->where('userId', $u->id)->value('id');

        return $clienteId ? Favorito::query()->where('clienteId', $clienteId)->orderByDesc('criadoEm')->pluck('produtoId')->map(fn ($id) => (int) $id)->all() : [];
    }

    /**
     * Tamanhos em que a cliente logada pediu "Avise-me quando chegar" (em aberto), entre as variantes dadas.
     *
     * @param  list<int>  $varianteIds
     * @return list<int>
     */
    public function avisos(?User $u, array $varianteIds): array
    {
        if (! self::ehCliente($u) || ! $varianteIds) {
            return [];
        }
        $clienteId = Cliente::query()->where('userId', $u->id)->value('id');

        return $clienteId ? AvisoEstoque::query()->where('clienteId', $clienteId)->whereNull('avisadoEm')->whereIn('varianteId', $varianteIds)->pluck('varianteId')->map(fn ($id) => (int) $id)->all() : [];
    }

    /** Quem atende a cliente logada (nome e WhatsApp), ou null quando é a loja. @return ?array{nome: string, telefone: string} */
    public function atendimento(?User $u): ?array
    {
        $c = $this->ficha($u);
        $contato = $c ? Contato::de($c->vendedor, '') : null;

        return $contato && $contato['nome'] ? ['nome' => $contato['nome'], 'telefone' => $contato['telefone']] : null;
    }
}
