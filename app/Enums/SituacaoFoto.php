<?php

namespace App\Enums;

/** Situação de uma foto sugerida (docs/34). */
enum SituacaoFoto: string
{
    case Pendente = 'pendente';

    case Aprovada = 'aprovada';

    case Recusada = 'recusada';
}
