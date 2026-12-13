<?php

namespace App\Models\Concerns;

use App\Enums\AreaAlteracao;
use App\Services\HistoricoDeAlteracoes as Historico;

/**
 * Criar, editar e apagar o model entra no histórico de alterações. Só vale para o que passa pelo model: `update` e
 * `delete` direto na consulta não disparam eventos e precisam registrar à parte.
 */
trait ComHistorico
{
    abstract protected function areaDoHistorico(): AreaAlteracao;

    abstract protected function tituloDoHistorico(): string;

    /** Campos acompanhados: atributo → nome na tela. @return array<string, string> */
    abstract protected function camposDoHistorico(): array;

    protected static function bootComHistorico(): void
    {
        static::created(fn (self $m) => $m->anotar(Historico::CRIADO, fn (string $c) => [null, $m->getAttribute($c)]));
        static::updated(fn (self $m) => $m->anotar(Historico::EDITADO, fn (string $c) => $m->wasChanged($c) ? [$m->getOriginal($c), $m->getAttribute($c)] : null));
        static::deleted(fn (self $m) => $m->anotar(Historico::APAGADO, fn (string $c) => [$m->getAttribute($c), null]));
    }

    /** Para pular o que não interessa conferir (ex.: cupons gerados sozinhos). */
    protected function foraDoHistorico(string $acao): bool
    {
        return false;
    }

    /** O texto que aparece na tela. */
    protected function valorNoHistorico(string $campo, mixed $valor): ?string
    {
        return Historico::texto($valor);
    }

    protected function produtoDoHistorico(): ?int
    {
        return null;
    }

    private function anotar(string $acao, callable $valores): void
    {
        if ($this->foraDoHistorico($acao)) {
            return;
        }
        rescue(function () use ($acao, $valores) {
            $campos = [];
            foreach ($this->camposDoHistorico() as $campo => $rotulo) {
                if (! $par = $valores($campo)) {
                    continue;
                }
                if ($this->areaDoHistorico() === AreaAlteracao::Custo) {
                    $campos[] = Historico::dinheiro($rotulo, ...array_map(fn ($v) => $v === null ? null : (float) $v, $par));

                    continue;
                }
                [$de, $para] = array_map(fn ($v) => $v === null ? null : $this->valorNoHistorico($campo, $v), $par);
                if ($de !== null || $para !== null) {
                    $campos[] = ['campo' => $rotulo, 'de' => $de, 'para' => $para];
                }
            }
            if ($campos || $acao !== Historico::EDITADO) {
                Historico::registrar($this->areaDoHistorico(), $acao, $this->tituloDoHistorico(), $campos, $this->produtoDoHistorico());
            }
        });
    }
}
