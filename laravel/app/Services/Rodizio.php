<?php

namespace App\Services;

use App\Enums\Papel;
use App\Models\RodizioEncaminhamento;
use App\Models\RodizioVendedor;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Rodízio de clientes (docs/31). Quem chega sozinha (cadastro na loja, link da peça, vitrine) e não tem dona vai para
 * a vendedora que está há mais tempo sem receber; quem acabou de receber vai para o fim da fila. Vendedora nova entra
 * na próxima vez. A escolha trava a fila (duas clientes ao mesmo tempo não caem na mesma pessoa).
 */
class Rodizio
{
    public const MOTIVOS = ['rodizio' => 'Rodízio', 'convite' => 'Convite da vendedora', 'telefone' => 'Telefone já conhecido', 'link' => 'Link da vendedora', 'padrao' => 'Vendedora padrão', 'manual' => 'Escolha do gestor'];

    public const ORIGENS = ['cadastro' => 'Cadastro na loja', 'link_peca' => 'Link da peça', 'vitrine' => 'Vitrine', 'live' => 'Live', 'outro' => 'Outro'];

    public function __construct(private Config $config) {}

    public function ligado(): bool
    {
        return (bool) $this->config->get('rodizio.ligado');
    }

    /** Garante uma linha para cada vendedora ativa (as novas entram participando). */
    public function sincronizar(): void
    {
        $ativas = User::query()->where('papel', Papel::Vendedor)->where('ativo', true)->pluck('id');
        $tem = RodizioVendedor::query()->pluck('vendedorId');
        foreach ($ativas->diff($tem) as $id) {
            RodizioVendedor::query()->create(['vendedorId' => $id]);
        }
    }

    /** Quem pode receber agora: ativa, participando e sem pausa. */
    private function elegiveis()
    {
        return RodizioVendedor::query()->where('participa', true)
            ->where(fn ($q) => $q->whereNull('pausadoAte')->orWhere('pausadoAte', '<=', now()))
            ->whereHas('vendedor', fn ($q) => $q->where('papel', Papel::Vendedor)->where('ativo', true));
    }

    /** A fila, na ordem em que vão receber (a primeira é a próxima). @return Collection<int, RodizioVendedor> */
    public function fila(): Collection
    {
        $this->sincronizar();

        return RodizioVendedor::query()->with('vendedor:id,name,ativo,image')->get()
            ->sortBy(fn (RodizioVendedor $r) => [
                $this->podeReceber($r) ? 0 : 1,
                $r->ultimoEm?->getTimestamp() ?? 0,
                $r->vendedor?->name ?? '',
            ])->values();
    }

    public function podeReceber(RodizioVendedor $r): bool
    {
        return $r->participa && (! $r->pausadoAte || $r->pausadoAte->isPast()) && $r->vendedor?->ativo;
    }

    /** Escolhe a próxima da vez e já a manda para o fim da fila. Null = ninguém no rodízio. */
    public function proxima(): ?string
    {
        if (! $this->ligado()) {
            return null;
        }
        $this->sincronizar();

        return DB::transaction(function () {
            $r = $this->elegiveis()->lockForUpdate()->orderByRaw('ultimoEm is not null, ultimoEm')->orderBy('vendedorId')->first();
            if (! $r) {
                return null;
            }
            $r->update(['ultimoEm' => now(), 'recebidos' => $r->recebidos + 1]);

            return $r->vendedorId;
        });
    }

    /** Guarda para quem a cliente foi e por quê. */
    public function registrar(string $vendedorId, string $motivo, string $origem, string $nome, ?string $clienteId = null, ?string $atendimentoId = null): void
    {
        RodizioEncaminhamento::query()->create([
            'vendedorId' => $vendedorId, 'motivo' => isset(self::MOTIVOS[$motivo]) ? $motivo : 'padrao', 'origem' => isset(self::ORIGENS[$origem]) ? $origem : 'outro',
            'nome' => mb_substr($nome, 0, 190), 'clienteId' => $clienteId, 'atendimentoId' => $atendimentoId,
        ]);
    }

    /** "Passar a vez": vai para o fim da fila sem receber. */
    public function passarAVez(string $vendedorId): void
    {
        RodizioVendedor::query()->find($vendedorId)?->update(['ultimoEm' => now()]);
    }
}
