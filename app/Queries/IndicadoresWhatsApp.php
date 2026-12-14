<?php

namespace App\Queries;

use App\Models\User;
use App\Models\Venda;
use App\Models\WhatsAppConversa;
use App\Models\WhatsAppMensagem;
use App\Services\WhatsApp\Expediente;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;

/**
 * Como a loja atende pelo WhatsApp (docs/33, seção 4.5). O tempo de resposta conta a partir do horário de atendimento:
 * quem escreve de madrugada começa a esperar quando a loja abre. Mensagem automática não é resposta.
 */
class IndicadoresWhatsApp
{
    public function __construct(private Expediente $expediente) {}

    /** @return array<string, mixed> */
    public function calcular(int $dias): array
    {
        $desde = CarbonImmutable::now()->subDays($dias);
        $conversas = WhatsAppConversa::query()->where('tipoContato', '<>', 'nao_cliente')->where('ultimaMensagemEm', '>=', $desde)->get(['id', 'clienteId', 'responsavelId', 'criadoEm'])->keyBy('id');
        $tempos = [];
        $enviadas = [];
        $atendidas = [];
        $recebidas = 0;
        $comRecebida = [];
        $atual = null;
        $espera = null;
        $linhas = WhatsAppMensagem::query()->toBase()->join('whatsapp_conversa as c', 'c.id', '=', 'whatsapp_mensagem.conversaId')->where('c.tipoContato', '<>', 'nao_cliente')
            ->whereIn('direcao', ['entrada', 'saida'])->where('automatica', false)->where('situacao', '<>', 'falhou')->where('horarioEm', '>=', $desde->format('Y-m-d H:i:s'))
            ->orderBy('conversaId')->orderBy('horarioEm')->orderBy('whatsapp_mensagem.id')->select(['conversaId', 'direcao', 'autorId', 'horarioEm'])->cursor();
        foreach ($linhas as $m) {
            if ($m->conversaId !== $atual) {
                [$atual, $espera] = [$m->conversaId, null];
            }
            $quando = CarbonImmutable::parse($m->horarioEm);
            if ($m->direcao === 'entrada') {
                $recebidas++;
                $comRecebida[$m->conversaId] = true;
                $espera ??= $quando;

                continue;
            }
            $quem = $m->autorId ?? 'celular';
            $enviadas[$quem] = ($enviadas[$quem] ?? 0) + 1;
            $atendidas[$quem][$m->conversaId] = true;
            if ($espera) {
                $inicio = $this->expediente->proximaAbertura($espera) ?? $espera;
                $tempos[$quem][] = max(0, $quando->getTimestamp() - $inicio->getTimestamp());
                $espera = null;
            }
        }
        $esperando = WhatsAppConversa::query()->where('tipoContato', '<>', 'nao_cliente')->whereNotNull('esperandoDesde')->get(['responsavelId', 'esperandoDesde']);
        $compraram = Venda::query()->whereIn('clienteId', $conversas->only(array_keys($comRecebida))->pluck('clienteId')->filter()->unique())->where('data', '>=', $desde)->distinct()->pluck('clienteId')->flip();
        $converteu = fn (Collection $c): int => $c->only(array_keys($comRecebida))->filter(fn ($x) => $x->clienteId && $compraram->has($x->clienteId))->unique('clienteId')->count();
        $pessoas = User::query()->atendem()->where('ativo', true)->orderBy('name')->pluck('name', 'id')
            ->union(User::query()->whereIn('id', array_diff(array_keys($enviadas), ['celular']))->pluck('name', 'id'))->all();
        $pessoas['celular'] = null;
        $equipe = [];
        foreach ($pessoas as $id => $nome) {
            $minhas = $esperando->where('responsavelId', $id);
            $linha = [
                'id' => (string) $id, 'nome' => $nome, 'conversas' => count($atendidas[$id] ?? []), 'enviadas' => $enviadas[$id] ?? 0, 'minutosResposta' => self::mediana($tempos[$id] ?? []),
                'esperando' => $nome === null ? 0 : $minhas->count(), 'compraram' => $nome === null ? 0 : $converteu($conversas->where('responsavelId', $id)),
            ];
            if ($nome !== null || $linha['enviadas']) {
                $equipe[] = $linha;
            }
        }

        return [
            'conversas' => count($comRecebida), 'novas' => $conversas->where('criadoEm', '>=', $desde)->count(), 'recebidas' => $recebidas, 'enviadas' => array_sum($enviadas), 'minutosResposta' => self::mediana(array_merge(...array_values($tempos))),
            'esperando' => $esperando->count(), 'semResponsavel' => $esperando->whereNull('responsavelId')->count(), 'esperaMaisAntiga' => $esperando->min('esperandoDesde')?->toIso8601String(), 'compraram' => $converteu($conversas),
            'automaticas' => WhatsAppMensagem::query()->where('automatica', true)->where('situacao', '<>', 'falhou')->where('horarioEm', '>=', $desde)->count(), 'equipe' => $equipe,
        ];
    }

    /** A mediana: uma conversa esquecida por dias não distorce o número. @param list<int> $segundos */
    private static function mediana(array $segundos): ?int
    {
        return $segundos ? (int) round(collect($segundos)->median() / 60) : null;
    }
}
