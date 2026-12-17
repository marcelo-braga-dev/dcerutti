<?php

namespace App\Services\Fotos\Provedores;

use Illuminate\Support\Facades\Http;

/** Brave Search API, busca de imagens (api.search.brave.com/res/v1/images/search). A chave precisa do plano com imagens. */
class Brave implements ProvedorDeImagens
{
    public function __construct(private string $chave) {}

    public function nome(): string
    {
        return 'Brave';
    }

    public function buscar(string $consulta, int $quantas = 20): array
    {
        $r = rescue(fn () => Http::connectTimeout(8)->timeout(20)->acceptJson()->withHeaders(['X-Subscription-Token' => $this->chave])
            ->get('https://api.search.brave.com/res/v1/images/search', ['q' => $consulta, 'country' => 'BR', 'search_lang' => 'pt-br', 'safesearch' => 'strict', 'count' => min(100, $quantas)]), null, false);
        if (! $r?->successful()) {
            throw new ErroNaBusca('Brave: '.($r ? ($r->json('error.detail') ?? "HTTP {$r->status()}") : 'sem resposta'));
        }

        return array_values(array_filter(array_map(fn ($x) => empty($x['properties']['url']) ? null : [
            'url' => (string) $x['properties']['url'], 'titulo' => (string) ($x['title'] ?? ''), 'link' => $x['url'] ?? null,
            'dominio' => (string) ($x['meta_url']['hostname'] ?? $x['source'] ?? ''), 'largura' => (int) ($x['properties']['width'] ?? 0), 'altura' => (int) ($x['properties']['height'] ?? 0),
        ], (array) $r->json('results', []))));
    }
}
