<?php

namespace App\Enums;

/**
 * Gerado de prisma/schema.prisma (enum Papel). O valor é o que está gravado no banco.
 * O gerente atende clientes como o vendedor e também cuida do catálogo, das promoções e dos cupons, sem ver custo (docs/06).
 */
enum Papel: string
{
    case Cliente = 'cliente';
    case Vendedor = 'vendedor';
    case Gerente = 'gerente';
    case Gestor = 'gestor';

    /** Papéis que têm carteira de clientes, meta e entram no rodízio (o gestor não tem carteira, D-14). @return list<self> */
    public static function comCarteira(): array
    {
        return [self::Vendedor, self::Gerente];
    }

    /** Papéis da equipe (painel e caixa). @return list<self> */
    public static function equipe(): array
    {
        return [self::Vendedor, self::Gerente, self::Gestor];
    }

    public function rotulo(): string
    {
        return match ($this) {
            self::Cliente => 'Cliente',
            self::Vendedor => 'Vendedor',
            self::Gerente => 'Gerente',
            self::Gestor => 'Gestor',
        };
    }
}
