<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Rastreabilidade do gerente (docs/06): novas ações no acompanhamento da equipe (catálogo, cupons, planilha e troca de
 * função) e dois avisos novos (função alterada, para a pessoa; preço abaixo do custo ou da margem mínima, só para o
 * gestor). Acrescenta os valores ao ENUM que já está no banco, lido do próprio banco, para não perder valores de outras
 * migrations.
 */
return new class extends Migration
{
    private const ACOES = ['funcao_alterada', 'produto_criado', 'produto_editado', 'preco_alterado', 'estoque_ajustado', 'cupom_criado', 'cupom_editado', 'cupom_apagado', 'planilha_importada'];

    private const NOTIFICACOES = ['funcao_alterada', 'preco_abaixo_custo'];

    public function up(): void
    {
        $this->acrescentar('atividade_equipe', self::ACOES);
        $this->acrescentar('notificacao', self::NOTIFICACOES);
    }

    public function down(): void
    {
        DB::table('atividade_equipe')->whereIn('tipo', self::ACOES)->delete();
        DB::table('notificacao')->whereIn('tipo', self::NOTIFICACOES)->delete();
        $this->tirar('atividade_equipe', self::ACOES);
        $this->tirar('notificacao', self::NOTIFICACOES);
    }

    /** @return list<string> */
    private function valores(string $tabela): array
    {
        $tipo = (string) DB::table('information_schema.COLUMNS')->where('TABLE_SCHEMA', DB::getDatabaseName())->where('TABLE_NAME', $tabela)->where('COLUMN_NAME', 'tipo')->value('COLUMN_TYPE');
        preg_match_all("/'((?:[^'\\\\]|\\\\.)*)'/", $tipo, $m);

        return $m[1];
    }

    /** @param list<string> $valores */
    private function definir(string $tabela, array $valores): void
    {
        $lista = implode(',', array_map(fn ($t) => "'{$t}'", $valores));
        DB::statement("ALTER TABLE `{$tabela}` MODIFY `tipo` ENUM({$lista}) COLLATE utf8mb4_unicode_ci NOT NULL");
    }

    /** @param list<string> $novos */
    private function acrescentar(string $tabela, array $novos): void
    {
        $atuais = $this->valores($tabela);
        $this->definir($tabela, array_values(array_unique([...$atuais, ...$novos])));
    }

    /** @param list<string> $novos */
    private function tirar(string $tabela, array $novos): void
    {
        $this->definir($tabela, array_values(array_diff($this->valores($tabela), $novos)));
    }
};
