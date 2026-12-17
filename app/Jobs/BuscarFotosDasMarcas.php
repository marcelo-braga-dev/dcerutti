<?php

namespace App\Jobs;

use App\Services\FotosDasMarcas;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;

/** Depois de uma importação com produtos novos: põe nos sem foto as fotos exatas das lojas das marcas (docs/25). */
class BuscarFotosDasMarcas implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    public int $tries = 1;

    public int $timeout = 1800;

    public int $uniqueFor = 1800;

    public function handle(FotosDasMarcas $fotos): void
    {
        $fotos->aplicar($fotos->planejar()['achados']);
    }
}
