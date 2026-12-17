<?php

namespace App\Services\Importacao;

use App\Enums\ModoImportacao;
use App\Enums\SituacaoImportacao;
use App\Jobs\BuscarFotosDasMarcas;
use App\Models\ImportacaoEstoque as Registro;
use App\Support\Datas;
use App\Support\OpcoesImportacao;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Cache\Lock;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Str;
use Throwable;

/**
 * O caminho de uma planilha (docs/25): `receber` guarda e cria o rascunho, `conferir` refaz a prévia com as escolhas da
 * pessoa, `confirmar` grava e `descartar` joga fora. O que vale na gravação é o que está no registro, não o que a tela manda.
 */
class Importacoes
{
    public const TRAVA = 'importacao-estoque';

    /** Dias que uma planilha enviada e não gravada fica guardada. */
    public const DIAS_DO_RASCUNHO = 7;

    private const FALHOU = 'A importação falhou e nada foi gravado. Tente de novo; se continuar, avise o suporte.';

    public function __construct(private Planejador $planejador, private GravacaoDoPlano $gravacao) {}

    /** Uma gravação (ou desfazer) por vez. O prazo é maior que o de qualquer requisição. */
    public static function trava(): Lock
    {
        return Cache::lock(self::TRAVA, 600);
    }

    /** @return array{erro: string}|array{registro: Registro, resumo: array} */
    public function receber(string $origem, string $nome, OpcoesImportacao $opcoes, ?string $usuarioId): array
    {
        $arquivo = ArquivosDaImportacao::guardar($origem);
        $r = null;
        try {
            $caminho = (string) ArquivosDaImportacao::caminho($arquivo);
            $registro = new Registro([
                'arquivo' => $arquivo, 'nomeOriginal' => self::nome($nome), 'hash' => hash_file('sha256', $caminho), 'usuarioId' => $usuarioId,
                'situacao' => SituacaoImportacao::Rascunho, 'modo' => $opcoes->modo, 'resumo' => [],
            ]);
            $r = $this->planejar($registro, $opcoes, [], [], fn () => ArquivosDaImportacao::geradaEm($caminho));
        } finally {
            if ($r === null || isset($r['erro'])) {
                ArquivosDaImportacao::apagar($arquivo);
            }
        }
        if (isset($r['erro'])) {
            return $r;
        }
        // A mesma planilha enviada de novo toma o lugar do rascunho anterior.
        Registro::query()->whereIn('situacao', [SituacaoImportacao::Rascunho, SituacaoImportacao::Falhou])->where('hash', $registro->hash)->where('usuarioId', $usuarioId)->whereKeyNot($registro->id)->get()->each($this->descartar(...));

        return $r;
    }

    /**
     * Refaz a prévia e guarda as escolhas. Se a planilha não serve para o que foi escolhido, nada muda.
     *
     * @param  array<string, array{marca: string, ignorar: bool}>  $regras
     * @param  array<string, string>  $marcas
     * @return array{erro: string, resumo?: array}|array{registro: Registro, resumo: array}
     */
    public function conferir(Registro $registro, OpcoesImportacao $opcoes, array $regras = [], array $marcas = []): array
    {
        if (! $registro->situacao->aberta()) {
            return ['erro' => 'Esta planilha já foi importada.'];
        }

        return $this->planejar($registro, $opcoes, $regras, $marcas, fn () => $opcoes->geradaEm);
    }

