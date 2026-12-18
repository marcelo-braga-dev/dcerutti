<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Fotos e vídeos passam a ser servidos pelo endereço padrão do Laravel: /storage/... (disco public, storage/app/public)
 * em vez de /arquivos/.... Reescreve os endereços gravados; nas colunas JSON, só onde o endereço começa um texto.
 */
return new class extends Migration
{
    /** @var list<array{0: string, 1: string}> */
    private const COLUNAS = [
        ['produto_imagem', 'url'], ['produto_video', 'url'], ['produto_video', 'capa'], ['pedido_item', 'imagem'],
        ['user', 'image'], ['foto_candidata', 'urlOrigem'],
    ];

    /** @var list<array{0: string, 1: string}> */
    private const COLUNAS_JSON = [['configuracao', 'valor'], ['alteracao', 'campos']];

    public function up(): void
    {
        $this->trocar('/arquivos/', '/storage/');
    }

    public function down(): void
    {
        $this->trocar('/storage/', '/arquivos/');
    }

    private function trocar(string $de, string $para): void
    {
        $tamanho = strlen($de);
        DB::transaction(function () use ($de, $para, $tamanho) {
            foreach (self::COLUNAS as [$tabela, $coluna]) {
                DB::table($tabela)->where($coluna, 'like', "{$de}%")
                    ->update([$coluna => DB::raw('CONCAT('.DB::getPdo()->quote($para).", SUBSTRING(`{$coluna}`, ".($tamanho + 1).'))')]);
            }
            // O hash serve para não sugerir a mesma foto de novo: acompanha o endereço novo.
            DB::table('foto_candidata')->whereNotNull('urlOrigem')->where('urlOrigem', 'like', "{$para}%")
                ->update(['hashUrl' => DB::raw('SHA1(`urlOrigem`)')]);
            foreach (self::COLUNAS_JSON as [$tabela, $coluna]) {
                foreach (['"'.$de => '"'.$para, '"'.str_replace('/', '\/', $de) => '"'.str_replace('/', '\/', $para)] as $antigo => $novo) {
                    DB::table($tabela)->whereRaw("INSTR(`{$coluna}`, ?) > 0", [$antigo])
                        ->update([$coluna => DB::raw("REPLACE(`{$coluna}`, ".DB::getPdo()->quote($antigo).', '.DB::getPdo()->quote($novo).')')]);
                }
            }
        });
    }
};
