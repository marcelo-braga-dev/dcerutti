<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Correspondências entre a planilha da loja e o site (docs/25): como cada marca é escrita nela e qual é no site, e a
 * referência da loja em cada tamanho, para achar a peça no relatório que não traz o código.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('marca_planilha', function (Blueprint $t) {
            $t->id();
            $t->string('chave', 120)->unique();
            $t->string('nome', 120);
            $t->integer('marcaId')->nullable();
            $t->boolean('semMarca')->default(false);
            $t->string('atualizadoPorId', 191)->nullable();
            $t->dateTime('criadoEm', 3)->useCurrent();
            $t->dateTime('atualizadoEm', 3)->useCurrent();
            $t->foreign('marcaId')->references('id')->on('marca')->nullOnDelete()->cascadeOnUpdate();
            $t->foreign('atualizadoPorId')->references('id')->on('user')->nullOnDelete()->cascadeOnUpdate();
        });
        Schema::table('variante', function (Blueprint $t) {
            $t->string('referenciaLoja', 60)->nullable()->after('ean');
            $t->index('referenciaLoja');
        });
    }

    public function down(): void
    {
        Schema::table('variante', function (Blueprint $t) {
            $t->dropIndex(['referenciaLoja']);
            $t->dropColumn('referenciaLoja');
        });
        Schema::dropIfExists('marca_planilha');
    }
};
