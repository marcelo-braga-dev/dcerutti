<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Entrega escolhida no checkout (docs/31): retirada na loja ou entrega no endereço informado. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('pedido', function (Blueprint $table) {
            if (! Schema::hasColumn('pedido', 'formaEntrega')) {
                $table->string('formaEntrega', 10)->nullable()->after('cep');
                $table->string('enderecoEntrega', 255)->nullable()->after('formaEntrega');
            }
        });
    }

    public function down(): void
    {
        Schema::table('pedido', function (Blueprint $table) {
            $table->dropColumn(['formaEntrega', 'enderecoEntrega']);
        });
    }
};
