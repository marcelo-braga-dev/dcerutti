<?php

namespace App\Enums;

/** Assunto de cada linha do histórico de alterações (App\Services\HistoricoDeAlteracoes). */
enum AreaAlteracao: string
{
    case Preco = 'preco';
    case Custo = 'custo';
    case Produto = 'produto';
    case Estoque = 'estoque';
    case Classificacao = 'classificacao';
    case Promocao = 'promocao';
    case Cupom = 'cupom';
    case Config = 'config';

    public function rotulo(): string
    {
        return match ($this) {
            self::Preco => 'Preços', self::Custo => 'Custos', self::Produto => 'Produtos', self::Estoque => 'Estoque',
            self::Classificacao => 'Marcas e categorias', self::Promocao => 'Promoções e reajustes', self::Cupom => 'Cupons', self::Config => 'Configurações',
        };
    }

    /** Custo e configurações são só do gestor (docs/06). */
    public function soGestor(): bool
    {
        return $this === self::Custo || $this === self::Config;
    }
}
