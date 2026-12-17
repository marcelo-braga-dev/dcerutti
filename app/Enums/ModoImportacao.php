<?php

namespace App\Enums;

/** O que a planilha de estoque representa (docs/25): decide o que acontece com as peças que não estão nela. */
enum ModoImportacao: string
{
    /** Só algumas peças: o que não está na planilha fica como está, e nenhum produto é desativado. */
    case Atualizacao = 'atualizacao';

    /** O estoque inteiro dos fornecedores que aparecem nela: as peças deles que faltam são zeradas. */
    case Fornecedores = 'fornecedores';

    /** O estoque inteiro da loja: toda peça que falta é zerada e desativada. */
    case Completa = 'completa';

    /** O relatório por referência, sem código nem tamanho: custo, marca e peças novas. Não mexe no estoque. Só o gestor. */
    case Cadastro = 'cadastro';

    public function rotulo(): string
    {
        return match ($this) {
            self::Atualizacao => 'Atualizar peças',
            self::Fornecedores => 'Corrigir fornecedores',
            self::Completa => 'Corrigir o estoque inteiro',
            self::Cadastro => 'Custos e marcas',
        };
    }

    /** Zera o que faltar na planilha? */
    public function corrige(): bool
    {
        return $this === self::Fornecedores || $this === self::Completa;
    }
}
