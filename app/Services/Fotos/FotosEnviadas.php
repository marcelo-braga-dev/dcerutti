<?php

namespace App\Services\Fotos;

use App\Enums\OrigemFoto;
use App\Models\Produto;
use App\Models\Variante;
use Illuminate\Support\Str;

/**
 * Fotos enviadas em lote pelo painel (docs/34): a pasta do fornecedor, arrastada inteira. Cada arquivo acha o produto
 * pelo caminho: a pasta ou o nome com a referência do site (5501L/5501L_01.jpg, 5501L (2).jpg), o código de barras
 * (7900230173006.jpg), o código interno do tamanho ou a referência da loja. Arquivo da Hering com o código da cor
 * (SC0T_SC0TN10SI_09.jpg) acha o produto daquela cor.
 */
class FotosEnviadas
{
    public function __construct(private CandidatasDeFoto $candidatas) {}

    /**
     * Grava a foto do produto achado (ou do informado). Com $aprovar, ela entra direto no produto; senão, vai para a
     * revisão.
     *
     * @return array{ok: bool, motivo?: string, produto?: array{id: int, referencia: string, nome: string}, aprovada?: bool}
     */
    public function receber(string $conteudo, string $caminho, ?Produto $produto, bool $aprovar, ?string $usuarioId): array
    {
        $p = $produto ?? $this->identificar($caminho);
        if (! $p) {
            return ['ok' => false, 'motivo' => 'Nenhum produto com a referência ou o código no nome'];
        }
        $c = $this->candidatas->guardar($p, $conteudo, [
            'origem' => OrigemFoto::Envio, 'fonte' => mb_substr(basename($caminho), 0, 160), 'motivo' => $produto ? 'escolhido no envio' : 'nome do arquivo', 'confianca' => 100,
        ]);
        $info = ['id' => $p->id, 'referencia' => $p->referencia, 'nome' => $p->nome];
        if (! $c) {
            return ['ok' => false, 'motivo' => 'Não é uma foto, é pequena demais ou já foi enviada', 'produto' => $info];
        }
        $aprovada = $aprovar && $this->candidatas->aprovar($p, [$c->id], $usuarioId, 'Fotos enviadas em lote', recusarOutras: false) > 0;

        return ['ok' => true, 'produto' => $info, 'aprovada' => $aprovada];
    }

    /** O produto do arquivo, pelo caminho (pastas e nome). O código mais longo que casa vence. */
    public function identificar(string $caminho): ?Produto
    {
        $partes = array_values(array_filter(explode('/', str_replace('\\', '/', $caminho))));
        if (! $partes) {
            return null;
        }
        $nome = (string) preg_replace('/\.[a-z0-9]{2,5}$/i', '', (string) array_pop($partes));
        $codigos = [];
        foreach ([$nome, ...array_reverse($partes)] as $texto) {
            $texto = mb_strtoupper(trim(Str::ascii($texto)));
            $semNumero = (string) preg_replace('/(\s*\(\d{1,3}\)|[\s_.-]+\d{1,3})$/', '', $texto); // "_01", "-2", " (3)"
            array_push($codigos, $texto, $semNumero, ...preg_split('/[\s_.]+/', $semNumero));
        }
        $codigos = array_values(array_unique(array_filter($codigos, fn ($c) => mb_strlen($c) >= 4)));
        usort($codigos, fn ($a, $b) => mb_strlen($b) <=> mb_strlen($a));
        foreach ($codigos as $codigo) {
            if ($p = $this->porCodigo($codigo)) {
                return $p;
            }
        }

        return null;
    }

    private function porCodigo(string $codigo): ?Produto
    {
        $p = Produto::query()->where('referencia', $codigo)->first();
        if ($p) {
            return $p;
        }
        $ids = Variante::query()->where(fn ($q) => $q->where('ean', $codigo)->orWhere('codigoInterno', $codigo)->orWhere('referenciaLoja', $codigo))
            ->distinct()->pluck('produtoId');

        return $ids->count() === 1 ? Produto::query()->find($ids[0]) : null;
    }
}
