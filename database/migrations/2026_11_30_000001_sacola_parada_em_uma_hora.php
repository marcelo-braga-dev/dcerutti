<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Sacola parada (docs/31): o aviso passa de 24 horas para 1 hora (prioridade de conversão no quadro do atendimento).
 * Só muda quem está no padrão antigo (24); outro valor escolhido em Configurações fica como está.
 */
return new class extends Migration
{
    public function up(): void
    {
        $this->trocar(24, 1);
    }

    public function down(): void
    {
        $this->trocar(1, 24);
    }

    private function trocar(int $de, int $para): void
    {
        $linha = DB::table('configuracao')->where('chave', 'historico')->first();
        if (! $linha) {
            return;
        }
        $valor = json_decode((string) $linha->valor, true);
        if (is_array($valor) && (int) ($valor['horasSacola'] ?? 0) === $de) {
            $valor['horasSacola'] = $para;
            DB::table('configuracao')->where('chave', 'historico')->update(['valor' => json_encode($valor)]);
        }
    }
};
