<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** WhatsApp dentro do painel (docs/33, D-37): conexão de cada número, avisos do motor, conversas, mensagens e arquivos. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('whatsapp_conexao', function (Blueprint $t) {
            $t->id();
            $t->integer('numeroId')->unique();
            $t->string('dispositivo', 60)->unique();
            $t->string('situacao', 20)->default('desconectado');
            $t->string('modo', 10)->default('completo');
            $t->boolean('equipeToda')->default(true);
            $t->dateTime('restritoAte', 3)->nullable();
            $t->unsignedSmallInteger('falhas')->default(0);
            $t->dateTime('conectadaEm', 3)->nullable();
            $t->dateTime('conferidaEm', 3)->nullable();
            $t->dateTime('criadoEm', 3)->useCurrent();
            $t->dateTime('atualizadoEm', 3)->nullable();
            $t->foreign('numeroId')->references('id')->on('numero_whatsapp')->cascadeOnDelete()->cascadeOnUpdate();
        });
        Schema::create('whatsapp_evento', function (Blueprint $t) {
            $t->id();
            $t->string('requestId', 64)->unique();
            $t->string('evento', 40);
            $t->json('corpo');
            $t->dateTime('recebidoEm', 3)->useCurrent();
            $t->dateTime('processadoEm', 3)->nullable()->index();
            $t->string('erro', 300)->nullable();
        });
        Schema::create('whatsapp_conversa', function (Blueprint $t) {
            $t->id();
            $t->foreignId('conexaoId')->constrained('whatsapp_conexao')->cascadeOnDelete();
            $t->string('contatoJid', 80);
            $t->string('contatoLid', 80)->nullable();
            $t->string('telefone', 20)->nullable();
            $t->string('nome', 120)->nullable();
            $t->string('clienteId', 191)->nullable();
            $t->string('responsavelId', 191)->nullable();
            $t->string('tipoContato', 12)->default('contato');
            $t->unsignedInteger('naoLidas')->default(0);
            $t->string('resumo', 160)->nullable();
            $t->boolean('resumoNosso')->default(false);
            $t->dateTime('esperandoDesde', 3)->nullable();
            $t->dateTime('ultimaRecebidaEm', 3)->nullable();
            $t->dateTime('ultimaMensagemEm', 3)->nullable();
            $t->dateTime('criadoEm', 3)->useCurrent();
            $t->dateTime('atualizadoEm', 3)->nullable()->index();
            $t->unique(['conexaoId', 'contatoJid']);
            $t->index(['conexaoId', 'contatoLid']);
            $t->index(['responsavelId', 'esperandoDesde']);
            $t->foreign('clienteId')->references('id')->on('cliente')->nullOnDelete()->cascadeOnUpdate();
            $t->foreign('responsavelId')->references('id')->on('user')->nullOnDelete()->cascadeOnUpdate();
        });
        Schema::create('whatsapp_mensagem', function (Blueprint $t) {
            $t->id();
            $t->foreignId('conversaId')->constrained('whatsapp_conversa')->cascadeOnDelete();
            $t->string('externoId', 80)->nullable();
            $t->string('chave', 64)->nullable()->unique();
            $t->string('direcao', 8);
            $t->string('tipo', 12)->default('texto');
            $t->text('texto')->nullable();
            $t->string('autorId', 191)->nullable();
            $t->string('situacao', 16)->default('recebida');
            $t->string('motivoFalha', 200)->nullable();
            $t->string('respondeExternoId', 80)->nullable();
            $t->string('respondeTexto', 200)->nullable();
            $t->boolean('retomada')->default(false);
            $t->json('contexto')->nullable();
            $t->json('reacoes')->nullable();
            $t->dateTime('horarioEm', 3);
            $t->dateTime('entregueEm', 3)->nullable();
            $t->dateTime('lidaEm', 3)->nullable();
            $t->dateTime('editadaEm', 3)->nullable();
            $t->dateTime('apagadaEm', 3)->nullable();
            $t->dateTime('criadoEm', 3)->useCurrent();
            $t->unique(['conversaId', 'externoId']);
            $t->index('externoId');
            $t->index(['conversaId', 'horarioEm']);
            $t->index(['retomada', 'horarioEm']);
            $t->foreign('autorId')->references('id')->on('user')->nullOnDelete()->cascadeOnUpdate();
        });
        Schema::create('whatsapp_midia', function (Blueprint $t) {
            $t->id();
            $t->foreignId('mensagemId')->unique()->constrained('whatsapp_mensagem')->cascadeOnDelete();
            $t->string('caminho', 200)->nullable();
            $t->string('tipoReal', 80)->nullable();
            $t->string('nome', 160)->nullable();
            $t->unsignedInteger('tamanho')->nullable();
            $t->string('situacao', 12)->default('baixando');
            $t->dateTime('criadoEm', 3)->useCurrent();
        });
        Schema::create('whatsapp_ocorrencia', function (Blueprint $t) {
            $t->id();
            $t->foreignId('conexaoId')->constrained('whatsapp_conexao')->cascadeOnDelete();
            $t->string('tipo', 40);
            $t->string('detalhe', 300)->nullable();
            $t->string('usuarioId', 191)->nullable();
            $t->dateTime('criadoEm', 3)->useCurrent();
            $t->index(['conexaoId', 'criadoEm']);
            $t->foreign('usuarioId')->references('id')->on('user')->nullOnDelete()->cascadeOnUpdate();
        });
    }

    public function down(): void
    {
        foreach (['ocorrencia', 'midia', 'mensagem', 'conversa', 'evento', 'conexao'] as $t) {
            Schema::dropIfExists("whatsapp_{$t}");
        }
    }
};
