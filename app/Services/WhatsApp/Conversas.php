<?php

namespace App\Services\WhatsApp;

use App\Enums\Papel;
use App\Exceptions\ErroNegocio;
use App\Models\Atendimento;
use App\Models\User;
use App\Models\VinculoNumero;
use App\Models\WhatsAppConexao;
use App\Models\WhatsAppConversa;
use App\Models\WhatsAppMidia;
use App\Support\Telefone;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * De quem é cada conversa e quem pode ver (docs/33, seção 6). A cliente com ficha é da vendedora da carteira (D-30);
 * contato novo fica sem responsável e quem responder primeiro assume. O gestor vê tudo e não vira responsável.
 */
class Conversas
{
    /** As conversas que a pessoa pode ver: as dela e as novas, nos números em que atende; e todas, nos números divididos a que está ligada. */
    public static function escopo(User $u): Builder
    {
        $q = WhatsAppConversa::query();
        if ($u->ehGestor()) {
            return $q;
        }
        $numeros = VinculoNumero::query()->where('usuarioId', $u->id)->whereNull('fimEm')->select('numeroId');

        return $q->whereHas('conexao', fn ($c) => $c->where(fn ($w) => $w->where('equipeToda', true)->orWhereIn('numeroId', $numeros)))
            ->where(fn ($w) => $w->where('responsavelId', $u->id)->orWhereNull('responsavelId')
                ->orWhereHas('conexao', fn ($c) => $c->whereIn('numeroId', $numeros)->whereHas('numero', fn ($n) => $n->where('todosVeemConversas', true))));
    }

    /** Sem permissão, a mesma resposta de quem não existe. */
    public static function doEscopo(User $u, int $id): WhatsAppConversa
    {
        return self::escopo($u)->with('conexao.numero')->find($id) ?? throw new ErroNegocio('Conversa não encontrada.');
    }

    /** A conversa mais recente deste telefone num número que envia pelo painel, se a pessoa já escreveu para ele. */
    public static function comTelefone(Builder $q, ?string $telefone): ?WhatsAppConversa
    {
        $digitos = Telefone::digitos((string) $telefone);
        $digitos = preg_match('/^55\d{10,11}$/', $digitos) ? substr($digitos, 2) : $digitos;
        if (strlen($digitos) < 10) {
            return null;
        }

        return $q->where('telefone', $digitos)->whereNotNull('ultimaRecebidaEm')->whereHas('conexao', fn ($c) => $c->where('modo', 'completo')->whereIn('situacao', ['conectado', 'restrito']))
            ->with(['conexao.numero', 'cliente:id,nome'])->latest('ultimaRecebidaEm')->first();
    }

    /**
     * A conversa com este telefone, para abrir o chat a partir das outras telas. Sem conversa ainda, começa uma: ela só
     * aparece na lista depois da primeira mensagem, e quem a pessoa pode chamar é decidido em Protecao.
     */
    public function comecar(User $u, string $telefone): WhatsAppConversa
    {
        $d = Telefone::digitos($telefone);
        if (strlen($d) < 10 || strlen($d) > 15) {
            throw new ErroNegocio('Este telefone está incompleto. Corrija o cadastro, com DDD.');
        }
        $jid = (strlen($d) <= 11 ? "55{$d}" : $d).'@s.whatsapp.net';
        $telefone = (string) Contato::telefone($jid);
        $numeros = VinculoNumero::query()->where('usuarioId', $u->id)->whereNull('fimEm')->pluck('numeroId')->all();
        $conexoes = WhatsAppConexao::query()->whereNotNull('conectadaEm')->with('numero')->orderBy('id')->get();
        if ($conexoes->contains(fn ($c) => Telefone::digitos($c->numero->telefone) === $telefone)) {
            throw new ErroNegocio('Este é o número da própria loja.');
        }
        // Quem pode enviar agora vem antes; depois, o número em que a pessoa atende.
        $conexoes = $conexoes->filter(fn ($c) => $u->ehGestor() || $c->equipeToda || in_array($c->numeroId, $numeros, true))
            ->sortBy(fn ($c) => [$c->modo === 'completo' && in_array($c->situacao, ['conectado', 'restrito'], true) ? 0 : 1, in_array($c->numeroId, $numeros, true) ? 0 : 1, $c->id])->values();
        if ($conexoes->isEmpty()) {
            throw new ErroNegocio('Nenhum número de WhatsApp está ligado a você no painel. Fale com a gestão.');
        }
        $divididas = $conexoes->filter(fn ($c) => $c->numero->todosVeemConversas && in_array($c->numeroId, $numeros, true))->values();
        $existentes = WhatsAppConversa::query()->whereIn('conexaoId', $conexoes->pluck('id'))->where('telefone', $telefone)->with('responsavel:id,name')->get()
            ->sortBy(fn ($c) => [$conexoes->search(fn ($x) => $x->id === $c->conexaoId), -($c->ultimaMensagemEm?->getTimestamp() ?? 0)])->values();
        $visivel = $existentes->first(fn ($c) => $u->ehGestor() || ! $c->responsavelId || $c->responsavelId === $u->id || $divididas->contains('id', $c->conexaoId));
        if ($visivel) {
            return $visivel;
        }
        $ficha = Contato::ficha($telefone);
        $dona = $existentes->first()?->responsavel ?? ($ficha?->vendedor?->ativo ? User::query()->find($ficha->vendedorId) : null);
        if ($dona && ! $u->ehGestor() && $dona->id !== $u->id) {
            // Cliente de colega: só por um número dividido, e ela continua a responsável.
            return $divididas->isNotEmpty() ? $this->achar($divididas->first(), $jid, null, null)
                : throw new ErroNegocio('Quem atende esta pessoa no WhatsApp é '.explode(' ', $dona->name)[0].'. Peça à gestão para passar a conversa.');
        }

        return $this->achar($conexoes->first(), $jid, null, null);
    }

