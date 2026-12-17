<?php

namespace App\Enums;

/** Onde está uma importação de planilha (docs/25). A desfeita continua concluída, com `desfeitaEm`. */
enum SituacaoImportacao: string
{
    /** Enviada e lida; ninguém gravou ainda. Expira sozinha. */
    case Rascunho = 'rascunho';

    case Gravando = 'gravando';

    case Concluida = 'concluida';

    /** A gravação falhou e nada mudou no site: dá para tentar de novo. */
    case Falhou = 'falhou';

    /** Ainda dá para conferir e gravar? */
    public function aberta(): bool
    {
        return $this === self::Rascunho || $this === self::Falhou;
    }
}
