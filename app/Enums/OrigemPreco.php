<?php

namespace App\Enums;

/** De onde veio uma mudança de preço (historico_preco). */
enum OrigemPreco: string
{
    case Painel = 'painel';
    case Planilha = 'planilha';
    case Promocao = 'promocao';
    case Reajuste = 'reajuste';
}
