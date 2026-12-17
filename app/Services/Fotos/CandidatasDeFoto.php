<?php

namespace App\Services\Fotos;

use App\Enums\OrigemFoto;
use App\Enums\SituacaoFoto;
use App\Exceptions\ErroNegocio;
use App\Models\FotoCandidata;
use App\Models\Produto;
use App\Services\Arquivos;
use App\Services\Catalogo;
use App\Services\HistoricoDeAlteracoes;
use GuzzleHttp\Psr7\Uri;
use GuzzleHttp\Psr7\UriResolver;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Imagick;
use ImagickException;

/**
 * Fotos sugeridas para os produtos (docs/34): guarda o arquivo numa pasta privada, com uma miniatura para a revisão, e
 * aprova (vira foto do produto) ou recusa. A mesma foto (pelo conteúdo ou pelo endereço) não volta para o mesmo produto.
 */
class CandidatasDeFoto
{
    public const PASTA = 'app/private/fotos-candidatas';

    /** Menor lado aceito: abaixo disso a foto fica ruim na loja. */
    public const LADO_MINIMO = 300;

    /** Fotos por produto: a aprovação para aqui. */
    public const MAXIMO_NO_PRODUTO = 8;

    private const FORMATOS = ['JPEG' => 'jpg', 'PNG' => 'png', 'WEBP' => 'webp', 'AVIF' => 'avif', 'GIF' => 'gif'];

    public function __construct(private Arquivos $arquivos, private Catalogo $catalogo) {}

    /**
     * Baixa a foto (ou lê, se for uma foto do site em /arquivos) e guarda como sugestão. null se não serve ou já existe.
     *
     * @param  array{origem: OrigemFoto, fonte: string, motivo: string, confianca: int, titulo?: ?string, link?: ?string}  $dados
     */
    public function baixar(Produto $p, string $url, array $dados): ?FotoCandidata
    {
        $hashUrl = sha1($url);
        if (FotoCandidata::query()->where('produtoId', $p->id)->where('hashUrl', $hashUrl)->exists()) {
            return null;
        }
        if (str_starts_with($url, Arquivos::PREFIXO.'/')) {
            $caminho = Arquivos::caminhoDaUrl($url);
            $conteudo = $caminho && is_file($caminho) ? (string) file_get_contents($caminho) : null;
        } else {
            $r = rescue(fn () => Http::connectTimeout(8)->timeout(25)->withUserAgent('Mozilla/5.0 (compatible; DCerutti-fotos/1.0)')->get($url), null, false);
            $conteudo = $r?->successful() && strlen($r->body()) <= Arquivos::TAMANHO_MAXIMO ? $r->body() : null;
        }

        return $conteudo ? $this->guardar($p, $conteudo, [...$dados, 'urlOrigem' => $url]) : null;
    }

    /** Por que a imagem não serve, para avisar quem colou ou enviou; null se serve. */
    public static function problema(string $conteudo): ?string
    {
        if (strlen($conteudo) > Arquivos::TAMANHO_MAXIMO) {
            return 'A foto passa de 8 MB.';
        }
        try {
            $img = new Imagick;
            $img->pingImageBlob($conteudo);
        } catch (ImagickException) {
            return 'Isso não é uma imagem. Na busca, clique com o botão direito na foto e escolha "Copiar imagem".';
        }
        if (! isset(self::FORMATOS[strtoupper($img->getImageFormat())])) {
            return 'Formato não aceito: use JPG, PNG, WebP ou AVIF.';
        }
        [$largura, $altura] = [$img->getImageWidth(), $img->getImageHeight()];

        return min($largura, $altura) < self::LADO_MINIMO ? "Foto pequena demais ({$largura}×{$altura} px). Abra a foto grande na busca e copie de novo." : null;
    }

