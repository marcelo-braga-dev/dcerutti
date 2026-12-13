<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Login pelo Google: cada conta externa (provedor + id no provedor) liga a uma pessoa só. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('account', function (Blueprint $table) {
            $table->unique(['providerId', 'accountId'], 'account_provedor_conta_key');
        });
    }

    public function down(): void
    {
        Schema::table('account', function (Blueprint $table) {
            $table->dropUnique('account_provedor_conta_key');
        });
    }
};
