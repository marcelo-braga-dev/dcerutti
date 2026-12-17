<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Importação de estoque com modo (docs/25): o que a planilha representava, e o que mudou em cada peça, para dar para
 * desfazer. As importações de antes tratavam a planilha como o estoque inteiro, e não guardaram como desfazer.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('importacao_estoque', function (Blueprint $t) {
            $t->string('modo', 20)->default('completa')->after('nomeOriginal');
            $t->longText('mudancas')->nullable()->after('resumo');
            $t->dateTime('desfeitaEm', 3)->nullable()->after('criadoEm');
            $t->string('desfeitaPorId', 191)->nullable()->after('desfeitaEm');
            $t->foreign('desfeitaPorId')->references('id')->on('user')->nullOnDelete()->cascadeOnUpdate();
        });
    }

    public function down(): void
    {
        Schema::table('importacao_estoque', function (Blueprint $t) {
            $t->dropForeign(['desfeitaPorId']);
            $t->dropColumn(['modo', 'mudancas', 'desfeitaEm', 'desfeitaPorId']);
        });
    }
};
