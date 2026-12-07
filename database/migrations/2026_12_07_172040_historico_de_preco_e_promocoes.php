<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Preços do catálogo (docs/06):
 * - historico_preco: toda mudança de preço ou preço cheio, com a origem (painel, planilha, promoção ou reajuste) e quem fez;
 * - promocao + promocao_item: promoção agendada (a agenda liga no início e volta o preço no fim) e reajuste em lote;
 * - novas ações no acompanhamento da equipe.
 */
return new class extends Migration
{
    private const ACOES = ['promocao_criada', 'promocao_encerrada', 'reajuste_aplicado'];

    public function up(): void
    {
        Schema::create('promocao', function (Blueprint $table) {
            $table->id();
            $table->enum('tipo', ['promocao', 'reajuste']);
            $table->string('nome', 80);
            $table->decimal('percentual', 5, 2);
            $table->boolean('final90')->default(false);
            $table->enum('status', ['agendada', 'ativa', 'encerrada', 'cancelada']);
            $table->dateTime('inicioEm', 3);
            $table->dateTime('fimEm', 3)->nullable();
            $table->dateTime('encerradaEm', 3)->nullable();
            $table->string('filtros', 300)->nullable();
            $table->string('criadoPorId', 191)->nullable();
            $table->dateTime('criadoEm', 3)->useCurrent();
            $table->dateTime('atualizadoEm', 3)->useCurrent();
            $table->index(['status', 'inicioEm']);
            $table->index(['status', 'fimEm']);
            $table->foreign('criadoPorId')->references('id')->on('user')->nullOnDelete()->cascadeOnUpdate();
        });
        Schema::create('promocao_item', function (Blueprint $table) {
            $table->id();
            $table->foreignId('promocaoId')->constrained('promocao')->cascadeOnDelete();
            $table->integer('produtoId');
            $table->decimal('precoDe', 10, 2);
            $table->decimal('precoPor', 10, 2);
            $table->decimal('precoAntes', 10, 2)->nullable();
            $table->enum('situacao', ['pendente', 'aplicado', 'voltou', 'mantido', 'pulado'])->default('pendente');
            $table->unique(['promocaoId', 'produtoId']);
            $table->index(['produtoId', 'situacao']);
            $table->foreign('produtoId')->references('id')->on('produto')->cascadeOnDelete()->cascadeOnUpdate();
        });
        Schema::create('historico_preco', function (Blueprint $table) {
            $table->id();
            $table->integer('produtoId');
            $table->decimal('precoDe', 10, 2)->nullable();
            $table->decimal('precoCheioDe', 10, 2)->nullable();
            $table->decimal('precoPara', 10, 2);
            $table->decimal('precoCheioPara', 10, 2);
            $table->enum('origem', ['painel', 'planilha', 'promocao', 'reajuste']);
            $table->unsignedBigInteger('promocaoId')->nullable();
            $table->string('usuarioId', 191)->nullable();
            $table->dateTime('criadoEm', 3)->useCurrent();
            $table->index(['produtoId', 'criadoEm']);
            $table->foreign('produtoId')->references('id')->on('produto')->cascadeOnDelete()->cascadeOnUpdate();
            $table->foreign('promocaoId')->references('id')->on('promocao')->nullOnDelete();
            $table->foreign('usuarioId')->references('id')->on('user')->nullOnDelete()->cascadeOnUpdate();
        });
        $this->definirAcoes([...$this->acoes(), ...self::ACOES]);
    }

    public function down(): void
    {
        DB::table('atividade_equipe')->whereIn('tipo', self::ACOES)->delete();
        $this->definirAcoes(array_diff($this->acoes(), self::ACOES));
        Schema::dropIfExists('historico_preco');
        Schema::dropIfExists('promocao_item');
        Schema::dropIfExists('promocao');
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
