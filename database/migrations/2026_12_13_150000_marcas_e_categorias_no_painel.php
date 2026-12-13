<?php

use App\Enums\GrupoCategoria;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** Marcas e categorias no painel: quais aparecem no menu da loja e o grupo de cada categoria (antes, listas fixas no código), e as ações no acompanhamento da equipe. */
return new class extends Migration
{
    private const ACOES = ['marca_criada', 'marca_editada', 'marca_apagada', 'categoria_criada', 'categoria_editada', 'categoria_apagada'];

    private const MARCAS_NO_MENU = ['hering', 'garra-jeans', 'acostamento', 'john-john', 'hering-intimates', 'actum', 'd-cerutti', 'macropampa'];

    public function up(): void
    {
        Schema::table('marca', function (Blueprint $table) {
            $table->boolean('noMenu')->default(false);
        });
        DB::table('marca')->whereIn('slug', self::MARCAS_NO_MENU)->update(['noMenu' => true]);
        Schema::table('categoria', function (Blueprint $table) {
            $table->boolean('noMenu')->default(true);
            $table->string('grupo', 20)->nullable();
        });
        foreach (DB::table('categoria')->get(['id', 'nome']) as $c) {
            DB::table('categoria')->where('id', $c->id)->update(['grupo' => GrupoCategoria::sugerido($c->nome)?->value]);
        }
        $this->definirAcoes([...$this->acoes(), ...self::ACOES]);
    }

    public function down(): void
    {
        DB::table('atividade_equipe')->whereIn('tipo', self::ACOES)->delete();
        $this->definirAcoes(array_diff($this->acoes(), self::ACOES));
        Schema::table('marca', function (Blueprint $table) {
            $table->dropColumn('noMenu');
        });
        Schema::table('categoria', function (Blueprint $table) {
            $table->dropColumn(['noMenu', 'grupo']);
        });
    }

    /** @return list<string> */
    private function acoes(): array
    {
        $tipo = (string) DB::table('information_schema.COLUMNS')->where('TABLE_SCHEMA', DB::getDatabaseName())->where('TABLE_NAME', 'atividade_equipe')->where('COLUMN_NAME', 'tipo')->value('COLUMN_TYPE');
        preg_match_all("/'([^']*)'/", $tipo, $m);

        return $m[1];
    }

    /** @param array<int, string> $valores */
    private function definirAcoes(array $valores): void
    {
        $lista = implode(',', array_map(fn ($t) => "'{$t}'", array_values(array_unique($valores))));
        DB::statement("ALTER TABLE `atividade_equipe` MODIFY `tipo` ENUM({$lista}) COLLATE utf8mb4_unicode_ci NOT NULL");
    }
};
