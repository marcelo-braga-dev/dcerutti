<?php

namespace App\Queries;

use App\Exceptions\ErroNegocio;
use App\Models\Cliente;
use App\Models\Pedido;
use App\Models\User;
use App\Models\Venda;
use App\Models\WhatsAppConexao;
use App\Models\WhatsAppConversa;
use App\Models\WhatsAppMensagem;
use App\Services\Config;
use App\Services\WhatsApp\Conversas;
use App\Services\WhatsApp\FotosContato;
use App\Services\WhatsApp\Midias;
use App\Services\WhatsApp\Protecao;
use App\Support\Telefone;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

/** O que a tela de conversas mostra (docs/33): a lista, a conversa aberta e a ficha ao lado. */
class ConversasWhatsApp
{
    /** Por status, nos botões do alto da lista. */
    public const FILTROS = ['todas', 'esperando', 'atendendo', 'resolvida'];

    /** De quem: todas, sem responsável, as da própria pessoa ou as de quem não é cliente. */
    public const QUEM = ['todas', 'novas', 'minhas', 'fora'];

    /** A lista cresce de 80 em 80. */
    private const LISTA = 80;

    private const LISTA_MAXIMA = 800;

    private const PAGINA = 50;

    public function __construct(private Conversas $conversas, private Protecao $protecao, private Config $config) {}

    /** @return array{filtro: string, quem: string, q: string, c: ?int, n: ?int, ate: int} */
    public static function filtros(Request $r): array
    {
        $um = fn (string $campo, array $opcoes) => in_array($r->query($campo), $opcoes, true) ? $r->query($campo) : 'todas';

        return ['filtro' => $um('filtro', self::FILTROS), 'quem' => $um('quem', self::QUEM), 'ate' => min(self::LISTA_MAXIMA, max(self::LISTA, (int) $r->query('ate'))), 'q' => trim(mb_substr((string) $r->query('q'), 0, 60)), 'c' => (int) $r->query('c') ?: null, 'n' => (int) $r->query('n') ?: null];
    }

    /** Muda quando qualquer conversa que a pessoa vê muda, os números dela ou a conexão de um deles. */
    public function versao(User $u): string
    {
        $v = Conversas::escopo($u)->toBase()->selectRaw('count(*) as n, max(atualizadoEm) as m')->first();
        $numeros = Conversas::numerosDe($u)->sortKeys();

        return substr(sha1("{$v->n}|{$v->m}|{$numeros->toJson()}|".WhatsAppConexao::query()->whereIn('numeroId', $numeros->keys())->orderBy('id')->get(['id', 'situacao', 'modo', 'restritoAte', 'conectadaEm'])->toJson()), 0, 16);
    }

    /**
     * Sempre as conversas de um número só: o da conversa aberta, o escolhido, o principal da pessoa ou o primeiro dela.
     *
     * @param  array{filtro: string, quem: string, q: string, c: ?int, n: ?int, ate: int}  $f
     * @return array<string, mixed>
     */
    public function tela(User $u, array $f): array
    {
        $aberta = $f['c'] ? Conversas::escopo($u)->with(['cliente', 'responsavel:id,name', 'conexao.numero'])->find($f['c']) : null;
        if ($aberta?->ultimaMensagemEm) {
            FotosContato::pedir($aberta);
        }
        $numeros = Conversas::numerosDe($u);
        $conexoes = WhatsAppConexao::query()->whereNotNull('conectadaEm')->whereIn('numeroId', $numeros->keys())->with('numero:id,apelido,cor,telefone,padrao')->get()->sortBy(fn ($c) => [$c->numero->padrao ? 0 : 1, mb_strtolower($c->numero->apelido)])->values();
        $atual = $conexoes->firstWhere('id', $aberta?->conexaoId) ?? $conexoes->firstWhere('numeroId', $f['n']) ?? $conexoes->firstWhere('numeroId', $u->numeroPrincipalId) ?? $conexoes->first();
        $doNumero = fn () => Conversas::escopo($u)->where('conexaoId', $atual->id ?? 0);
        $espera = Conversas::escopo($u)->where('tipoContato', '<>', 'nao_cliente')->whereNotNull('esperandoDesde')->toBase()->groupBy('conexaoId')->selectRaw('conexaoId, count(*) as esperando, sum(responsavelId is null) as novas')->get()->keyBy('conexaoId');
        // Sempre da mensagem mais recente para a mais antiga, como no celular, em qualquer filtro.
        $lista = $this->filtrar($doNumero(), $u, $f)->with(['cliente:id,nome', 'responsavel:id,name', 'conexao.numero:id,apelido'])->orderByDesc('ultimaMensagemEm')->orderByDesc('id')->limit($f['ate'] + 1)->get();
        $porStatus = $this->filtrar($doNumero(), $u, [...$f, 'filtro' => 'todas', 'q' => ''])->toBase()->selectRaw('count(*) as todas, sum(esperandoDesde is not null) as esperando, sum(esperandoDesde is null and resolvidaEm is null) as atendendo, sum(esperandoDesde is null and resolvidaEm is not null) as resolvida')->first();

        return [
            'numero' => $atual?->numeroId,
            'conversas' => $lista->take($f['ate'])->map(fn (WhatsAppConversa $c) => self::linha($c))->values()->all(),
            'temMais' => $lista->count() > $f['ate'] && $f['ate'] < self::LISTA_MAXIMA,
            'pessoas' => $atual ? $this->semConversa($u, $f['q'], $doNumero()) : [],
            'contagens' => [...array_map(intval(...), (array) $porStatus), 'novas' => (int) ($espera[$atual?->id]->novas ?? 0)],
            'aberta' => $aberta ? $this->aberta($u, $aberta, $numeros[$aberta->conexao->numeroId]) : null,
            'conexoes' => $conexoes->map(fn ($c) => [
                'numeroId' => $c->numeroId, 'apelido' => $c->numero->apelido, 'cor' => $c->numero->cor, 'telefone' => Telefone::formatar($c->numero->telefone), 'supervisor' => $numeros[$c->numeroId], 'esperando' => (int) ($espera[$c->id]->esperando ?? 0),
                'situacao' => $c->situacao, 'modo' => $c->modo, 'restritoAte' => $c->restritoAte?->isFuture() ? $c->restritoAte->toIso8601String() : null,
            ])->all(),
        ];
    }

