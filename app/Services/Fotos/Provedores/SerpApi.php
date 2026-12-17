<?php

namespace App\Services\Fotos\Provedores;

use Illuminate\Support\Facades\Http;

/** Google Imagens pela SerpApi (serpapi.com/search?engine=google_images). */
class SerpApi implements ProvedorDeImagens
{
    public function __construct(private string $chave) {}

    public function nome(): string
    {
        return 'Google (SerpApi)';
    }

    public function buscar(string $consulta, int $quantas = 20): array
    {
        $r = rescue(fn () => Http::connectTimeout(8)->timeout(30)->acceptJson()
            ->get('https://serpapi.com/search', ['engine' => 'google_images', 'q' => $consulta, 'gl' => 'br', 'hl' => 'pt-br', 'google_domain' => 'google.com.br', 'api_key' => $this->chave]), null, false);
        if (! $r?->successful() || $r->json('error')) {
            throw new ErroNaBusca('SerpApi: '.($r ? ($r->json('error') ?? "HTTP {$r->status()}") : 'sem resposta'));
        }

        return array_slice(array_values(array_filter(array_map(fn ($x) => empty($x['original']) ? null : [
            'url' => (string) $x['original'], 'titulo' => (string) ($x['title'] ?? ''), 'link' => $x['link'] ?? null,
            'dominio' => (string) (parse_url((string) ($x['link'] ?? ''), PHP_URL_HOST) ?: ($x['source'] ?? '')),
            'largura' => (int) ($x['original_width'] ?? 0), 'altura' => (int) ($x['original_height'] ?? 0),
        ], (array) $r->json('images_results', [])))), 0, $quantas);
    }
}
