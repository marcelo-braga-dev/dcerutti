<?php

namespace App\Enums;

use App\Support\Pecas;

/**
 * Grupo da categoria: organiza o menu da loja e o filtro do catálogo e escolhe o guia de medidas. Sem grupo, a categoria
 * fica em "Outras peças" no menu e em "Outros" no filtro.
 */
enum GrupoCategoria: string
{
    case Cima = 'cima';
    case Baixo = 'baixo';
    case Vestidos = 'vestidos';
    case Frio = 'frio';
    case Intima = 'intima';
    case Acessorios = 'acessorios';

    /** Nomes sem acento, para dar um grupo à categoria que nasce da importação ou do cadastro da peça. */
    private const NOMES = [
        'cima' => ['camisetas', 'blusas', 'camisas', 'camisas polo', 'regatas', 'tops', 'bodies', 'batas'],
        'baixo' => ['calcas', 'bermudas', 'shorts', 'saias', 'leggings'],
        'vestidos' => ['vestidos', 'macacoes'],
        'frio' => ['jaquetas', 'moletons', 'casacos', 'tricos', 'blazers', 'coletes', 'sueteres'],
        'intima' => ['calcinhas', 'sutias', 'cuecas', 'meias', 'pijamas', 'roupas intimas', 'ceroulas'],
        'acessorios' => ['calcados', 'bolsas', 'cintos', 'acessorios', 'lencos', 'gorros', 'bones', 'malas', 'necessaires', 'kits'],
    ];

    public static function sugerido(string $nome): ?self
    {
        $n = Pecas::normalizar($nome);
        foreach (self::NOMES as $valor => $nomes) {
            if (in_array($n, $nomes, true)) {
                return self::from($valor);
            }
        }

        return null;
    }

    public function noMenu(): string
    {
        return match ($this) {
            self::Cima => 'Partes de cima',
            self::Baixo => 'Partes de baixo',
            self::Vestidos => 'Vestidos e macacões',
            self::Frio => 'Frio',
            self::Intima => 'Íntima e pijamas',
            self::Acessorios => 'Calçados e acessórios',
        };
    }

    /** Rótulos de GRUPOS_CATEGORIA em resources/js/lib/catalogo.ts; o guia de medidas depende deles. */
    public function noFiltro(): string
    {
        return match ($this) {
            self::Cima, self::Frio => 'Parte de cima',
            self::Baixo => 'Parte de baixo',
            self::Vestidos => 'Vestidos e macacões',
            self::Intima => 'Íntimas e pijamas',
            self::Acessorios => 'Acessórios e kits',
        };
    }
}