    /** A busca também acha clientes que ainda não conversaram por este número. @return list<array{nome: string, telefone: string}> */
    private function semConversa(User $u, string $q, Builder $conversas): array
    {
        if (mb_strlen($q) < 2) {
            return [];
        }
        $digitos = Telefone::digitos($q);

        return Cliente::query()->whereNotNull('telefone')->where('telefone', '<>', '')->when(! $u->ehGestor(), fn ($c) => $c->where('vendedorId', $u->id))
            ->where(fn ($w) => $w->where('nome', 'like', '%'.addcslashes($q, '%_\\').'%')->when(strlen($digitos) >= 4, fn ($x) => $x->orWhereRaw("regexp_replace(telefone, '[^0-9]', '') like ?", ["%{$digitos}%"])))
            ->whereNotIn('id', $conversas->whereNotNull('clienteId')->whereNotNull('ultimaMensagemEm')->select('clienteId'))
            ->orderBy('nome')->limit(8)->get(['nome', 'telefone'])->map(fn ($c) => ['nome' => $c->nome, 'telefone' => $c->telefone])->all();
    }

    /** @param array{filtro: string, quem: string, q: string, c: ?int, n: ?int, ate: int} $f */
    private function filtrar(Builder $q, User $u, array $f): Builder
    {
        // Começada por um botão e ainda sem mensagem: só aparece aberta.
        $q->whereNotNull('ultimaMensagemEm');
        match ($f['filtro']) {
            'esperando' => $q->whereNotNull('esperandoDesde'),
            'atendendo' => $q->whereNull('esperandoDesde')->whereNull('resolvidaEm'),
            'resolvida' => $q->whereNull('esperandoDesde')->whereNotNull('resolvidaEm'),
            default => null,
        };
        match ($f['quem']) {
            'novas' => $q->whereNull('responsavelId'),
            'minhas' => $q->where('responsavelId', $u->id),
            default => null,
        };
        $q->where('tipoContato', $f['quem'] === 'fora' ? '=' : '<>', 'nao_cliente');
        if ($f['q'] !== '') {
            $termo = '%'.addcslashes($f['q'], '%_\\').'%';
            $digitos = Telefone::digitos($f['q']);
            $q->where(fn ($w) => $w->where('nome', 'like', $termo)->orWhereHas('cliente', fn ($c) => $c->where('nome', 'like', $termo))
                ->when(strlen($digitos) >= 4, fn ($x) => $x->orWhere('telefone', 'like', "%{$digitos}%")));
        }

        return $q;
    }

    /** @return array<string, mixed> */
    public static function linha(WhatsAppConversa $c): array
    {
        return [
            'id' => $c->id, 'foto' => $c->foto ? "/painel/conversas/{$c->id}/foto?v=".substr(sha1($c->foto), 0, 10) : null, 'nome' => $c->cliente?->nome ?? $c->nome ?? self::telefone($c->telefone) ?? 'Contato sem nome', 'telefone' => self::telefone($c->telefone), 'clienteId' => $c->clienteId,
            'responsavel' => $c->responsavel ? ['id' => $c->responsavel->id, 'nome' => $c->responsavel->name] : null, 'resumo' => $c->resumo, 'resumoNosso' => $c->resumoNosso, 'naoLidas' => $c->naoLidas,
            'status' => $c->status(), 'esperandoDesde' => $c->esperandoDesde?->toIso8601String(), 'ultimaEm' => $c->ultimaMensagemEm?->toIso8601String(), 'numero' => $c->conexao->numero->apelido, 'tipoContato' => $c->tipoContato,
        ];
    }

