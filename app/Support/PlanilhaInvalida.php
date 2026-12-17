<?php

namespace App\Support;

use RuntimeException;

/** O arquivo não pode ser lido como planilha. A mensagem é para a pessoa. */
class PlanilhaInvalida extends RuntimeException {}
