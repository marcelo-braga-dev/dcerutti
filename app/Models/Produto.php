<?php

namespace App\Models;

use App\Enums\AreaAlteracao;
use App\Enums\Estacao;
use App\Enums\Genero;
use App\Models\Concerns\ComHistorico;
use App\Services\HistoricoDeAlteracoes;
use App\Support\Dinheiro;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * Tabela `produto` (gerado de prisma/schema.prisma; mantido à mão daqui em diante).
 * - fornecedor: Fornecedor como vem na planilha de estoque (docs/25). Produto cadastrado à mão fica sem.
 */
class Produto extends Modelo
{
    use ComHistorico;

    protected $table = 'produto';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = 'atualizadoEm';

    protected function casts(): array
    {
        return [
            'id' => 'integer',
            'marcaId' => 'integer',
            'categoriaId' => 'integer',
            'genero' => Genero::class,
            'estacao' => Estacao::class,
            'destaques' => 'array',
            'preco' => 'decimal:2',
            'precoCheio' => 'decimal:2',
            'imperdivel' => 'boolean',
            'ativo' => 'boolean',
            'criadoEm' => 'datetime',
            'atualizadoEm' => 'datetime',
        ];
    }

    public function marca(): BelongsTo
    {
        return $this->belongsTo(Marca::class, 'marcaId');
    }

    public function categoria(): BelongsTo
    {
        return $this->belongsTo(Categoria::class, 'categoriaId');
    }

    public function imagens(): HasMany
    {
        return $this->hasMany(ProdutoImagem::class, 'produtoId');
    }

    /** Fotos sugeridas esperando revisão, aprovadas ou recusadas (docs/34). */
    public function fotosCandidatas(): HasMany
    {
        return $this->hasMany(FotoCandidata::class, 'produtoId');
    }

    public function buscasDeFoto(): HasMany
    {
        return $this->hasMany(BuscaDeFoto::class, 'produtoId');
    }

    public function videos(): HasMany
    {
        return $this->hasMany(ProdutoVideo::class, 'produtoId');
    }

    public function variantes(): HasMany
    {
        return $this->hasMany(Variante::class, 'produtoId');
    }

    public function custo(): HasOne
    {
        return $this->hasOne(Custo::class, 'produtoId');
    }

    public function cupons(): HasMany
    {
        return $this->hasMany(CupomProduto::class, 'produtoId');
    }

    public function favoritos(): HasMany
    {
        return $this->hasMany(Favorito::class, 'produtoId');
    }

    public function vitrines(): HasMany
    {
        return $this->hasMany(VitrinePeca::class, 'produtoId');
    }

    protected function areaDoHistorico(): AreaAlteracao
    {
        return AreaAlteracao::Produto;
    }

    protected function tituloDoHistorico(): string
    {
        return HistoricoDeAlteracoes::tituloDoProduto($this);
    }

    /** Preço mudado tem linha própria (App\Services\HistoricoDePreco): aqui ele só entra ao criar e ao excluir. @return array<string, string> */
    protected function camposDoHistorico(): array
    {
        return [
            'referencia' => 'Referência', 'nome' => 'Nome', 'marcaId' => 'Marca', 'categoriaId' => 'Categoria', 'subcategoria' => 'Subcategoria', 'genero' => 'Gênero', 'estacao' => 'Estação', 'cor' => 'Cor',
            'composicao' => 'Composição', 'descricao' => 'Descrição', 'destaques' => 'Destaques', 'imperdivel' => 'Imperdível', 'ativo' => 'Ativo no catálogo', 'fornecedor' => 'Fornecedor',
            ...($this->wasRecentlyCreated || ! $this->exists ? ['preco' => 'Preço de venda', 'precoCheio' => 'Preço cheio'] : []),
        ];
    }

    protected function valorNoHistorico(string $campo, mixed $valor): ?string
    {
        return match ($campo) {
            'marcaId' => Marca::query()->whereKey($valor)->value('nome'),
            'categoriaId' => Categoria::query()->whereKey($valor)->value('nome'),
            'preco', 'precoCheio' => Dinheiro::brl($valor),
            default => HistoricoDeAlteracoes::texto($valor),
        };
    }

    protected function produtoDoHistorico(): ?int
    {
        return $this->id;
    }
}
