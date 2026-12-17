<?php

namespace App\Services\Importacao;

use RuntimeException;

/** Alguém vendeu ou editou uma peça entre o cálculo e a gravação: nada é gravado, e a prévia é refeita (docs/25). */
class SiteMudou extends RuntimeException {}