    /**
     * Grava o que a pessoa viu. A prévia é refeita com o banco de agora: se o resultado não é o da `assinatura`, ou se
     * algo pede ciência e ela não veio, nada é gravado e volta a prévia nova. `true`: linha de comando, sem prévia na tela.
     *
     * @return array{erro: string, resumo?: array}|array{registro: Registro, resumo: array, plano: array}
     */
    public function confirmar(Registro $registro, string|true $assinatura, bool $ciente, ?string $usuarioId, bool $gestor = true): array
    {
        $trava = self::trava();
        if (! $trava->get()) {
            return ['erro' => 'Já há uma importação em andamento. Aguarde terminar.'];
        }
        try {
            self::recuperarInterrompidas();
            $registro->refresh();
            if (! $registro->situacao->aberta()) {
                return ['erro' => 'Esta planilha já foi importada.'];
            }
            $e = $registro->escolhas ?? [];
            $r = $this->planejar($registro, OpcoesImportacao::de($e['modo'] ?? null, $e['opcoes'] ?? [], $gestor, $registro->geradaEm), $e['regras'] ?? [], $e['marcas'] ?? [], fn () => $registro->geradaEm);
            if (isset($r['erro'])) {
                return $r;
            }
            if ($assinatura !== true && ! hash_equals($r['resumo']['assinatura'], $assinatura)) {
                return ['erro' => 'O site mudou desde a prévia (uma venda ou uma edição), e nada foi gravado. Confira os números de novo.', 'resumo' => $r['resumo']];
            }
            if ($r['resumo']['exige'] && ! $ciente) {
                return ['erro' => 'Confira os avisos e marque que está ciente antes de importar.', 'resumo' => $r['resumo']];
            }
            $registro->update(['situacao' => SituacaoImportacao::Gravando, 'erro' => null]);
            try {
                $this->gravacao->gravar($registro, $r['plano'], $r['resumo'], $r['regras'], $usuarioId);
            } catch (SiteMudou) {
                $registro->refresh()->update(['situacao' => SituacaoImportacao::Rascunho]);

                return ['erro' => 'Uma peça foi vendida ou editada neste instante, e nada foi gravado. Atualize a prévia e tente de novo.'];
            } catch (Throwable $x) {
                report($x);
                $registro->refresh()->update(['situacao' => SituacaoImportacao::Falhou, 'erro' => self::FALHOU]);

                return ['erro' => self::FALHOU];
            }

            // Produto novo entra sem foto: a fila busca as da loja da marca (docs/25).
            if (($r['resumo']['contagens']['produtosNovos'] ?? 0) > 0) {
                rescue(fn () => BuscarFotosDasMarcas::dispatch());
            }

            return ['registro' => $registro, 'resumo' => $r['resumo'], 'plano' => $r['plano']];
        } finally {
            $trava->release();
        }
    }

    /** Apaga a planilha que não foi gravada. */
    public function descartar(Registro $registro): bool
    {
        // Confere no banco: ela pode ter começado a gravar agora.
        $apagou = Registro::query()->whereKey($registro->id)->whereIn('situacao', [SituacaoImportacao::Rascunho, SituacaoImportacao::Falhou])->delete() === 1;
        if ($apagou) {
            ArquivosDaImportacao::apagar($registro->arquivo);
        }

        return $apagou;
    }

    /** Manutenção: descarta as que ninguém gravou no prazo. */
    public function limpar(CarbonImmutable $agora): int
    {
        $trava = self::trava();
        if ($trava->get()) {
            self::recuperarInterrompidas();
            $trava->release();
        }

        return Registro::query()->whereIn('situacao', [SituacaoImportacao::Rascunho, SituacaoImportacao::Falhou])->where('criadoEm', '<', $agora->subDays(self::DIAS_DO_RASCUNHO))->get()
            ->filter($this->descartar(...))->count();
    }

    /** Com a trava na mão, ninguém está gravando: o que está "gravando" parou no meio, e a transação não valeu. */
    private static function recuperarInterrompidas(): void
    {
        Registro::query()->where('situacao', SituacaoImportacao::Gravando)->update(['situacao' => SituacaoImportacao::Falhou, 'erro' => 'A gravação foi interrompida, e nada mudou no site. Tente de novo.']);
    }

