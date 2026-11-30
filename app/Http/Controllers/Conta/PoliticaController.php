<?php

namespace App\Http\Controllers\Conta;

use App\Http\Controllers\Controller;
use App\Services\Config;
use App\Support\Politicas;
use App\Support\Telefone;
use Inertia\Inertia;
use Inertia\Response;

/** Trocas e devoluções e Termos de uso (docs/31, L2): públicas, como a política de privacidade. */
class PoliticaController extends Controller
{
    private const TITULOS = ['trocas' => 'Trocas e devoluções', 'termos' => 'Termos de uso'];

    public function __invoke(Config $config, string $tipo): Response
    {
        abort_unless(isset(self::TITULOS[$tipo]), 404);
        $empresa = (array) $config->get('empresa');
        $texto = Politicas::texto($tipo, (string) $config->get("politicas.{$tipo}"), $config->nomeDaLoja()['nome'], explode('/', (string) $config->get('cidadeCondicional'))[0],
            Telefone::formatar((string) $config->get('whatsappLoja')), $empresa);

        return Inertia::render('Conta/Politica', ['titulo' => self::TITULOS[$tipo], 'texto' => $texto, 'proprio' => trim((string) $config->get("politicas.{$tipo}")) !== '']);
    }
}