    /** O painel já tem um número? Então todo botão de WhatsApp abre o chat interno, e não o link comum. */
    public static function enviaPeloPainel(): bool
    {
        return config('services.whatsapp.url') && WhatsAppConexao::query()->whereNotNull('conectadaEm')->exists();
    }

    /** Contador do menu: quem espera resposta. `null` quando não há o que mostrar (nenhum número já conectado). */
    public static function contador(User $u): ?int
    {
        if (! config('services.whatsapp.url')) {
            return null;
        }
        if (! WhatsAppConexao::query()->whereNotNull('conectadaEm')->exists()) {
            return $u->ehGestor() ? 0 : null;
        }

        return self::escopo($u)->whereNotNull('esperandoDesde')->where('tipoContato', '<>', 'nao_cliente')->count();
    }

    /** Acha ou cria a conversa do contato, unindo o código interno (lid) ao telefone quando os dois aparecem. */
    public function achar(WhatsAppConexao $c, string $jid, ?string $lid, ?string $nome): WhatsAppConversa
    {
        $jid = Contato::limpar($jid);
        $lid = $lid ? Contato::limpar($lid) : (Contato::ehLid($jid) ? $jid : null);
        $lid = Contato::ehLid($lid) ? $lid : null;

        return DB::transaction(function () use ($c, $jid, $lid, $nome) {
            WhatsAppConexao::query()->whereKey($c->id)->lockForUpdate()->first(['id']);
            $conversa = WhatsAppConversa::query()->where('conexaoId', $c->id)->where('contatoJid', $jid)->first();
            $porLid = $lid ? WhatsAppConversa::query()->where('conexaoId', $c->id)->where('contatoLid', $lid)->when($conversa, fn ($q) => $q->whereKeyNot($conversa->id))->first() : null;
            if (! $conversa && $porLid) {
                $conversa = $porLid;
                if (! Contato::ehLid($jid)) {
                    $conversa->fill(['contatoJid' => $jid, 'telefone' => Contato::telefone($jid)]);
                }
            } elseif ($conversa && $porLid && ! Contato::ehLid($jid)) {
                // A mesma pessoa em duas conversas: fica a do telefone, com as mensagens das duas.
                $conversa->fill(['responsavelId' => $conversa->responsavelId ?? $porLid->responsavelId, 'clienteId' => $conversa->clienteId ?? $porLid->clienteId]);
                $porLid->mensagens()->update(['conversaId' => $conversa->id]);
                if ($porLid->foto) {
                    Storage::disk('local')->delete($porLid->foto);
                }
                $porLid->delete();
            }
            // Começada pelo painel com o telefone da ficha: o endereço certo (com ou sem o nono dígito) é o que o WhatsApp informa.
            if (! $conversa && ($telefone = Contato::telefone($jid))) {
                $conversa = WhatsAppConversa::query()->where('conexaoId', $c->id)->where('telefone', $telefone)->first();
                $conversa?->fill(['contatoJid' => $jid]);
            }
            $conversa ??= new WhatsAppConversa(['conexaoId' => $c->id, 'contatoJid' => $jid, 'telefone' => Contato::telefone($jid)]);
            $conversa->contatoLid ??= $lid;
            if ($nome) {
                $conversa->nome = mb_substr($nome, 0, 120);
            }
            $this->reconhecer($conversa, $c);
            $conversa->save();

            return $conversa;
        });
    }

