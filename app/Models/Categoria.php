<?php

namespace App\Models;

use App\Enums\AreaAlteracao;
use App\Enums\GrupoCategoria;
use App\Models\Concerns\ComHistorico;
use App\Services\HistoricoDeAlteracoes;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Tabela `categoria` (gerado de prisma/schema.prisma; mantido à mão daqui em diante).
 */
class Categoria extends Modelo
{
    use ComHistorico;

    protected $table = 'categoria';

    public $timestamps = false;

    protected function casts(): array
    {
        return [
            'id' => 'integer',
            'noMenu' => 'boolean',
            'grupo' => GrupoCategoria::class,
        ];
    }

    /** Categoria criada sem dizer o grupo (importação, cadastro da peça) recebe o sugerido pelo nome. */
    protected static function booted(): void
    {
        static::creating(function (Categoria $c) {
            if (! array_key_exists('grupo', $c->getAttributes())) {
                $c->grupo = GrupoCategoria::sugerido($c->nome);
            }
        });
    }

    public function produtos(): HasMany
    {
        return $this->hasMany(Produto::class, 'categoriaId');
    }

    public function cupons(): HasMany
    {
        return $this->hasMany(CupomCategoria::class, 'categoriaId');
    }

    protected function areaDoHistorico(): AreaAlteracao
    {
        return AreaAlteracao::Classificacao;
    }

    protected function tituloDoHistorico(): string
    {
        return "Categoria {$this->nome}";
    }

    /** @return array<string, string> */
    protected function camposDoHistorico(): array
    {
        return ['nome' => 'Nome', 'noMenu' => 'No menu da loja', 'grupo' => 'Grupo'];
    }

    protected function valorNoHistorico(string $campo, mixed $valor): ?string
    {
        return match ($campo) {
            'grupo' => $valor->noMenu(),
            default => HistoricoDeAlteracoes::texto($valor),
        };
    }
}
