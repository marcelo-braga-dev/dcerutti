<?php

namespace App\Enums;

/** Promoção: o "por" fica X% abaixo do preço cheio, por um período. Reajuste: preço e preço cheio mudam X%, na hora. */
enum TipoPromocao: string
{
    case Promocao = 'promocao';
    case Reajuste = 'reajuste';
}
