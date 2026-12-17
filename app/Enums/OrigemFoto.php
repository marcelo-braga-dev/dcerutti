<?php

namespace App\Enums;

/** De onde veio uma foto sugerida (docs/34). */
enum OrigemFoto: string
{
    /** Loja on-line da marca (Hering, Acostamento...). */
    case Marca = 'marca';

    /** Busca de imagens da web (Brave ou SerpApi). */
    case Web = 'web';

    /** Enviada em lote pelo painel (a pasta do fornecedor). */
    case Envio = 'envio';

    /** Outro produto do site, do mesmo modelo. */
    case Site = 'site';

    /** Colada ou arrastada no painel por quem achou a foto na web (busca assistida). */
    case Manual = 'manual';

    public function rotulo(): string
    {
        return match ($this) {
            self::Marca => 'Loja da marca',
            self::Web => 'Busca na web',
            self::Envio => 'Enviada',
            self::Site => 'Outro produto do site',
            self::Manual => 'Escolhida na web',
        };
    }
}
