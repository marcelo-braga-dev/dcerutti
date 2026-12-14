<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Tela de conversas (docs/33, seção 5.1): foto do contato, em pasta privada, e o desenho do som dos áudios. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('whatsapp_conversa', function (Blueprint $t) {
            $t->string('foto', 120)->nullable()->after('nome');
            $t->string('fotoCodigo', 80)->nullable()->after('foto');
            $t->dateTime('fotoConferidaEm', 3)->nullable()->after('fotoCodigo');
        });
        Schema::table('whatsapp_midia', function (Blueprint $t) {
            $t->unsignedInteger('segundos')->nullable()->after('tamanho');
            $t->json('ondas')->nullable()->after('segundos');
        });
    }

    public function down(): void
    {
        Schema::table('whatsapp_conversa', fn (Blueprint $t) => $t->dropColumn(['foto', 'fotoCodigo', 'fotoConferidaEm']));
        Schema::table('whatsapp_midia', fn (Blueprint $t) => $t->dropColumn(['segundos', 'ondas']));
    }
};
