<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Query\Builder;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Supervisor por número (docs/33, seção 6): só quem está ligado ao número entra nele; o supervisor vê todas as conversas
 * e os outros, as suas. Substitui "Todos veem todas as conversas" e "Toda a equipe atende por este número".
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vinculo_numero', fn (Blueprint $t) => $t->boolean('supervisor')->default(false)->after('usuarioId'));
        // Quem já via tudo continua vendo.
        DB::table('vinculo_numero as l')->join('numero_whatsapp as n', 'n.id', '=', 'l.numeroId')->whereNull('l.fimEm')->where('n.todosVeemConversas', true)->update(['l.supervisor' => true]);
        Schema::table('numero_whatsapp', fn (Blueprint $t) => $t->dropColumn('todosVeemConversas'));
        Schema::table('whatsapp_conexao', fn (Blueprint $t) => $t->dropColumn('equipeToda'));

        // Responsável que não está ligado ao número deixaria de ver a conversa: ela volta para a dona da carteira, se estiver ligada, ou para a supervisão.
        $ligada = fn (string $pessoa) => fn (Builder $q) => $q->from('vinculo_numero as l')->join('user as u', 'u.id', '=', 'l.usuarioId')->whereNull('l.fimEm')
            ->where('u.ativo', true)->whereIn('u.papel', ['vendedor', 'gerente'])->whereColumn('l.numeroId', 'c.numeroId')->whereColumn('l.usuarioId', $pessoa);
        DB::table('whatsapp_conversa as v')->join('whatsapp_conexao as c', 'c.id', '=', 'v.conexaoId')->whereNotNull('v.responsavelId')->whereNotExists($ligada('v.responsavelId'))->update(['v.responsavelId' => null]);
        DB::table('whatsapp_conversa as v')->join('whatsapp_conexao as c', 'c.id', '=', 'v.conexaoId')->join('cliente as k', 'k.id', '=', 'v.clienteId')
            ->whereNull('v.responsavelId')->whereExists($ligada('k.vendedorId'))->update(['v.responsavelId' => DB::raw('k.vendedorId')]);
    }

    public function down(): void
    {
        Schema::table('whatsapp_conexao', fn (Blueprint $t) => $t->boolean('equipeToda')->default(true)->after('modo'));
        Schema::table('numero_whatsapp', fn (Blueprint $t) => $t->boolean('todosVeemConversas')->default(false)->after('padrao'));
        Schema::table('vinculo_numero', fn (Blueprint $t) => $t->dropColumn('supervisor'));
    }
};
