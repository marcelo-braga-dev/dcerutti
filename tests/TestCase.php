<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\Http;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        // Os testes não dependem do build do front (o CI roda o PHPUnit antes do npm run build).
        $this->withoutVite();
        // Nenhum teste toca o armazenamento real (fotos enviadas): a limpeza de fotos da página inicial já apagou as do
        // servidor assim. Quem precisa de uma pasta própria troca de novo no seu setUp.
        config(['services.arquivos.dir' => storage_path('framework/testing/armazenamento-'.getmypid())]);
        // Nenhum teste chama a internet (as lojas das marcas, por exemplo): quem precisa usa Http::fake.
        Http::preventStrayRequests();
    }
}
