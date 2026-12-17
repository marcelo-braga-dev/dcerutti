<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Tabela `marca_planilha`: como uma marca é escrita na planilha da loja e qual é no site (docs/25).
 * - chave: o nome sem acento, espaço nem pontuação ("OH,BOY!" e "OH.BOY!" são a mesma).
 * - semMarca: o nome não quer dizer marca nenhuma ("NAO", "Sem Marca"); vale a marca do fornecedor.
 * - marcaId nulo sem `semMarca`: a marca foi apagada; a próxima importação pergunta de novo.
 */
class MarcaPlanilha extends Modelo
{
    protected $table = 'marca_planilha';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = 'atualizadoEm';

    protected function casts(): array
    {
        return ['id' => 'integer', 'marcaId' => 'integer', 'semMarca' => 'boolean', 'criadoEm' => 'datetime', 'atualizadoEm' => 'datetime'];
    }

    public function marca(): BelongsTo
    {
        return $this->belongsTo(Marca::class, 'marcaId');
    }
}
