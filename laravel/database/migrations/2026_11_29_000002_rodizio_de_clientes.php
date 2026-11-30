<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Rodízio de clientes (docs/31): a fila das vendedoras (quem recebe a próxima cliente que chega sozinha) e o registro
 * de cada encaminhamento, para o gestor acompanhar quem recebeu, quem atendeu e quem converteu.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('rodizio_vendedor')) {
            Schema::create('rodizio_vendedor', function (Blueprint $table) {
                $table->string('vendedorId', 191)->primary();
                $table->boolean('participa')->default(true);
                $table->dateTime('pausadoAte', 3)->nullable();
                $table->dateTime('ultimoEm', 3)->nullable();
                $table->unsignedInteger('recebidos')->default(0);
                $table->dateTime('atualizadoEm', 3)->useCurrent();
                $table->foreign('vendedorId')->references('id')->on('user')->cascadeOnDelete()->cascadeOnUpdate();
            });
        }
        if (! Schema::hasTable('rodizio_encaminhamento')) {
            Schema::create('rodizio_encaminhamento', function (Blueprint $table) {
                $table->id();
                $table->string('vendedorId', 191);
                $table->string('clienteId', 191)->nullable();
                $table->string('atendimentoId', 191)->nullable();
                $table->string('nome', 191);
                $table->string('origem', 20);
                $table->string('motivo', 20);
                $table->dateTime('criadoEm', 3)->useCurrent();
                $table->index(['criadoEm']);
                $table->index(['vendedorId', 'criadoEm']);
                $table->index(['clienteId']);
                $table->foreign('vendedorId')->references('id')->on('user')->cascadeOnDelete()->cascadeOnUpdate();
                $table->foreign('clienteId')->references('id')->on('cliente')->nullOnDelete()->cascadeOnUpdate();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('rodizio_encaminhamento');
        Schema::dropIfExists('rodizio_vendedor');
    }
};