    private static function telefone(?string $t): ?string
    {
        return $t === null || str_starts_with($t, '+') ? $t : Telefone::formatar($t);
    }

    /** @return array<string, mixed> */
    private function aberta(User $u, WhatsAppConversa $c, bool $supervisor): array
    {
        return [
            ...self::linha($c), ...$this->mensagens($c), 'naoEnvia' => $this->motivoDeNaoEnviar($c), 'telefoneLink' => $c->telefone ? ltrim($c->telefone, '+') : null,
            'atendimento' => $this->config->get('atendimento.ligado') && ($a = $this->conversas->atendimentoAberto($c)) && ($u->ehGestor() || $a->responsavelId === $u->id) ? ['id' => $a->id, 'codigo' => $a->codigo] : null,
            'ficha' => $this->ficha($u, $c),
            // Para quem dá para passar a conversa; null = quem vê não supervisiona o número.
            'equipe' => $supervisor ? Conversas::equipeDo($c->conexao->numeroId)->orderBy('name')->get(['id', 'name'])->map(fn ($x) => ['id' => $x->id, 'nome' => $x->name])->all() : null,
        ];
    }

    public function motivoDeNaoEnviar(WhatsAppConversa $c): ?string
    {
        try {
            $this->protecao->conferir($c);
        } catch (ErroNegocio $e) {
            return $e->getMessage();
        }

        return null;
    }

    /** Só para quem cuida da cliente: a conversa passada para outra pessoa não abre a carteira. @return ?array<string, mixed> */
    private function ficha(User $u, WhatsAppConversa $c): ?array
    {
        $f = $c->cliente;
        if (! $f || (! $u->ehGestor() && $f->vendedorId !== $u->id)) {
            return null;
        }

        return [
            'id' => $f->id, 'nome' => $f->nome, 'cidade' => $f->cidade, 'preferencias' => $f->preferencias, 'totalComprado' => (float) Venda::query()->where('clienteId', $f->id)->sum('valor'),
            'pedidos' => Pedido::query()->where('clienteId', $f->id)->orderByDesc('criadoEm')->limit(4)->get(['id', 'codigo', 'tipo', 'status', 'total'])
                ->map(fn ($p) => ['id' => $p->id, 'codigo' => $p->codigo, 'tipo' => $p->tipo->value, 'status' => $p->status->value, 'total' => (float) $p->total])->all(),
        ];
    }

    /** As últimas, ou as anteriores a uma mensagem. @return array{mensagens: list<array<string, mixed>>, temAntigas: bool} */
    public function mensagens(WhatsAppConversa $c, ?int $antes = null): array
    {
        $corte = $antes ? $c->mensagens()->find($antes) : null;
        /** @var Collection<int, WhatsAppMensagem> $lista */
        $lista = $c->mensagens()->with(['autor:id,name', 'midia'])
            ->when($corte, fn ($q) => $q->where(fn ($w) => $w->where('horarioEm', '<', $corte->horarioEm)->orWhere(fn ($x) => $x->where('horarioEm', $corte->horarioEm)->where('id', '<', $corte->id))))
            ->orderByDesc('horarioEm')->orderByDesc('id')->limit(self::PAGINA + 1)->get();

        return ['mensagens' => $lista->take(self::PAGINA)->reverse()->values()->map(fn ($m) => self::mensagem($m))->all(), 'temAntigas' => $lista->count() > self::PAGINA];
    }

    /** @return array<string, mixed> */
    public static function mensagem(WhatsAppMensagem $m): array
    {
        $a = $m->midia;

        return [
            'id' => $m->id, 'direcao' => $m->direcao, 'tipo' => $m->tipo, 'texto' => $m->texto, 'situacao' => $m->situacao, 'motivoFalha' => $m->motivoFalha, 'autor' => $m->autor?->name, 'horarioEm' => $m->horarioEm->toIso8601String(),
            'responde' => $m->respondeTexto, 'externoId' => $m->externoId, 'reacoes' => array_values($m->reacoes ?? []), 'editada' => (bool) $m->editadaEm, 'apagada' => (bool) $m->apagadaEm, 'repetivel' => (bool) $m->chave, 'automatica' => $m->automatica,
            'midia' => $a ? ['url' => $a->situacao === 'pronta' ? "/painel/conversas/arquivos/{$a->id}" : null, 'situacao' => $a->situacao, 'nome' => $a->nome, 'naTela' => Midias::abreNaTela($a->tipoReal), 'tamanho' => $a->tamanho, 'segundos' => $a->segundos, 'ondas' => $a->ondas] : null,
        ];
    }
}
