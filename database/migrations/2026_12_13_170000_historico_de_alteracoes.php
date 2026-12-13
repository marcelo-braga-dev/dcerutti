<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Histórico de alterações (painel → Catálogo → Histórico): o que mudou, de → para, quem e quando. Sem chave estrangeira
 * para o produto: o histórico continua depois que a peça é excluída. O que a equipe já tinha registrado entra sem o detalhe.
 */
return new class extends Migration
{
    private const AREAS = [
        'produto' => ['produto_criado', 'produto_editado'], 'preco' => ['preco_alterado'], 'estoque' => ['estoque_ajustado', 'planilha_importada'],
        'classificacao' => ['marca_criada', 'marca_editada', 'marca_apagada', 'categoria_criada', 'categoria_editada', 'categoria_apagada'],
        'promocao' => ['promocao_criada', 'promocao_encerrada', 'reajuste_aplicado'], 'cupom' => ['cupom_criado', 'cupom_editado', 'cupom_apagado'],
    ];

    public function up(): void
    {
        Schema::create('alteracao', function (Blueprint $table) {
            $table->id();
            $table->string('area', 20);
            $table->string('acao', 10);
            $table->integer('produtoId')->nullable();
            $table->string('titulo', 200);
            $table->json('campos');
            $table->string('detalhe', 200)->nullable();
            $table->string('usuarioId', 191)->nullable();
            $table->string('quem', 191)->nullable();
            $table->dateTime('criadoEm', 3)->useCurrent();
            $table->index('criadoEm');
            $table->index(['area', 'criadoEm']);
            $table->index(['produtoId', 'criadoEm']);
            $table->index(['usuarioId', 'criadoEm']);
            $table->foreign('usuarioId')->references('id')->on('user')->nullOnDelete()->cascadeOnUpdate();
        });
        foreach (self::AREAS as $area => $tipos) {
            $marcas = implode(',', array_fill(0, count($tipos), '?'));
            DB::insert("INSERT INTO alteracao (area, acao, titulo, campos, detalhe, usuarioId, quem, criadoEm)
                SELECT ?, CASE WHEN a.tipo LIKE '%criad%' THEN 'criado' WHEN a.tipo LIKE '%apagad%' THEN 'apagado' ELSE 'editado' END,
                    COALESCE(a.descricao, ''), '[]', 'Registro antigo, sem os campos', a.usuarioId, u.name, a.criadoEm
                FROM atividade_equipe a JOIN user u ON u.id = a.usuarioId WHERE a.tipo IN ({$marcas}) ORDER BY a.id", [$area, ...$tipos]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('alteracao');
    }
};
