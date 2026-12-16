<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** A cor que identifica cada número no WhatsApp do painel. Os que já existem ganham uma diferente cada um. */
return new class extends Migration
{
    private const CORES = ['verde', 'azul', 'roxo', 'laranja', 'turquesa', 'rosa', 'grafite', 'marrom'];

    public function up(): void
    {
        Schema::table('numero_whatsapp', fn (Blueprint $t) => $t->string('cor', 12)->default(self::CORES[0])->after('apelido'));
        DB::table('numero_whatsapp')->orderByDesc('padrao')->orderByRaw("status = 'desativado'")->orderBy('id')->pluck('id')
            ->each(fn ($id, $i) => DB::table('numero_whatsapp')->where('id', $id)->update(['cor' => self::CORES[$i % count(self::CORES)]]));
    }

    public function down(): void
    {
        Schema::table('numero_whatsapp', fn (Blueprint $t) => $t->dropColumn('cor'));
    }
};
