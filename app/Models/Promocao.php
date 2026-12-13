<?php

namespace App\Models;

use App\Enums\AreaAlteracao;
use App\Enums\StatusPromocao;
use App\Enums\TipoPromocao;
use App\Models\Concerns\ComHistorico;
use App\Services\HistoricoDeAlteracoes;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** Tabela `promocao`: promoção agendada ou reajuste em lote (docs/06). */
class Promocao extends Modelo
{
    use ComHistorico;

    protected $table = 'promocao';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = 'atualizadoEm';

    protected function casts(): array
    {
        return [
            'tipo' => TipoPromocao::class,
            'status' => StatusPromocao::class,
            'percentual' => 'decimal:2',
            'final90' => 'boolean',
            'inicioEm' => 'datetime',
            'fimEm' => 'datetime',
            'encerradaEm' => 'datetime',
            'criadoEm' => 'datetime',
            'atualizadoEm' => 'datetime',
        ];
    }

    public function itens(): HasMany
    {
        return $this->hasMany(PromocaoItem::class, 'promocaoId');
    }

    public function criadoPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'criadoPorId');
    }

    protected function areaDoHistorico(): AreaAlteracao
    {
        return AreaAlteracao::Promocao;
    }

    protected function tituloDoHistorico(): string
    {
        return ($this->tipo === TipoPromocao::Reajuste ? 'Reajuste' : 'Promoção')." {$this->nome}";
    }

    /** @return array<string, string> */
    protected function camposDoHistorico(): array
    {
        return ['percentual' => 'Percentual', 'final90' => 'Final ,90', 'filtros' => 'Peças', 'inicioEm' => 'Início', 'fimEm' => 'Fim', 'status' => 'Situação'];
    }

    protected function valorNoHistorico(string $campo, mixed $valor): ?string
    {
        return match ($campo) {
            'percentual' => rtrim(rtrim(number_format((float) $valor, 2, ',', ''), '0'), ',').'%',
            default => HistoricoDeAlteracoes::texto($valor),
        };
    }

    /** O reajuste é aplicado na hora: o que muda depois é só a situação interna. */
    protected function foraDoHistorico(string $acao): bool
    {
        return $this->tipo === TipoPromocao::Reajuste && $acao !== HistoricoDeAlteracoes::CRIADO;
    }
}
