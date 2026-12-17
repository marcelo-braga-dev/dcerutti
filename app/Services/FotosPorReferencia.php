<?php

namespace App\Services;

use App\Models\ImportacaoEstoque as Registro;
use App\Models\Produto;
use App\Models\Variante;
use App\Services\Importacao\ArquivosDaImportacao;
use App\Support\PlanilhaEstoque as P;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;

/**
 * Sobe uma pasta de fotos para os produtos (docs/25): cada subpasta tem o nome da referência do produto no site. Quando o
 * arquivo traz o código da cor (SC0T/SC0T_SC0TN10SI_09.jpg), a foto vai para o produto daquela cor, e as de cores que a
 * loja não tem ficam de fora. Produto que já tem foto não muda.
 */
class FotosPorReferencia
{
    private const EXTENSOES = ['jpg', 'jpeg', 'png', 'webp', 'avif'];

    /** Onde ficam os originais depois de subir (a foto do site é reduzida e convertida). */
    public const ORIGINAIS = 'app/private/fotos-originais';

    public function __construct(private Arquivos $arquivos, private Catalogo $catalogo) {}

    /**
     * @param  list<string>  $fora  referências (a pasta toda) ou nomes de arquivo, sem a extensão, que não sobem
     * @return array{subir: array<int, array{produto: Produto, arquivos: list<string>}>, fora: list<array{o: string, motivo: string}>}
     */
    public function planejar(string $pasta, array $fora = []): array
    {
        $fora = array_fill_keys(array_map(mb_strtoupper(...), $fora), true);
        $produtos = Produto::query()->with('imagens')->get();
        $porReferencia = $produtos->keyBy(fn (Produto $p) => mb_strtoupper($p->referencia));
        $porCor = $this->produtosPorCor();
        $subir = [];
        $ficam = [];
        foreach (File::directories($pasta) as $dir) {
            $ref = mb_strtoupper(basename($dir));
            $daPasta = $porReferencia[$ref] ?? null;
            $motivo = match (true) {
                isset($fora[$ref]) => 'Deixada para conferir',
                ! $daPasta => 'Nenhum produto com esta referência',
                default => null,
            };
            if ($motivo) {
                $ficam[] = ['o' => basename($dir), 'motivo' => $motivo];

                continue;
            }
            $arquivos = collect(File::files($dir))->filter(fn ($a) => in_array(strtolower($a->getExtension()), self::EXTENSOES, true))->sortBy(fn ($a) => $a->getFilename(), SORT_NATURAL);
            foreach ($arquivos as $a) {
                $nome = mb_strtoupper($a->getFilenameWithoutExtension());
                $codigo = preg_match('/^'.preg_quote($ref, '/').'_([A-Z0-9]+)_\d+$/', $nome, $m) ? $m[1] : null;
                $ids = $codigo ? array_keys($porCor[$codigo] ?? []) : [$daPasta->id];
                $ids = in_array($daPasta->id, $ids, true) ? [$daPasta->id] : $ids;
                $p = count($ids) === 1 ? $produtos->find($ids[0]) : null;
                $motivo = match (true) {
                    isset($fora[$nome]) => 'Deixada para conferir',
                    ! $p => $ids ? 'A cor está em mais de um produto' : 'A loja não tem esta cor',
                    $p->imagens->isNotEmpty() => 'O produto já tem fotos',
                    default => null,
                };
                if ($motivo) {
                    $ficam[] = ['o' => $a->getFilename(), 'motivo' => $motivo];
                } else {
                    $subir[$p->id] ??= ['produto' => $p, 'arquivos' => []];
                    $subir[$p->id]['arquivos'][] = $a->getPathname();
                }
            }
        }

        return ['subir' => $subir, 'fora' => $ficam];
    }

    /**
     * Grava as fotos de cada produto e passa os originais para a pasta de guardados. Um arquivo com erro não para os outros.
     *
     * @param  array<int, array{produto: Produto, arquivos: list<string>}>  $subir
     * @return array{produtos: int, fotos: int, erros: list<string>}
     */
    public function aplicar(array $subir, string $origem): array
    {
        $r = ['produtos' => 0, 'fotos' => 0, 'erros' => []];
        foreach ($subir as ['produto' => $p, 'arquivos' => $arquivos]) {
            $urls = [];
            $feitos = [];
            foreach ($arquivos as $caminho) {
                try {
                    $urls[] = $this->arquivos->salvarFotoProduto($p->referencia, File::get($caminho));
                    $feitos[] = $caminho;
                } catch (\Throwable $e) {
                    $r['erros'][] = basename($caminho).': '.$e->getMessage();
                }
            }
            if (! $urls) {
                continue;
            }
            HistoricoDeAlteracoes::comOrigem($origem, fn () => DB::transaction(function () use ($p, $urls) {
                $p->imagens()->createMany(array_map(fn ($url, $ordem) => ['url' => $url, 'ordem' => $ordem], $urls, array_keys($urls)));
                HistoricoDeAlteracoes::midia($p, [], $urls, [], []);
            }));
            $this->guardarOriginais($p->referencia, $feitos);
            $r['produtos']++;
            $r['fotos'] += count($urls);
        }
        $this->catalogo->invalidar();

        return $r;
    }

    /** @param list<string> $caminhos */
    private function guardarOriginais(string $referencia, array $caminhos): void
    {
        $destino = storage_path(self::ORIGINAIS."/{$referencia}");
        File::ensureDirectoryExists($destino);
        foreach ($caminhos as $caminho) {
            File::move($caminho, "{$destino}/".basename($caminho));
            if (! File::files(dirname($caminho))) {
                File::deleteDirectory(dirname($caminho));
            }
        }
    }

    /**
     * Referência da loja + código da cor → produtos, pelas planilhas por código já importadas (o site não guarda o
     * código da cor). A mais nova vale; as antigas completam com o que já esgotou.
     *
     * @return array<string, array<int, true>>
     */
    private function produtosPorCor(): array
    {
        $produtoDoCodigo = Variante::query()->whereNotNull('codigoInterno')->pluck('produtoId', 'codigoInterno');
        $porCor = [];
        foreach (Registro::query()->valendo()->orderByDesc('concluidaEm')->pluck('arquivo') as $arquivo) {
            $caminho = ArquivosDaImportacao::caminho($arquivo);
            $lida = $caminho ? ArquivosDaImportacao::ler($caminho) : null;
            if (! $lida || ($lida['porReferencia'] ?? false) || ! $lida['linhas']) {
                continue;
            }
            $r = [];
            foreach ($lida['linhas'] as $l) {
                if ($l['codigoCor'] !== '' && isset($produtoDoCodigo[$l['codigo']])) {
                    $r[P::chaveTexto($l['referencia'].$l['codigoCor'])][$produtoDoCodigo[$l['codigo']]] = true;
                }
            }

            $porCor += $r;
        }

        return $porCor;
    }
}
