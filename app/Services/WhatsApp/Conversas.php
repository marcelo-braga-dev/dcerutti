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
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * De quem é cada conversa e quem pode ver (docs/33, seção 6). Só entra num número quem está ligado a ele. O supervisor vê
 * todas as conversas do número; as outras pessoas, só aquelas de que são responsáveis. A cliente com ficha é da vendedora
 * da carteira (D-30), se ela atende pelo número. O resto fica sem responsável: o supervisor assume ou passa para alguém.
 */
class Conversas
{
    /** Os números a que a pessoa está ligada e se ela os supervisiona. O gestor supervisiona todo número a que está ligado. @return Collection<int, bool> */
    public static function numerosDe(User $u): Collection
    {
        return VinculoNumero::query()->where('usuarioId', $u->id)->whereNull('fimEm')->get(['numeroId', 'supervisor'])->mapWithKeys(fn ($v) => [$v->numeroId => $v->supervisor || $u->ehGestor()]);
    }

    public static function supervisiona(User $u, int $numeroId): bool
    {
        return self::numerosDe($u)->get($numeroId) === true;
    }

    /** As conversas que a pessoa pode ver: todas nos números que supervisiona e as suas nos outros a que está ligada. */
    public static function escopo(User $u): Builder
    {
        $ligados = VinculoNumero::query()->where('usuarioId', $u->id)->whereNull('fimEm')->select('numeroId');
        $supervisionados = (clone $ligados)->when(! $u->ehGestor(), fn ($v) => $v->where('supervisor', true));

        return WhatsAppConversa::query()->where(fn ($w) => $w->whereHas('conexao', fn ($c) => $c->whereIn('numeroId', $supervisionados))
            ->orWhere(fn ($x) => $x->where('responsavelId', $u->id)->whereHas('conexao', fn ($c) => $c->whereIn('numeroId', $ligados))));
    }

    /** Quem pode ficar responsável por conversas do número: as pessoas ligadas a ele, ativas e com carteira. */
    public static function equipeDo(int $numeroId): Builder
    {
        return User::query()->atendem()->where('ativo', true)->whereHas('vinculosNumero', fn ($v) => $v->where('numeroId', $numeroId)->whereNull('fimEm'));
    }

