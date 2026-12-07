<?php

namespace App\Enums;

enum StatusPromocao: string
{
    case Agendada = 'agendada';
    case Ativa = 'ativa';
    case Encerrada = 'encerrada';
    case Cancelada = 'cancelada';
}
