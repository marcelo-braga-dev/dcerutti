<?php

namespace App\Jobs;

use App\Services\Fotos\BuscaDeFotos;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Cache;

/**
 * Busca fotos para os produtos sem foto (docs/34): a da mesma peça na loja da marca entra direto; o resto vira
 * sugestão para revisar. Roda depois de importação com produtos novos, pelo botão do painel e todo dia de madrugada.
 */
class BuscarFotos implements ShouldBeUnique, ShouldQueue
{
    use Queueable;

    /** Andamento da busca, para o painel: feitos, total, sugeridas e aprovadas. */
    public const ANDAMENTO = 'fotos:busca-em-andamento';

    public int $tries = 1;

    public int $timeout = 3000;

    public int $uniqueFor = 3600;

    public function __construct(public int $limite = 300) {}

    public function handle(BuscaDeFotos $busca): void
    {
        $a = ['feitos' => 0, 'total' => min($this->limite, BuscaDeFotos::semFotoParaBuscar()->count()), 'sugeridas' => 0, 'aprovadas' => 0];
        Cache::put(self::ANDAMENTO, $a, 3600);
        try {
            $busca->buscarSemFoto($this->limite, aoAndar: function ($p, array $r) use (&$a) {
                $a['feitos']++;
                $a['sugeridas'] += $r['sugeridas'];
                $a['aprovadas'] += $r['aprovadas'];
                Cache::put(self::ANDAMENTO, $a, 3600);
            });
        } finally {
            Cache::forget(self::ANDAMENTO);
        }
    }
}