    /**
     * Baixa a imagem de um endereço colado no painel (ou de um data:image). Só http(s) e só endereços públicos: o
     * servidor nunca busca na própria rede. Segue até 4 redirecionamentos, conferindo cada um.
     *
     * @throws ErroNegocio
     */
    public static function baixarDoEndereco(string $url): string
    {
        if (preg_match('#^data:image/[\w.+-]+;base64,(.+)$#s', $url, $m)) {
            return (string) base64_decode($m[1], true);
        }
        for ($i = 0; $i < 5; $i++) {
            $partes = parse_url($url);
            $host = $partes['host'] ?? '';
            if (! in_array($partes['scheme'] ?? '', ['http', 'https'], true) || $host === '') {
                throw new ErroNegocio('Endereço inválido: cole a imagem ou um endereço que comece com https://.');
            }
            $porta = $partes['port'] ?? ($partes['scheme'] === 'https' ? 443 : 80);
            $ips = filter_var($host, FILTER_VALIDATE_IP) ? [$host] : (gethostbynamel($host) ?: []);
            if (! $ips || collect($ips)->contains(fn ($ip) => ! filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE))) {
                throw new ErroNegocio('Não foi possível abrir esse endereço.');
            }
            $r = rescue(fn () => Http::withoutRedirecting()->connectTimeout(8)->timeout(20)
                ->withOptions(['curl' => [CURLOPT_RESOLVE => ["{$host}:{$porta}:{$ips[0]}"]]]) // conecta no IP conferido
                ->withUserAgent('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36')
                ->withHeaders(['Accept' => 'image/avif,image/webp,image/*,*/*;q=0.8'])->get($url), null, false);
            if (! $r) {
                throw new ErroNegocio('O site da foto não respondeu. Copie a imagem (botão direito → Copiar imagem) e cole.');
            }
            if ($r->redirect() && $r->header('Location')) {
                $url = (string) UriResolver::resolve(new Uri($url), new Uri($r->header('Location')));

                continue;
            }
            if (! $r->successful()) {
                throw new ErroNegocio("O site da foto recusou ({$r->status()}). Copie a imagem (botão direito → Copiar imagem) e cole.");
            }

            return $r->body();
        }
        throw new ErroNegocio('Redirecionamentos demais nesse endereço.');
    }

    /**
     * Guarda os bytes como sugestão. null se não é imagem, é pequena demais ou o produto já tem esta foto sugerida.
     *
     * @param  array{origem: OrigemFoto, fonte: string, motivo: string, confianca: int, titulo?: ?string, link?: ?string, urlOrigem?: ?string}  $dados
     */
    public function guardar(Produto $p, string $conteudo, array $dados): ?FotoCandidata
    {
        if (strlen($conteudo) > Arquivos::TAMANHO_MAXIMO) {
            return null;
        }
        try {
            $img = new Imagick;
            $img->readImageBlob($conteudo);
        } catch (ImagickException) {
            return null;
        }
        $extensao = self::FORMATOS[strtoupper($img->getImageFormat())] ?? null;
        if ($img->getNumberImages() > 1) {
            $img = $img->coalesceImages();
            $img->setIteratorIndex(0);
            $img = $img->getImage();
        }
        $img->autoOrient();
        [$largura, $altura] = [$img->getImageWidth(), $img->getImageHeight()];
        if (! $extensao || min($largura, $altura) < self::LADO_MINIMO) {
            return null;
        }
        $hash = sha1($conteudo);
        if (FotoCandidata::query()->where('produtoId', $p->id)->where('hashConteudo', $hash)->exists()) {
            return null;
        }
        $relativo = "{$p->id}/{$hash}.{$extensao}";
        $pasta = storage_path(self::PASTA."/{$p->id}");
        File::ensureDirectoryExists($pasta);
        File::put(storage_path(self::PASTA."/{$relativo}"), $conteudo);
        $mini = clone $img;
        $mini->stripImage();
        $mini->thumbnailImage(400, 400, true);
        $mini->setImageFormat('webp');
        $mini->setImageCompressionQuality(78);
        File::put("{$pasta}/{$hash}-400.webp", $mini->getImageBlob());

        return rescue(fn () => FotoCandidata::query()->create([
            'produtoId' => $p->id, 'origem' => $dados['origem'], 'fonte' => mb_substr($dados['fonte'], 0, 160),
            'urlOrigem' => $dados['urlOrigem'] ?? null, 'hashUrl' => isset($dados['urlOrigem']) ? sha1($dados['urlOrigem']) : null,
            'hashConteudo' => $hash, 'arquivo' => $relativo, 'largura' => $largura, 'altura' => $altura,
            'titulo' => isset($dados['titulo']) ? mb_substr((string) $dados['titulo'], 0, 255) : null, 'link' => $dados['link'] ?? null,
            'motivo' => mb_substr($dados['motivo'], 0, 60), 'confianca' => max(0, min(100, $dados['confianca'])),
        ]), null, false); // duas buscas ao mesmo tempo: a segunda bate na chave única e desiste
    }

    /**
     * As fotos escolhidas viram fotos do produto, na ordem dada, depois das que ele já tem. Com uma aprovada, as outras
     * sugestões pendentes do produto saem (uma foto basta; quem quiser mais aprova junto).
     *
     * @param  list<int>  $ids
     * @return int quantas entraram
     */
    public function aprovar(Produto $p, array $ids, ?string $usuarioId, string $origem = 'Revisão de fotos', bool $recusarOutras = true): int
    {
        $escolhidas = FotoCandidata::query()->where('produtoId', $p->id)->where('situacao', SituacaoFoto::Pendente)->whereIn('id', $ids)->get()
            ->sortBy(fn (FotoCandidata $c) => array_search($c->id, $ids, true))->values();
        $urls = [];
        $feitas = [];
        $vagas = self::MAXIMO_NO_PRODUTO - $p->imagens()->count();
        foreach ($escolhidas->take(max(0, $vagas)) as $c) {
            $caminho = self::caminho($c);
            if (! $caminho || ! is_file($caminho)) {
                continue;
            }
            $urls[] = $this->arquivos->salvarFotoProduto(self::pastaDoProduto($p->referencia), (string) file_get_contents($caminho));
            $feitas[] = $c;
        }
        if ($urls) {
            HistoricoDeAlteracoes::comOrigem($origem, fn () => DB::transaction(function () use ($p, $urls) {
                $antes = $p->imagens()->orderBy('ordem')->pluck('url')->all();
                $p->imagens()->createMany(array_map(fn ($url, $i) => ['url' => $url, 'ordem' => count($antes) + $i], $urls, array_keys($urls)));
                HistoricoDeAlteracoes::midia($p, $antes, [...$antes, ...$urls], [], []);
            }));
            $this->catalogo->invalidar();
        }
        $this->marcar($feitas, SituacaoFoto::Aprovada, $usuarioId);
        if ($urls && $recusarOutras) {
            $this->recusar($p, null, $usuarioId);
        }

        return count($urls);
    }

    /** @param ?list<int> $ids null = todas as pendentes do produto */
    public function recusar(Produto $p, ?array $ids, ?string $usuarioId): int
    {
        $lista = FotoCandidata::query()->where('produtoId', $p->id)->where('situacao', SituacaoFoto::Pendente)
            ->when($ids !== null, fn ($q) => $q->whereIn('id', $ids))->get()->all();
        $this->marcar($lista, SituacaoFoto::Recusada, $usuarioId);

        return count($lista);
    }

    /** Caminho do arquivo (ou da miniatura de 400 px). */
    public static function caminho(FotoCandidata $c, bool $miniatura = false): ?string
    {
        if (! $c->arquivo) {
            return null;
        }
        $caminho = storage_path(self::PASTA.'/'.$c->arquivo);

        return $miniatura ? (string) preg_replace('/\.\w+$/', '-400.webp', $caminho) : $caminho;
    }

    /** A pasta da foto aceita só letras, números, _ e -, até 20 caracteres. */
    public static function pastaDoProduto(string $referencia): string
    {
        return mb_substr((string) preg_replace('/[^\w-]/', '', Str::ascii($referencia)), 0, 20) ?: 'SEMREF';
    }

    /** @param list<FotoCandidata> $lista */
    private function marcar(array $lista, SituacaoFoto $situacao, ?string $usuarioId): void
    {
        foreach ($lista as $c) {
            foreach ([self::caminho($c), self::caminho($c, true)] as $arquivo) {
                if ($arquivo) {
                    File::delete($arquivo);
                }
            }
            $c->update(['situacao' => $situacao, 'arquivo' => null, 'revisadoPorId' => $usuarioId, 'revisadoEm' => now()]);
        }
    }
}
