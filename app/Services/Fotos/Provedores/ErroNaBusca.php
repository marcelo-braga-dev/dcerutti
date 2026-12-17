<?php

namespace App\Services\Fotos\Provedores;

use RuntimeException;

/** O serviço de busca de imagens recusou (chave inválida, plano sem imagens, cota acabou) ou não respondeu. */
class ErroNaBusca extends RuntimeException {}
