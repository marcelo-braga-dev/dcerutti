<?php

namespace App\Services\Importacao;

use App\Models\Marca;
use App\Models\MarcaPlanilha;
use App\Models\Produto;
use App\Services\Classificacoes;
use App\Support\PlanilhaEstoque as P;
use Closure;
use Illuminate\Support\Str;

/**
 * De qual marca do site a planilha está falando (docs/25). Vale, nesta ordem: o que a pessoa escolheu agora, o que está
 * guardado em `marca_planilha`, a marca do site com o mesmo nome, a que as mesmas peças já têm no site, uma parecida e,
 * por fim, uma marca nova.
 */
class MarcasDaPlanilha
{
    /** O que a loja escreve quando a peça não tem marca. */
    private const SEM_MARCA = ['', 'NAO', 'NAOINFORMADA', 'NAOINFORMADO', 'MARCANAOINFORMADA', 'SEMMARCA', 'NENHUMA', 'OUTROS', 'OUTRAS'];

    /** Parte das peças que precisa concordar para a marca delas no site servir de pista. */
    private const MAIORIA = 0.8;

    /** "D' CERUTTI" e "D'Cerutti" → "DCERUTTI". */
    public static function chave(?string $nome): string
    {
        return mb_substr((string) preg_replace('/[^A-Z0-9]/', '', P::chaveTexto((string) $nome)), 0, 120);
    }

    /**
     * @param  list<array<string, mixed>>  $linhas
     * @param  Closure(array<string, mixed>): list<Produto>  $pecasDaLinha
     * @param  array<string, string>  $escolhas  chave da marca na planilha → nome no site ("" = sem marca)
     * @return array<string, array{chave: string, nome: string, marca: ?string, situacao: string, linhas: int, fornecedores: list<string>}>
     */
    public function resolver(array $linhas, Closure $pecasDaLinha, array $escolhas = []): array
    {
        $grupos = [];
        foreach ($linhas as $l) {
            $nome = Str::squish((string) ($l['marca'] ?? ''));
            $chave = self::chave($nome);
            if ($nome === '') {
                continue;
            }
            $grupos[$chave] ??= ['nome' => mb_substr($nome, 0, 120), 'linhas' => 0, 'fornecedores' => [], 'noSite' => []];
            $grupos[$chave]['linhas']++;
            $grupos[$chave]['fornecedores'][$l['fornecedor']] = true;
            foreach ($pecasDaLinha($l) as $p) {
                // A marca tirada do nome do fornecedor foi só um palpite da importação: não serve de pista.
                if (! $p->marca->ehNaoInformada() && self::chave($p->marca->nome) !== self::chave(P::regraPadrao($l['fornecedor'])['marca'])) {
                    $grupos[$chave]['noSite'][$p->marca->nome][$p->id] = true;
                }
            }
        }
        $marcas = Marca::query()->get()->reject->ehNaoInformada()->keyBy(fn (Marca $m) => self::chave($m->nome));
        $guardadas = MarcaPlanilha::query()->with('marca')->whereIn('chave', array_map(strval(...), array_keys($grupos)))->get()->keyBy('chave');
        $r = [];
        foreach ($grupos as $chave => $g) {
            $chave = (string) $chave;
            [$marca, $situacao] = $this->achar($chave, $g, $marcas->all(), $guardadas[$chave] ?? null, $escolhas);
            $r[$chave] = ['chave' => $chave, 'nome' => $g['nome'], 'marca' => $marca, 'situacao' => $situacao, 'linhas' => $g['linhas'], 'fornecedores' => array_keys($g['fornecedores'])];
        }
        uasort($r, fn ($a, $b) => $b['linhas'] <=> $a['linhas']);

        return $r;
    }