    /** Liga à ficha pelo telefone e define a responsável, se ainda não houver. */
    private function reconhecer(WhatsAppConversa $conversa, WhatsAppConexao $c): void
    {
        if (! $conversa->clienteId && ($ficha = Contato::ficha($conversa->telefone))) {
            $conversa->clienteId = $ficha->id;
            $conversa->tipoContato = 'contato';
            if ($ficha->vendedor?->ativo) {
                $conversa->responsavelId = $ficha->vendedorId;
            }
        }
        if (! $conversa->exists && ! $conversa->responsavelId && ! $c->equipeToda) {
            $donas = VinculoNumero::query()->where('numeroId', $c->numeroId)->whereNull('fimEm')
                ->whereHas('usuario', fn ($q) => $q->where('ativo', true)->whereIn('papel', Papel::comCarteira()))->pluck('usuarioId')->unique();
            if ($donas->count() === 1) {
                $conversa->responsavelId = $donas->first();
            }
        }
    }

    /** A conversa é de uma colega, num número dividido: a pessoa responde sem virar responsável. */
    private static function respondePelaColega(User $u, WhatsAppConversa $conversa): bool
    {
        return $conversa->responsavelId && $conversa->responsavelId !== $u->id && $conversa->conexao->numero->todosVeemConversas
            && VinculoNumero::query()->where('usuarioId', $u->id)->where('numeroId', $conversa->conexao->numeroId)->whereNull('fimEm')->exists();
    }

    /** Contato novo: a primeira a assumir fica. O gestor responde sem virar responsável. */
    public function assumir(User $u, WhatsAppConversa $conversa): void
    {
        if ($conversa->responsavelId === $u->id || ! $u->atendeClientes() || self::respondePelaColega($u, $conversa)) {
            return;
        }
        $n = WhatsAppConversa::query()->whereKey($conversa->id)->whereNull('responsavelId')->update(['responsavelId' => $u->id, 'atualizadoEm' => now()->format('Y-m-d H:i:s.v')]);
        $conversa->refresh();
        if (! $n && $conversa->responsavelId !== $u->id) {
            throw new ErroNegocio(explode(' ', (string) $conversa->responsavel?->name)[0].' já está atendendo esta conversa.');
        }
    }

    /** Só o gestor. A carteira não muda: é a conversa que troca de mãos. */
    public function passar(User $u, WhatsAppConversa $conversa, string $para): void
    {
        if (! $u->ehGestor()) {
            throw new ErroNegocio('Só o gestor passa a conversa para outra pessoa.');
        }
        if (! User::query()->whereKey($para)->atendem()->where('ativo', true)->exists()) {
            throw new ErroNegocio('Escolha uma vendedora ativa.');
        }
        $conversa->update(['responsavelId' => $para]);
    }

    /** O atendimento aberto da pessoa acompanha a conversa: quem escreveu pede retorno agora; respondida, fica para amanhã. */
    public function refletirNoAtendimento(WhatsAppConversa $conversa, bool $nossa): void
    {
        $a = $this->atendimentoAberto($conversa);
        if (! $a) {
            return;
        }
        $agora = now();
        if (! $nossa) {
            if (! $a->pedidoId && (! $a->proximoContatoEm || $a->proximoContatoEm > $agora)) {
                $a->update(['proximoContatoEm' => $agora]);
            }

            return;
        }
        $a->update([
            'ultimoContatoEm' => $agora, 'primeiroContatoEm' => $a->primeiroContatoEm ?? $agora, ...($a->etapa->value === 'novo' ? ['etapa' => 'em_conversa'] : []),
            ...(! $a->pedidoId && (! $a->proximoContatoEm || $a->proximoContatoEm <= $agora) ? ['proximoContatoEm' => $agora->copy()->addDay()] : []),
        ]);
    }

    public function atendimentoAberto(WhatsAppConversa $conversa): ?Atendimento
    {
        $t = $conversa->telefone;
        if (! $conversa->clienteId && ! $t) {
            return null;
        }

        return Atendimento::query()->whereNull('fechadoEm')->where(fn ($q) => $q
            ->when($conversa->clienteId, fn ($w) => $w->orWhere('clienteId', $conversa->clienteId))
            ->when($t, fn ($w) => $w->orWhereIn('contatoTelefone', [Telefone::formatar($t), $t])))->latest('criadoEm')->first();
    }

    /** Apaga conversas com tudo o que têm, inclusive os arquivos (LGPD e prazo de guarda). */
    public function apagar(Builder $conversas): int
    {
        $ids = $conversas->pluck('id');
        $caminhos = WhatsAppMidia::query()->whereNotNull('caminho')->whereHas('mensagem', fn ($q) => $q->whereIn('conversaId', $ids))->pluck('caminho')->all();
        $fotos = WhatsAppConversa::query()->whereIn('id', $ids)->whereNotNull('foto')->pluck('foto')->all();
        $n = WhatsAppConversa::query()->whereIn('id', $ids)->delete();
        Storage::disk('local')->delete([...$caminhos, ...$fotos]);

        return $n;
    }
}
