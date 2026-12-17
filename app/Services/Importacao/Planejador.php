<?php

namespace App\Services\Importacao;

use App\Enums\ModoImportacao;
use App\Models\Produto;
use App\Services\Config;
use App\Support\OpcoesImportacao;
use App\Support\PlanilhaEstoque as P;

/** Da planilha guardada ao plano: lê, confere se ela serve para o que a pessoa escolheu e chama quem compara com o site (docs/25). */
class Planejador
{
    public function __construct(private Config $config, private PlanoPorCodigo $porCodigo, private PlanoPorReferencia $porReferencia) {}

    /** Regras de cada fornecedor da planilha: as enviadas agora, as salvas e, para os novos, a sugestão. @return array<string, array{marca: string, ignorar: bool}> */
    public static function regras(array $linhas, array $salvas, array $agora = []): array
    {
        $r = [];
        foreach (array_unique(array_column($linhas, 'fornecedor')) as $f) {
            if ($f !== '') {
                $r[$f] = $agora[$f] ?? $salvas[$f] ?? P::regraPadrao($f);
            }
        }

        return $r;
    }

    /**
     * Planeja com o banco de agora; nada é gravado.
     *
     * @param  array<string, array{marca: string, ignorar: bool}>  $regrasAgora
     * @param  array<string, string>  $marcasAgora
     * @return array{erro: string}|array{aba: ?string, colunas: list<string>, regras: array, plano: array}
     */
    public function preparar(string $caminho, OpcoesImportacao $opcoes, array $regrasAgora = [], array $marcasAgora = []): array
    {
        $r = ArquivosDaImportacao::ler($caminho);
        if (! $r['linhas']) {
            return ['erro' => $r['erros'][0] ?? 'Nenhuma peça encontrada na planilha.'];
        }
        $porReferencia = $r['porReferencia'] ?? false;
        if ($porReferencia) {
            $opcoes = $opcoes->paraCadastro();
        }
        if ($opcoes->modo === ModoImportacao::Cadastro && ! $opcoes->gestor) {
            return ['erro' => 'Este relatório traz o custo das peças: só o gestor pode importar.'];
        }
        if ($opcoes->modo === ModoImportacao::Cadastro && ! $porReferencia) {
            return ['erro' => '"Custos e marcas" é para o relatório por referência. Esta planilha tem o código de cada tamanho: escolha Atualizar ou Corrigir.'];
        }
        $faltam = array_diff(match ($opcoes->modo) {
            ModoImportacao::Atualizacao, ModoImportacao::Cadastro => [],
            ModoImportacao::Fornecedores => ['Estoq.', 'Fornecedor'],
            ModoImportacao::Completa => ['Estoq.'],
        }, $r['colunas']);
        if ($faltam) {
            return ['erro' => "Para \"{$opcoes->modo->rotulo()}\", a planilha precisa ter: ".implode(' e ', $faltam).'.'];
        }
        $salvas = (array) ($this->config->get('fornecedores') ?? []);
        $linhas = P::normalizarFornecedores($r['linhas'], [...array_keys($salvas), ...Produto::query()->whereNotNull('fornecedor')->distinct()->orderBy('fornecedor')->pluck('fornecedor')]);
        $regras = self::regras($linhas, $salvas, $regrasAgora);
        $plano = $porReferencia ? $this->porReferencia->planejar($linhas, $regras, $salvas, $opcoes, $marcasAgora) : $this->porCodigo->planejar($linhas, $regras, $salvas, $opcoes, $marcasAgora);
        $plano['avisos'] = [...$r['erros'], ...$plano['avisos']];
        $plano['ignoradas'] = [...$r['recusadas'] ?? [], ...$plano['ignoradas']];

        return ['aba' => $r['aba'], 'colunas' => $r['colunas'], 'regras' => $plano['regras'] ?? $regras, 'plano' => $plano];
    }
}
