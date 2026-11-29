<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** "Avise-me quando chegar" (docs/31, L4): a cliente marca o tamanho esgotado; a vendedora dela é avisada quando voltar. */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('aviso_estoque')) {
            return;
        }
        Schema::create('aviso_estoque', function (Blueprint $table) {
            $table->id();
            $table->string('clienteId', 191);
            $table->integer('varianteId');
            $table->dateTime('criadoEm', 3)->useCurrent();
            $table->dateTime('avisadoEm', 3)->nullable();
            $table->unique(['clienteId', 'varianteId']);
            $table->index(['avisadoEm', 'varianteId']);
            $table->foreign('clienteId')->references('id')->on('cliente')->cascadeOnDelete()->cascadeOnUpdate();
            $table->foreign('varianteId')->references('id')->on('variante')->cascadeOnDelete()->cascadeOnUpdate();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('aviso_estoque');
    }
};
