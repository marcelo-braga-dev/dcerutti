<?php

namespace App\Enums;

/**
 * Cada peça de uma promoção: pendente (antes do início), aplicado (no "por"), voltou (o preço voltou no fim), mantido
 * (alguém mudou o preço durante a promoção e o fim não mexeu) ou pulado (no início a peça já não servia).
 */
enum SituacaoItemPromocao: string
{
    case Pendente = 'pendente';
    case Aplicado = 'aplicado';
    case Voltou = 'voltou';
    case Mantido = 'mantido';
    case Pulado = 'pulado';
}
