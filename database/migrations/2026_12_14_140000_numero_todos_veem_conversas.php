<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Número dividido (docs/33, seção 6): as pessoas ligadas a ele veem e respondem todas as conversas, também as das colegas. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('numero_whatsapp', function (Blueprint $t) {
            $t->boolean('todosVeemConversas')->default(false)->after('padrao');
        });
    }

    public function down(): void
    {
        Schema::table('numero_whatsapp', function (Blueprint $t) {
            $t->dropColumn('todosVeemConversas');
        });
    }
};