    /** @return array{erro: string}|array{registro: Registro, resumo: array, plano: array, regras: array} */
    private function planejar(Registro $registro, OpcoesImportacao $opcoes, array $regras, array $marcas, callable $geradaEm): array
    {
        $caminho = ArquivosDaImportacao::caminho($registro->arquivo);
        if (! $caminho) {
            return ['erro' => 'Planilha não encontrada. Envie de novo.'];
        }
        try {
            $registro->geradaEm = $geradaEm();
        } catch (Throwable) {
            $registro->geradaEm = null; // Arquivo que não abre: a leitura, logo abaixo, diz o motivo.
        }
        $c = $this->planejador->preparar($caminho, $opcoes->com($registro->geradaEm), $regras, $marcas);
        if (isset($c['erro'])) {
            return $c;
        }
        $resumo = ResumoDoPlano::de($c['plano']);
        $resumo['alertas'] = $this->alertas($registro, $resumo);
        $resumo['exige'] = [...$resumo['sai'] ? ['sai'] : [], ...array_values(array_intersect(array_column($resumo['alertas'], 'tipo'), ['antiga']))];
        $registro->fill([
            'modo' => $resumo['modo'], 'resumo' => $resumo, 'erro' => null,
            'escolhas' => ['modo' => $resumo['modo'], 'opcoes' => $resumo['opcoes'], 'regras' => $regras, 'marcas' => $marcas, 'aba' => $c['aba'], 'colunas' => $c['colunas']],
        ])->save();

        return ['registro' => $registro, 'resumo' => $resumo, 'plano' => $c['plano'], 'regras' => $c['regras']];
    }

    /** O que o arquivo em si tem de estranho. @return list<array{tipo: string, texto: string}> */
    private function alertas(Registro $registro, array $resumo): array
    {
        $quando = fn ($d) => CarbonImmutable::instance($d)->setTimezone(Datas::FUSO)->format('d/m \à\s H:i');
        $alertas = [];
        $igual = Registro::query()->valendo()->where('hash', $registro->hash)->whereKeyNot($registro->id ?? '')->orderByDesc('concluidaEm')->first(['id', 'nomeOriginal', 'concluidaEm']);
        if ($igual) {
            // Depois dela já entrou outra de estoque: importar de novo volta ao estoque daquele dia.
            $passou = $resumo['modo'] !== ModoImportacao::Cadastro->value && $resumo['opcoes']['estoque'] && Registro::query()->valendo()->where('modo', '<>', ModoImportacao::Cadastro)->where('hash', '<>', $registro->hash)->where('concluidaEm', '>', $igual->concluidaEm)->exists();
            $alertas[] = ['tipo' => $passou ? 'antiga' : 'repetida', 'texto' => "Esta mesma planilha já foi importada em {$quando($igual->concluidaEm)} (\"{$igual->nomeOriginal}\")".($passou ? ', e outra entrou depois dela. O estoque voltaria no tempo.' : '.')];
        }
        if ($resumo['modo'] === ModoImportacao::Cadastro->value || ! $resumo['opcoes']['estoque']) {
            return $alertas;
        }
        if (! $registro->geradaEm) {
            return [...$alertas, ['tipo' => 'sem-data', 'texto' => 'O arquivo não diz quando foi gerado. Informe a data: sem ela, o que o site vendeu depois volta a ficar à venda.']];
        }
        $nova = Registro::query()->valendo()->where('modo', '<>', ModoImportacao::Cadastro)->where('geradaEm', '>', $registro->geradaEm)->whereKeyNot($registro->id ?? '')->orderByDesc('geradaEm')->first(['id', 'nomeOriginal', 'geradaEm']);
        if ($nova && ! in_array('antiga', array_column($alertas, 'tipo'), true)) {
            $alertas[] = ['tipo' => 'antiga', 'texto' => "Esta planilha é de {$quando($registro->geradaEm)}, mais velha que a última que entrou (\"{$nova->nomeOriginal}\", de {$quando($nova->geradaEm)}). O estoque voltaria no tempo."];
        }

        return $alertas;
    }

    private static function nome(string $nome): string
    {
        return mb_substr(Str::squish((string) preg_replace('/[\x00-\x1F\x7F]/', '', mb_scrub($nome))), 0, 200) ?: 'planilha.xlsx';
    }
}
