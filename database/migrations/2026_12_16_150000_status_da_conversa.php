<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Status da conversa (docs/33): `resolvidaEm` marca a encerrada pela equipe. O índice serve a lista, sempre da mensagem mais recente para a mais antiga. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('whatsapp_conversa', function (Blueprint $t) {
            $t->dateTime('resolvidaEm', 3)->nullable()->after('esperandoDesde');
            $t->index(['conexaoId', 'ultimaMensagemEm']);
        });
    }

    public function down(): void
    {
        Schema::table('whatsapp_conversa', function (Blueprint $t) {
            $t->dropIndex(['conexaoId', 'ultimaMensagemEm']);
            $t->dropColumn('resolvidaEm');
        });
    }
};
