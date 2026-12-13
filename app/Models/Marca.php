<?php

namespace App\Models;

use App\Enums\AreaAlteracao;
use App\Models\Concerns\ComHistorico;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Tabela `marca` (gerado de prisma/schema.prisma; mantido à mão daqui em diante).
 */
class Marca extends Modelo
{
    use ComHistorico;

    protected $table = 'marca';

    public $timestamps = false;

    /** Marca das peças sem marca: fixa, fora do menu, e a loja não mostra o nome dela. */
    public const NAO_INFORMADA = 'Marca não informada';

    private const SLUG_NAO_INFORMADA = 'marca-nao-informada';

    public static function naoInformada(): self
    {
        return self::query()->firstOrCreate(['slug' => self::SLUG_NAO_INFORMADA], ['nome' => self::NAO_INFORMADA]);
    }

    public function ehNaoInformada(): bool
    {
        return $this->slug === self::SLUG_NAO_INFORMADA;
    }

    /** O nome que a cliente vê: vazio quando a marca não foi informada. */
    public function nomeNaLoja(): string
    {
        return $this->ehNaoInformada() ? '' : $this->nome;
    }

    protected function casts(): array
    {
        return [
            'id' => 'integer',
            'noMenu' => 'boolean',
        ];
    }

    public function produtos(): HasMany
    {
        return $this->hasMany(Produto::class, 'marcaId');
    }

    public function cupons(): HasMany
    {
        return $this->hasMany(CupomMarca::class, 'marcaId');
    }

    protected function areaDoHistorico(): AreaAlteracao
    {
        return AreaAlteracao::Classificacao;
    }

    protected function tituloDoHistorico(): string
    {
        return "Marca {$this->nome}";
    }

    /** @return array<string, string> */
    protected function camposDoHistorico(): array
    {
        return ['nome' => 'Nome', 'noMenu' => 'No menu da loja'];
    }
}
