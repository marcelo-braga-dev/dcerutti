<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Avisos automáticos do WhatsApp (docs/33, seção 7.2): a mensagem que saiu sozinha fica marcada. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('whatsapp_mensagem', fn (Blueprint $t) => $t->boolean('automatica')->default(false)->after('retomada'));
    }

    public function down(): void
    {
        Schema::table('whatsapp_mensagem', fn (Blueprint $t) => $t->dropColumn('automatica'));
    }
};
