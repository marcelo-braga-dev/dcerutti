<?php

namespace App\Http\Controllers\Loja;

use App\Http\Controllers\Controller;
use App\Services\Config;
use Inertia\Inertia;
use Inertia\Response;

/** "Como funciona": o condicional e as outras formas de comprar. Pública mesmo com o catálogo privado, para mandar o link a quem ainda não tem conta. */
class ServicosController extends Controller
{
    public function __invoke(Config $config): Response
    {
        return Inertia::render('Loja/Servicos', [
            'cepsCondicional' => array_values((array) $config->get('cepsCondicional')),
            'cidade' => explode('/', (string) $config->get('cidadeCondicional'))[0],
            'whatsapp' => (string) $config->get('whatsappLoja'),
            'frete' => $config->get('frete'),
        ]);
    }
}
