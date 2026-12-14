<?php

namespace App\Services\WhatsApp;

use App\Services\Config;
use App\Support\Datas;
use Carbon\CarbonImmutable;
use DateTimeInterface;

/** Horário de atendimento pelo WhatsApp (Configurações → WhatsApp), no fuso da loja. Dia com campo vazio é fechado. */
class Expediente
{
    public function __construct(private Config $config) {}

    /** @return ?array{0: CarbonImmutable, 1: CarbonImmutable} Abertura e fechamento daquele dia. */
    private function doDia(CarbonImmutable $dia): ?array
    {
        $campo = match ($dia->dayOfWeek) {
            0 => 'domingo', 6 => 'sabado', default => 'semana',
        };
        $h = (array) $this->config->get("whatsapp.horario.{$campo}");
        if (! self::valido($h['abre'] ?? '') || ! self::valido($h['fecha'] ?? '') || $h['abre'] >= $h['fecha']) {
            return null;
        }

        return [$dia->setTimeFromTimeString($h['abre']), $dia->setTimeFromTimeString($h['fecha'])];
    }

    public static function valido(mixed $hora): bool
    {
        return is_string($hora) && (bool) preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $hora);
    }

    public function aberto(DateTimeInterface $quando): bool
    {
        $t = CarbonImmutable::instance($quando)->setTimezone(Datas::FUSO);
        $h = $this->doDia($t);

        return $h !== null && $t >= $h[0] && $t < $h[1];
    }

    /** A partir de quando a equipe pode responder: agora, se está aberto, ou a próxima abertura. Null = nunca abre. */
    public function proximaAbertura(DateTimeInterface $quando): ?CarbonImmutable
    {
        $t = CarbonImmutable::instance($quando)->setTimezone(Datas::FUSO);
        for ($i = 0; $i < 8; $i++) {
            $h = $this->doDia($t->addDays($i));
            if ($h && $t < $h[1]) {
                return $t->max($h[0]);
            }
        }

        return null;
    }
}
