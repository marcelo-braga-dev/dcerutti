<?php

namespace App\Http\Controllers\Loja;

use App\Http\Controllers\Controller;
use App\Services\Config;
use Inertia\Inertia;
use Inertia\Response;

/** "Quem somos": a apresentação da loja, os canais e os dados da empresa. Pública mesmo com o catálogo privado. */
class QuemSomosController extends Controller
{
    public function __invoke(Config $config): Response
    {
        return Inertia::render('Loja/QuemSomos', [
            'whatsapp' => (string) $config->get('whatsappLoja'),
            'instagram' => (string) $config->get('instagramLoja'),
        ]);
    }
}
