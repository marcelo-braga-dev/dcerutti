<?php

namespace App\Support;

use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;

/**
 * Autorização do gestor para desconto acima do limite da vendedora (docs/32): o gestor digita a senha no próprio caixa
 * e o servidor devolve este token, cifrado e assinado (APP_KEY). Vale só para a vendedora que pediu, até o desconto
 * autorizado (fração do subtotal), por MINUTOS e uma vez só (marcada como usada quando a venda é gravada).
 */
class AutorizacaoDesconto
{
    public const MINUTOS = 10;

    public static function emitir(string $gestorId, string $vendedorId, float $parte): string
    {
        return Crypt::encryptString(json_encode(['g' => $gestorId, 'v' => $vendedorId, 'p' => round($parte, 4), 'exp' => now()->addMinutes(self::MINUTOS)->getTimestamp(), 'n' => bin2hex(random_bytes(8))]));
    }

    /**
     * Confere o token para esta vendedora e este desconto. Devolve o id do gestor, ou null se não vale.
     */
    public static function conferir(?string $token, string $vendedorId, float $parte): ?string
    {
        if (! $token) {
            return null;
        }
        try {
            $d = json_decode(Crypt::decryptString($token), true, flags: JSON_THROW_ON_ERROR);
        } catch (DecryptException|\JsonException) {
            return null;
        }
        $valido = is_array($d) && ($d['v'] ?? null) === $vendedorId && ($d['exp'] ?? 0) >= now()->getTimestamp()
            && $parte <= (float) ($d['p'] ?? -1) + 1e-9 && ! Cache::has(self::chave($token));

        return $valido ? (string) $d['g'] : null;
    }

    /** Marca o token como usado (uma venda só por autorização). */
    public static function usar(string $token): void
    {
        Cache::put(self::chave($token), true, now()->addMinutes(self::MINUTOS + 5));
    }

    private static function chave(string $token): string
    {
        return 'caixa:autorizacao:usada:'.hash('sha256', $token);
    }
}
