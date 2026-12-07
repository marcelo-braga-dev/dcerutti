<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Papel "gerente" (docs/06): atende clientes como o vendedor e cuida do catálogo, das promoções e dos cupons, sem ver
 * custo. Ao desfazer, quem é gerente volta a ser vendedor (mantém a carteira).
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::statement("ALTER TABLE `user` MODIFY `papel` ENUM('cliente','vendedor','gerente','gestor') NOT NULL DEFAULT 'cliente'");
    }

    public function down(): void
    {
        DB::table('user')->where('papel', 'gerente')->update(['papel' => 'vendedor']);
        DB::statement("ALTER TABLE `user` MODIFY `papel` ENUM('cliente','vendedor','gestor') NOT NULL DEFAULT 'cliente'");
    }
};
