<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Fotos sugeridas para os produtos (docs/34): achadas nas lojas das marcas, na busca de imagens da web ou enviadas em
 * lote, esperando alguém aprovar ou recusar. A recusada fica (sem o arquivo) para a mesma foto não voltar.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('foto_candidata', function (Blueprint $t) {
            $t->id();
            $t->integer('produtoId');
            $t->string('origem', 20);
            $t->string('fonte', 160);
            $t->text('urlOrigem')->nullable();
            $t->char('hashUrl', 40)->nullable();
            $t->char('hashConteudo', 40);
            $t->string('arquivo', 255)->nullable();
            $t->integer('largura')->default(0);
            $t->integer('altura')->default(0);
            $t->string('titulo', 255)->nullable();
            $t->text('link')->nullable();
            $t->string('motivo', 60);
            $t->unsignedTinyInteger('confianca')->default(0);
            $t->string('situacao', 20)->default('pendente');
            $t->string('revisadoPorId', 191)->nullable();
            $t->dateTime('revisadoEm', 3)->nullable();
            $t->dateTime('criadoEm', 3)->useCurrent();
            $t->unique(['produtoId', 'hashConteudo']);
            $t->index(['produtoId', 'hashUrl']);
            $t->index(['situacao', 'produtoId']);
            $t->foreign('produtoId')->references('id')->on('produto')->cascadeOnDelete()->cascadeOnUpdate();
            $t->foreign('revisadoPorId')->references('id')->on('user')->nullOnDelete()->cascadeOnUpdate();
        });

        /** Cada busca feita por produto e fonte: evita repetir a mesma busca (a da web é paga) e mostra o que já se tentou. */
        Schema::create('busca_de_foto', function (Blueprint $t) {
            $t->id();
            $t->integer('produtoId');
            $t->string('fonte', 30);
            $t->string('consulta', 255)->nullable();
            $t->integer('achadas')->default(0);
            $t->string('erro', 255)->nullable();
            $t->dateTime('criadoEm', 3)->useCurrent();
            $t->index(['produtoId', 'fonte']);
            $t->index(['fonte', 'criadoEm']);
            $t->foreign('produtoId')->references('id')->on('produto')->cascadeOnDelete()->cascadeOnUpdate();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('busca_de_foto');
        Schema::dropIfExists('foto_candidata');
    }
};
