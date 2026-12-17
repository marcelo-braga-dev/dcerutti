<?php

use App\Services\Importacao\ArquivosDaImportacao;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Cada planilha enviada vira um registro desde o envio (docs/25): de quem é, em que pé está, o que a pessoa escolheu, a
 * impressão digital do arquivo e quando ele foi gerado. As que já existem são todas concluídas.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('importacao_estoque', function (Blueprint $t) {
            $t->string('situacao', 20)->default('concluida')->after('modo');
            $t->char('hash', 64)->nullable()->after('nomeOriginal');
            $t->dateTime('geradaEm', 3)->nullable()->after('hash');
            $t->longText('escolhas')->nullable()->after('situacao');
            $t->string('erro', 500)->nullable()->after('escolhas');
            $t->dateTime('concluidaEm', 3)->nullable()->after('criadoEm');
            $t->index(['situacao', 'concluidaEm']);
            $t->index('hash');
        });
        DB::table('importacao_estoque')->update(['concluidaEm' => DB::raw('criadoEm')]);
        foreach (DB::table('importacao_estoque')->pluck('arquivo', 'id') as $id => $arquivo) {
            $caminho = storage_path("app/planilhas/{$arquivo}");
            if (is_file($caminho)) {
                DB::table('importacao_estoque')->where('id', $id)->update(['hash' => hash_file('sha256', $caminho), 'geradaEm' => rescue(fn () => ArquivosDaImportacao::geradaEm($caminho))]);
            }
        }
    }

    public function down(): void
    {
        DB::table('importacao_estoque')->where('situacao', '<>', 'concluida')->delete();
        Schema::table('importacao_estoque', function (Blueprint $t) {
            $t->dropIndex(['situacao', 'concluidaEm']);
            $t->dropIndex(['hash']);
            $t->dropColumn(['situacao', 'hash', 'geradaEm', 'escolhas', 'erro', 'concluidaEm']);
        });
    }
};
