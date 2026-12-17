<?php

namespace App\Models;

use App\Enums\ModoImportacao;
use App\Enums\SituacaoImportacao;
use App\Models\Concerns\TemCuid;
use App\Services\Importacao\ArquivosDaImportacao;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Tabela `importacao_estoque`: uma linha por planilha enviada, do envio ao desfazer (docs/25).
 * - hash: impressão digital do arquivo, para reconhecer a mesma planilha.
 * - geradaEm: quando o sistema da loja gerou a planilha; as vendas do site depois disso são descontadas.
 * - escolhas: modo, opções, marcas e fornecedores que a pessoa escolheu. A gravação usa só o que está aqui.
 * - mudancas: antes e depois de cada peça, para desfazer (App\Services\Importacao\DesfazerImportacao). Nulo nas antigas.
 */
class ImportacaoEstoque extends Modelo
{
    use TemCuid;

    protected $table = 'importacao_estoque';

    const CREATED_AT = 'criadoEm';

    const UPDATED_AT = null;

    protected function casts(): array
    {
        return [
            'modo' => ModoImportacao::class,
            'situacao' => SituacaoImportacao::class,
            'resumo' => 'array',
            'escolhas' => 'array',
            'mudancas' => 'array',
            'geradaEm' => 'datetime',
            'criadoEm' => 'datetime',
            'concluidaEm' => 'datetime',
            'desfeitaEm' => 'datetime',
        ];
    }

    public function usuario(): BelongsTo
    {
        return $this->belongsTo(User::class, 'usuarioId');
    }

    public function desfeitaPor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'desfeitaPorId');
    }

    /** As que mudaram o site e ainda valem. */
    public function scopeValendo(Builder $q): void
    {
        $q->where('situacao', SituacaoImportacao::Concluida)->whereNull('desfeitaEm');
    }

    private function ehDe(User $u): bool
    {
        return $u->ehGestor() || $this->usuarioId === $u->id;
    }

    /** Custo só o gestor vê (docs/06), e a planilha ainda aberta é só de quem enviou e do gestor. */
    public function podeSerVistaPor(User $u): bool
    {
        return ($this->modo !== ModoImportacao::Cadastro || $u->ehGestor()) && ($this->situacao === SituacaoImportacao::Concluida || $this->ehDe($u));
    }

    /** O relatório da loja traz o valor a custo na aba Totais: o gerente baixa só o que enviou. */
    public function podeSerBaixadaPor(User $u): bool
    {
        return $this->ehDe($u) && ArquivosDaImportacao::caminho($this->arquivo) !== null;
    }
}
