<?php

use App\Models\Marca;
use Illuminate\Database\Migrations\Migration;

/** Marca das peças sem marca. Num banco vazio ela nasce no primeiro uso (Marca::naoInformada). */
return new class extends Migration
{
    public function up(): void
    {
        if (Marca::query()->exists()) {
            Marca::naoInformada();
        }
    }

    /** Não apaga: já pode ter peças. */
    public function down(): void {}
};
