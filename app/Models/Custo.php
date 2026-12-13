<?php

namespace App\Models;

use App\Enums\AreaAlteracao;
use App\Models\Concerns\ComHistorico;
use App\Services\HistoricoDeAlteracoes;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Tabela `custo` (gerado de prisma/schema.prisma; mantido à mão daqui em diante).
 */
class Custo extends Modelo
{
    use ComHistorico;

    protected $table = 'custo';

    protected $primaryKey = 'produtoId';

    public $incrementing = false;

    const CREATED_AT = null;

    const UPDATED_AT = 'atualizadoEm';

    protected function casts(): array
    {
        return [
            'produtoId' => 'integer',
            'valor' => 'decimal:2',
            'atualizadoEm' => 'datetime',
        ];
    }

    public function produto(): BelongsTo
    {
        return $this->belongsTo(Produto::class, 'produtoId');
    }

    protected function areaDoHistorico(): AreaAlteracao
    {
        return AreaAlteracao::Custo;
    }

    protected function tituloDoHistorico(): string
    {
        return ($p = $this->produto()->first()) ? HistoricoDeAlteracoes::tituloDoProduto($p) : "Peça {$this->produtoId}";
    }

    /** @return array<string, string> */
    protected function camposDoHistorico(): array
    {
        return ['valor' => 'Custo'];
    }

    protected function produtoDoHistorico(): ?int
    {
        return $this->produtoId;
    }
}
