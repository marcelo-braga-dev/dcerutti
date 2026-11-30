<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        // Os testes não dependem do build do front (o CI roda o PHPUnit antes do npm run build).
        $this->withoutVite();
    }
}
