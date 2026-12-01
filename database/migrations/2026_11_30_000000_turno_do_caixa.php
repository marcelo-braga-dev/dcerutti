<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Turno do caixa (docs/32): abertura com fundo de troco, sangrias e suprimentos, fechamento com a contagem do dinheiro
 * e a diferença. Cada venda do balcão grava o turno em que entrou. As ações do turno vão para o acompanhamento da equipe.
 */
return new class extends Migration
{
    /** Tipos de atividade da equipe antes desta migration (esquema inicial). */
    private const TIPOS = ['login', 'cliente_cadastrado', 'cliente_editado', 'pedido_criado', 'oferta_enviada', 'pedido_editado', 'pedido_confirmado', 'pedido_cancelado', 'venda_desfeita', 'venda_balcao', 'venda_caixa', 'venda_manual', 'venda_excluida', 'cupom_pedido', 'whatsapp', 'cupom_enviado', 'convite_enviado', 'numero_cadastrado', 'numero_vinculado', 'numero_desvinculado', 'atendimento_criado', 'atendimento_contato', 'atendimento_fechado', 'atendimento_encaminhado', 'peca_enviada', 'pos_venda_feito'];

    private const NOVOS = ['caixa_aberto', 'caixa_fechado', 'caixa_movimento', 'desconto_autorizado'];

    public function up(): void
    {
        if (! Schema::hasTable('caixa_turno')) {
            Schema::create('caixa_turno', function (Blueprint $table) {
                $table->id();
                $table->string('status', 10)->default('aberto');
                $table->string('abertoPorId', 191);
                $table->dateTime('abertoEm', 3)->useCurrent();
                $table->decimal('fundo', 10, 2)->default(0);
                $table->string('fechadoPorId', 191)->nullable();
                $table->dateTime('fechadoEm', 3)->nullable();
                $table->decimal('contado', 10, 2)->nullable();
                $table->decimal('esperado', 10, 2)->nullable();
                $table->decimal('diferenca', 10, 2)->nullable();
                $table->json('resumo')->nullable();
                $table->string('observacao', 300)->nullable();
                $table->index(['status', 'abertoEm']);
                $table->index(['abertoEm']);
                $table->foreign('abertoPorId')->references('id')->on('user')->cascadeOnUpdate();
                $table->foreign('fechadoPorId')->references('id')->on('user')->nullOnDelete()->cascadeOnUpdate();
            });
        }
        if (! Schema::hasTable('caixa_movimento')) {
            Schema::create('caixa_movimento', function (Blueprint $table) {
                $table->id();
                $table->foreignId('turnoId')->constrained('caixa_turno')->cascadeOnDelete();
                $table->string('tipo', 12);
                $table->decimal('valor', 10, 2);
                $table->string('motivo', 120);
                $table->string('usuarioId', 191);
                $table->dateTime('criadoEm', 3)->useCurrent();
                $table->index(['turnoId', 'criadoEm']);
                $table->foreign('usuarioId')->references('id')->on('user')->cascadeOnUpdate();
            });
        }
        if (! Schema::hasColumn('pedido', 'caixaTurnoId')) {
            Schema::table('pedido', function (Blueprint $table) {
                $table->unsignedBigInteger('caixaTurnoId')->nullable();
                $table->index(['caixaTurnoId']);
                $table->foreign('caixaTurnoId')->references('id')->on('caixa_turno')->nullOnDelete()->cascadeOnUpdate();
            });
        }
        $this->tipos([...self::TIPOS, ...self::NOVOS]);
    }

    public function down(): void
    {
        DB::table('atividade_equipe')->whereIn('tipo', self::NOVOS)->delete();
        $this->tipos(self::TIPOS);
        if (Schema::hasColumn('pedido', 'caixaTurnoId')) {
            Schema::table('pedido', function (Blueprint $table) {
                $table->dropForeign(['caixaTurnoId']);
                $table->dropIndex(['caixaTurnoId']);
                $table->dropColumn('caixaTurnoId');
            });
        }
        Schema::dropIfExists('caixa_movimento');
        Schema::dropIfExists('caixa_turno');
    }

    /** @param list<string> $tipos */
    private function tipos(array $tipos): void
    {
        $lista = implode(',', array_map(fn ($t) => "'{$t}'", $tipos));
        DB::statement("ALTER TABLE `atividade_equipe` MODIFY `tipo` ENUM({$lista}) COLLATE utf8mb4_unicode_ci NOT NULL");
    }
};