    /**
     * @param  array{nome: string, noSite: array<string, array<int, true>>}  $g
     * @param  array<string, Marca>  $marcas
     * @param  array<string, string>  $escolhas
     * @return array{0: ?string, 1: string} nome no site (nulo: sem marca) e de onde ele veio
     */
    private function achar(string $chave, array $g, array $marcas, ?MarcaPlanilha $guardada, array $escolhas): array
    {
        if (array_key_exists($chave, $escolhas)) {
            $nome = $escolhas[$chave];
            $igual = $marcas[self::chave($nome)] ?? null;

            return $nome === '' ? [null, 'escolhida'] : [$igual?->nome ?? $nome, $igual ? 'escolhida' : 'nova'];
        }
        if ($guardada && ($guardada->semMarca || $guardada->marca)) {
            return [$guardada->semMarca ? null : $guardada->marca->nome, 'guardada'];
        }
        if (in_array($chave, self::SEM_MARCA, true)) {
            return [null, 'sem'];
        }
        if (isset($marcas[$chave])) {
            return [$marcas[$chave]->nome, 'igual'];
        }
        $contagem = array_map(count(...), $g['noSite']);
        arsort($contagem);
        if ($contagem && reset($contagem) / array_sum($contagem) >= self::MAIORIA) {
            return [(string) array_key_first($contagem), 'site'];
        }
        $palavras = fn (string $t) => array_filter(explode(' ', (string) preg_replace('/[^A-Z0-9]+/', ' ', P::chaveTexto($t))), fn ($p) => strlen($p) > 2);
        $dela = $palavras($g['nome']);
        foreach ($marcas as $m) {
            $outra = $palavras($m->nome);
            if ($dela && $outra && (! array_diff($dela, $outra) || ! array_diff($outra, $dela))) {
                return [$m->nome, 'parecida'];
            }
        }

        return [mb_substr(P::titulo($g['nome']), 0, Classificacoes::TAMANHO_MARCA), 'nova'];
    }

    /**
     * Guarda as correspondências usadas na importação (as marcas já existem).
     *
     * @param  list<array{chave: string, nome: string, marca: ?string}>  $resolvidas
     * @return list<array{chave: string, de: ?array{marcaId: ?int, semMarca: bool}, para: array{marcaId: ?int, semMarca: bool}}> o que mudou, para desfazer
     */
    public function guardar(array $resolvidas, ?string $usuarioId): array
    {
        $mudou = [];
        $ids = Marca::query()->get(['id', 'nome'])->mapWithKeys(fn (Marca $m) => [self::chave($m->nome) => $m->id]);
        foreach ($resolvidas as $r) {
            $id = $r['marca'] === null ? null : $ids[self::chave($r['marca'])] ?? null;
            $atual = MarcaPlanilha::query()->firstOrNew(['chave' => $r['chave']], ['nome' => $r['nome']]);
            $de = $atual->exists ? ['marcaId' => $atual->marcaId, 'semMarca' => (bool) $atual->semMarca] : null;
            $para = ['marcaId' => $id, 'semMarca' => $r['marca'] === null];
            $atual->fill($para);
            if ($atual->isDirty()) {
                $atual->fill(['atualizadoPorId' => $usuarioId])->save();
                $mudou[] = ['chave' => $r['chave'], 'de' => $de, 'para' => $para];
            }
        }

        return $mudou;
    }

    /** Volta os nomes ao que eram antes da importação, menos os que alguém corrigiu depois. @param list<array{chave: string, de: ?array, para: array}> $mudancas */
    public static function voltar(array $mudancas): void
    {
        foreach ($mudancas as $m) {
            $atual = MarcaPlanilha::query()->where('chave', $m['chave'])->where('marcaId', $m['para']['marcaId'])->where('semMarca', $m['para']['semMarca'])->first();
            $m['de'] === null ? $atual?->delete() : $atual?->update($m['de']);
        }
    }

    /** A marca do site mudou de nome ou foi juntada a outra: a planilha continua com o nome antigo, que segue valendo. */
    public static function seguir(Marca $marca, Marca $destino): void
    {
        $sem = $destino->ehNaoInformada();
        if (! $marca->is($destino)) {
            MarcaPlanilha::query()->where('marcaId', $marca->id)->update(['marcaId' => $sem ? null : $destino->id, 'semMarca' => $sem]);
        }
        MarcaPlanilha::query()->updateOrCreate(['chave' => self::chave($marca->nome)], ['nome' => $marca->nome, 'marcaId' => $sem ? null : $destino->id, 'semMarca' => $sem]);
    }
}
