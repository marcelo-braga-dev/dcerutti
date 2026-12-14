<?php

namespace App\Services\WhatsApp;

use App\Models\Cliente;
use App\Support\Telefone;

/** Endereços do WhatsApp (jid) e telefones da loja (DDD + 9 dígitos). */
class Contato
{
    public static function ehPessoa(string $jid): bool
    {
        return (bool) preg_match('/^\d{5,20}(:\d+)?@(s\.whatsapp\.net|lid)$/', $jid);
    }

    /** Sem o número do aparelho: "5549…:12@s.whatsapp.net" → "5549…@s.whatsapp.net". */
    public static function limpar(string $jid): string
    {
        return (string) preg_replace('/:\d+@/', '@', $jid);
    }

    public static function ehLid(?string $jid): bool
    {
        return str_ends_with((string) $jid, '@lid');
    }

    /**
     * Telefone para achar a ficha: celular brasileiro sai com 11 dígitos, mesmo quando o WhatsApp devolve sem o nono.
     * Estrangeiro sai com o "+" (conversa, mas não vira ficha: RN-02). Código interno (lid) não tem telefone.
     */
    public static function telefone(string $jid): ?string
    {
        if (self::ehLid($jid)) {
            return null;
        }
        $d = Telefone::digitos(explode('@', self::limpar($jid))[0]);
        if (preg_match('/^55(\d{2})([6-9]\d{7})$/', $d, $m)) {
            return "{$m[1]}9{$m[2]}";
        }
        if (preg_match('/^55(\d{10,11})$/', $d, $m)) {
            return $m[1];
        }

        return $d === '' ? null : "+{$d}";
    }

    public static function ficha(?string $telefone): ?Cliente
    {
        if (! Telefone::celularValido($telefone) || str_starts_with((string) $telefone, '+')) {
            return null;
        }

        return Cliente::query()->whereIn('telefone', [Telefone::formatar($telefone), Telefone::digitos($telefone)])->orderBy('criadoEm')->with('vendedor:id,ativo')->first();
    }
}