    /**
     * Depois de ligar ou tirar alguém de um número: conversa de quem não atende mais por ele fica sem responsável, com a
     * supervisão, e a de cliente com ficha vai para a dona da carteira, se ela está no número.
     */
    public static function acertarResponsaveis(?int $numeroId = null): void
    {
        $agora = now()->format('Y-m-d H:i:s.v');
        $ligada = fn (string $pessoa) => VinculoNumero::query()->whereNull('fimEm')->whereHas('usuario', fn ($q) => $q->where('ativo', true)->whereIn('papel', Papel::comCarteira()))
            ->whereColumn('vinculo_numero.numeroId', 'c.numeroId')->whereColumn('vinculo_numero.usuarioId', $pessoa);
        $conversas = fn () => DB::table('whatsapp_conversa as v')->join('whatsapp_conexao as c', 'c.id', '=', 'v.conexaoId')->when($numeroId, fn ($q) => $q->where('c.numeroId', $numeroId));
        $conversas()->whereNotNull('v.responsavelId')->whereNotExists($ligada('v.responsavelId'))->update(['v.responsavelId' => null, 'v.atualizadoEm' => $agora]);
        $conversas()->join('cliente as k', 'k.id', '=', 'v.clienteId')->whereNull('v.responsavelId')->whereExists($ligada('k.vendedorId'))->update(['v.responsavelId' => DB::raw('k.vendedorId'), 'v.atualizadoEm' => $agora]);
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
     * A conversa com este telefone, para abrir o chat a partir das outras telas (ou, na tela de conversas, no número
     * escolhido). Sem conversa ainda, começa uma: ela só aparece na lista depois da primeira mensagem, e quem a pessoa
     * pode chamar é decidido em Protecao.
     */
    public function comecar(User $u, string $telefone, ?int $numeroId = null): WhatsAppConversa
    {
        $d = Telefone::digitos($telefone);
        if (strlen($d) < 10 || strlen($d) > 15) {
            throw new ErroNegocio('Este telefone está incompleto. Corrija o cadastro, com DDD.');
        }
        $jid = (strlen($d) <= 11 ? "55{$d}" : $d).'@s.whatsapp.net';
        $telefone = (string) Contato::telefone($jid);
        $numeros = self::numerosDe($u);
        $conexoes = WhatsAppConexao::query()->whereNotNull('conectadaEm')->with('numero')->orderBy('id')->get();
        if ($conexoes->contains(fn ($c) => Telefone::digitos($c->numero->telefone) === $telefone)) {
            throw new ErroNegocio('Este é o número da própria loja.');
        }
        // Quem pode enviar agora vem antes; depois, o número principal da pessoa.
        $conexoes = $conexoes->filter(fn ($c) => $numeros->has($c->numeroId) && (! $numeroId || $c->numeroId === $numeroId))
            ->sortBy(fn ($c) => [$c->modo === 'completo' && in_array($c->situacao, ['conectado', 'restrito'], true) ? 0 : 1, $c->numeroId === $u->numeroPrincipalId ? 0 : 1, $c->id])->values();
        if ($conexoes->isEmpty()) {
            throw new ErroNegocio($numeroId ? 'Você não atende por este número.' : 'Nenhum número de WhatsApp está ligado a você no painel. Fale com a gestão.');
        }
        $supervisionada = $conexoes->first(fn ($c) => $numeros[$c->numeroId]);
        $existentes = WhatsAppConversa::query()->whereIn('conexaoId', $conexoes->pluck('id'))->where('telefone', $telefone)->with('responsavel:id,name')->get()
            ->sortBy(fn ($c) => [$conexoes->search(fn ($x) => $x->id === $c->conexaoId), -($c->ultimaMensagemEm?->getTimestamp() ?? 0)])->values();
        $visivel = $existentes->first(fn ($c) => $c->responsavelId === $u->id || $numeros[$conexoes->firstWhere('id', $c->conexaoId)->numeroId]);
        if ($visivel) {
            return $visivel;
        }
        $existente = $existentes->first();
        $ficha = Contato::ficha($telefone);
        $dona = $existente?->responsavel ?? ($ficha?->vendedor?->ativo ? User::query()->find($ficha->vendedorId) : null);
        if (($existente || $dona) && $dona?->id !== $u->id) {
            // De colega, ou à espera da supervisão: só por um número que a pessoa supervisiona.
            return $supervisionada ? $this->achar($supervisionada, $jid, null, null) : throw new ErroNegocio($dona
                ? 'Quem atende esta pessoa no WhatsApp é '.explode(' ', $dona->name)[0].'. Peça à supervisão do número para passar a conversa.'
                : 'Esta conversa ainda não tem responsável. Peça à supervisão do número para passar para você.');
        }
        $conexao = $existente ? $conexoes->firstWhere('id', $existente->conexaoId) : $conexoes->first();
        $conversa = $this->achar($conexao, $jid, null, null);
        // Quem não supervisiona só vê o que é seu: a conversa que começou já nasce com ela.
        if (! $numeros[$conexao->numeroId]) {
            $this->assumir($u, $conversa);
        }

        return $conversa;
    }

    /** A pessoa atende por algum número já conectado? Então os botões de WhatsApp dela abrem o chat interno, e não o link comum. */
    public static function enviaPeloPainel(User $u): bool
    {
        return config('services.whatsapp.url') && WhatsAppConexao::query()->whereNotNull('conectadaEm')->whereIn('numeroId', VinculoNumero::query()->where('usuarioId', $u->id)->whereNull('fimEm')->select('numeroId'))->exists();
    }

    /** Contador do menu: quem espera resposta, em todos os números da pessoa. `null` quando ela não atende por nenhum; o gestor vê o zero, para chegar à tela. */
    public static function contador(User $u): ?int
    {
        if (! config('services.whatsapp.url')) {
            return null;
        }
        if (! self::enviaPeloPainel($u)) {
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
                $this->unirAndamento($conversa, $porLid);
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

    /** A última mensagem das duas é a que vale: sem isso, a conversa unida perderia o lugar na lista. */
    private function unirAndamento(WhatsAppConversa $fica, WhatsAppConversa $sai): void
    {
        $fica->naoLidas += $sai->naoLidas;
        $fica->ultimaRecebidaEm = collect([$fica->ultimaRecebidaEm, $sai->ultimaRecebidaEm])->filter()->max();
        if ($sai->ultimaMensagemEm && (! $fica->ultimaMensagemEm || $sai->ultimaMensagemEm > $fica->ultimaMensagemEm)) {
            $fica->fill($sai->only(['ultimaMensagemEm', 'resumo', 'resumoNosso', 'esperandoDesde', 'resolvidaEm']));
        }
    }

    /**
     * O status escolhido nos botões da conversa. Mensagem nova da cliente volta para "esperando", e a resposta da equipe,
     * para "atendendo" (Entrada::atualizarConversa).
     */
    public function mudarStatus(WhatsAppConversa $conversa, string $status): void
    {
        if ($conversa->tipoContato === 'nao_cliente') {
            throw new ErroNegocio('Esta pessoa está em "Não clientes". Volte a conversa para a lista antes.');
        }
        if ($conversa->status() === $status) {
            return;
        }
        $conversa->update(match ($status) {
            // Se a última palavra foi dela, a espera conta desde lá; se foi nossa, começa agora.
            'esperando' => ['esperandoDesde' => $conversa->resumoNosso ? now() : $conversa->ultimaRecebidaEm ?? now(), 'resolvidaEm' => null],
            'resolvida' => ['esperandoDesde' => null, 'resolvidaEm' => now(), 'naoLidas' => 0],
            default => ['esperandoDesde' => null, 'resolvidaEm' => null, 'naoLidas' => 0],
        });
    }

    /** Liga à ficha pelo telefone e define a responsável, se ainda não houver. */
    private function reconhecer(WhatsAppConversa $conversa, WhatsAppConexao $c): void
    {
        if (! $conversa->clienteId && ($ficha = Contato::ficha($conversa->telefone))) {
            $conversa->clienteId = $ficha->id;
            $conversa->tipoContato = 'contato';
            if ($ficha->vendedorId && self::equipeDo($c->numeroId)->whereKey($ficha->vendedorId)->exists()) {
                $conversa->responsavelId = $ficha->vendedorId;
            }
        }
        // Só uma pessoa atende por este número: o contato novo é dela.
        if (! $conversa->exists && ! $conversa->responsavelId && ! $conversa->clienteId) {
            $equipe = self::equipeDo($c->numeroId)->limit(2)->pluck('id');
            if ($equipe->count() === 1) {
                $conversa->responsavelId = $equipe->first();
            }
        }
    }

    /** Sem responsável: a primeira a assumir fica. O gestor, e o supervisor na conversa de colega, respondem sem virar responsável. */
    public function assumir(User $u, WhatsAppConversa $conversa): void
    {
        if ($conversa->responsavelId === $u->id || ! $u->atendeClientes() || ($conversa->responsavelId && self::supervisiona($u, $conversa->conexao->numeroId))) {
            return;
        }
        $n = WhatsAppConversa::query()->whereKey($conversa->id)->whereNull('responsavelId')->update(['responsavelId' => $u->id, 'atualizadoEm' => now()->format('Y-m-d H:i:s.v')]);
        $conversa->refresh();
        if (! $n && $conversa->responsavelId !== $u->id) {
            throw new ErroNegocio(explode(' ', (string) $conversa->responsavel?->name)[0].' já está atendendo esta conversa.');
        }
    }

    /** Só quem supervisiona o número, e só para quem atende por ele. A carteira não muda: é a conversa que troca de mãos. */
    public function passar(User $u, WhatsAppConversa $conversa, string $para): void
    {
        $numeroId = $conversa->conexao->numeroId;
        if (! self::supervisiona($u, $numeroId)) {
            throw new ErroNegocio('Só a supervisão do número passa a conversa para outra pessoa.');
        }
        if (! self::equipeDo($numeroId)->whereKey($para)->exists()) {
            throw new ErroNegocio('Escolha alguém que atende por este número.');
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
