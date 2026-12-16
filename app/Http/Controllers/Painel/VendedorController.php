<?php

namespace App\Http\Controllers\Painel;

use App\Enums\AcaoEquipe;
use App\Enums\Papel;
use App\Enums\TipoNotificacao;
use App\Exceptions\ErroNegocio;
use App\Http\Controllers\Controller;
use App\Models\Atendimento;
use App\Models\AtividadeEquipe;
use App\Models\Cliente;
use App\Models\Meta;
use App\Models\Pedido;
use App\Models\User;
use App\Queries\Equipe as ConsultasEquipe;
use App\Services\Contas;
use App\Services\Equipe;
use App\Services\Notificacoes;
use App\Services\Numeros;
use App\Services\WhatsApp\Conversas;
use App\Support\Datas;
use App\Support\Dinheiro;
use App\Support\Telefone;
use App\Support\Texto;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Pessoas da equipe para o gestor (src/app/(painel)/painel/vendedores e src/server/acoes/gestao.ts): vendedores,
 * gerentes e gestores. O gestor cadastra, edita, desativa e muda a função de qualquer pessoa da equipe, menos a própria.
 */
class VendedorController extends Controller
{
    public function index(ConsultasEquipe $equipe): Response
    {
        $mes = Datas::mes();
        $lista = User::query()->whereIn('papel', Papel::equipe())->with('numeroPrincipal:id,apelido,telefone,status')->withCount('clientes')->orderByDesc('ativo')->orderBy('name')->get();
        $metas = $equipe->metasDoMes($lista->pluck('id')->all(), $mes);
        $vendido = $equipe->vendidoPorVendedor($mes);

        return Inertia::render('Painel/Vendedores/Index', ['vendedores' => $lista->map(fn (User $v) => [
            'id' => $v->id, 'nome' => $v->name, 'email' => $v->email, 'papel' => $v->papel->value, 'ativo' => $v->ativo, 'clientes' => $v->clientes_count,
            'online' => ConsultasEquipe::online($v->ultimoAcessoEm), 'ultimoAcessoEm' => $v->ultimoAcessoEm?->toIso8601String(), 'ultimoLoginEm' => $v->ultimoLoginEm?->toIso8601String(),
            'numero' => self::numeroAtivo($v),
            'meta' => $metas[$v->id] ?? 0, 'vendido' => $vendido[$v->id]['valor'] ?? 0,
        ])->all()]);
    }

    /** @return array{apelido: string, telefone: string}|null Número da loja que atende os clientes da pessoa. */
    private static function numeroAtivo(User $v): ?array
    {
        $n = $v->numeroPrincipal;

        return $n?->status->value === 'ativo' ? ['apelido' => $n->apelido, 'telefone' => $n->telefone] : null;
    }

    public function create(): Response
    {
        return Inertia::render('Painel/Vendedores/Novo');
    }

    public function show(Request $request, string $id, ConsultasEquipe $equipe): Response
    {
        $v = User::query()->whereIn('papel', Papel::equipe())->withCount(['clientes', 'pedidos as pendentes' => fn ($q) => $q->where('status', 'pendente')])->findOrFail($id);
        $mes = Datas::mes();

        return Inertia::render('Painel/Vendedores/Show', [
            'vendedor' => [
                'id' => $v->id, 'nome' => $v->name, 'email' => $v->email, 'telefone' => $v->telefone, 'papel' => $v->papel->value, 'ativo' => $v->ativo, 'clientes' => $v->clientes_count, 'pendentes' => $v->pendentes,
                'online' => ConsultasEquipe::online($v->ultimoAcessoEm), 'ultimoAcessoEm' => $v->ultimoAcessoEm?->toIso8601String(), 'ultimoLoginEm' => $v->ultimoLoginEm?->toIso8601String(),
                'numero' => self::numeroAtivo($v),
                'metas' => Meta::query()->where('vendedorId', $v->id)->orderByDesc('mes')->limit(12)->get(['id', 'mes', 'valor'])->map(fn ($m) => ['id' => $m->id, 'mes' => $m->mes, 'valor' => (float) $m->valor])->all(),
            ],
            'meta' => $equipe->metasDoMes([$v->id], $mes)[$v->id] ?? null,
            'mes' => $mes,
            'perfil' => $equipe->perfil($v->id, $mes), 'acoes' => $equipe->ultimasAcoes($v->id),
            'outros' => array_values(array_filter(ConsultasEquipe::vendedoresAtivos(), fn ($o) => $o['id'] !== $v->id)),
            'euMesmo' => $v->id === $request->user()->id,
            // Histórico das trocas de função (as mais recentes primeiro), do acompanhamento da equipe.
            'funcoes' => AtividadeEquipe::query()->where('usuarioId', $v->id)->where('tipo', AcaoEquipe::FuncaoAlterada)->latest('criadoEm')->limit(10)->get(['descricao', 'criadoEm'])
                ->map(fn ($a) => ['descricao' => $a->descricao, 'em' => $a->criadoEm->toIso8601String()])->all(),
        ]);
    }

    public function store(Request $request, Contas $contas): RedirectResponse
    {
        $id = $this->salvar($request, null, $contas);

        return redirect("/painel/vendedores/{$id}")->with('sucesso', 'Pessoa cadastrada.');
    }

    public function update(Request $request, string $id, Contas $contas): RedirectResponse
    {
        $pessoa = User::query()->whereIn('papel', Papel::equipe())->findOrFail($id);
        // Trocar e-mail ou senha de outro gestor é tomar a conta dele: pede a senha de quem está fazendo.
        $mudaAcesso = mb_strtolower(trim((string) $request->input('email'))) !== $pessoa->email || (string) $request->input('senha') !== '';
        if ($pessoa->papel === Papel::Gestor && $pessoa->id !== $request->user()->id && $mudaAcesso) {
            $this->confirmarSenha($request);
        }
        $this->salvar($request, $id, $contas);

        return back()->with('sucesso', 'Dados salvos.');
    }

    private function salvar(Request $request, ?string $id, Contas $contas): string
    {
        $d = $request->validate(['nome' => ['required', 'string', 'min:3', 'max:120'], 'email' => ['required', 'email'], 'telefone' => ['nullable', 'string'], 'senha' => ['nullable', 'string'], 'meta' => ['nullable', 'string'],
            'papel' => [$id ? 'prohibited' : 'nullable', Rule::in(array_map(fn (Papel $p) => $p->value, Papel::equipe()))]], [
                'nome.*' => 'Informe o nome.', 'email.*' => 'Informe um e-mail válido.', 'papel.in' => 'Escolha a função.', 'papel.prohibited' => 'Para mudar a função, use “Função na equipe”.',
            ]);
        $papel = Papel::from($d['papel'] ?? Papel::Vendedor->value);
        $erro = fn (string $c, string $m) => throw ValidationException::withMessages([$c => $m]);
        $telefone = trim((string) ($d['telefone'] ?? '')) !== '' ? (Telefone::celularValido($d['telefone']) ? Telefone::formatar($d['telefone']) : $erro('telefone', 'Informe o telefone com DDD e 9 dígitos, ex.: (49) 99998-0637.')) : null;
        $meta = trim((string) ($d['meta'] ?? '')) !== '' ? Dinheiro::lerValor($d['meta']) : 0.0;
        if (! ($meta >= 0)) {
            $erro('meta', 'Informe a meta em reais, ou deixe em branco para sem meta.');
        }
        $senha = (string) ($d['senha'] ?? '');
        if (! $id && strlen($senha) < 8) {
            $erro('senha', 'Defina uma senha com pelo menos 8 caracteres.');
        }
        if ($id && $senha !== '' && strlen($senha) < 8) {
            $erro('senha', 'A nova senha precisa ter pelo menos 8 caracteres.');
        }
        $email = mb_strtolower(trim($d['email']));
        $dono = User::query()->where('email', $email)->value('id');
        if ($dono && $dono !== $id) {
            $erro('email', 'Este e-mail já está em uso.');
        }
        $mes = Datas::mes();

        // Na edição, sem o campo da meta (ela fica na aba Metas do perfil), a meta do mês não muda.
        $gravarMeta = ! $id || array_key_exists('meta', $d);

        return DB::transaction(function () use ($id, $d, $email, $telefone, $senha, $meta, $mes, $contas, $papel, $gravarMeta) {
            if ($id) {
                $contas->antesDeTrocarEmail($id, $email);
                User::query()->whereKey($id)->update(['name' => trim($d['nome']), 'email' => $email, 'telefone' => $telefone]);
                if ($senha !== '') {
                    $contas->trocarSenha($id, $senha);
                }
            } else {
                $id = $contas->criar(trim($d['nome']), $email, $senha, $papel, $telefone)->id;
            }
            // Meta só para quem tem carteira (o gestor não vende, D-14).
            if ($gravarMeta && User::query()->whereKey($id)->atendem()->exists()) {
                Meta::query()->updateOrCreate(['vendedorId' => $id, 'mes' => $mes], ['valor' => number_format($meta, 2, '.', '')]);
            }

            return $id;
        });
    }

    /**
     * Muda a função (vendedor, gerente ou gestor) de alguém da equipe. Ninguém muda a própria, e a loja nunca fica sem
     * gestor ativo. Quem vira gestor deixa a carteira (D-14): clientes, pedidos em aberto e atendimentos vão para quem
     * o gestor escolher, e o número principal é solto. Entre vendedor e gerente a carteira fica com a pessoa.
     */
    public function funcao(Request $request, string $id, Numeros $numeros, Equipe $equipe, Notificacoes $notificacoes): RedirectResponse
    {
        $d = $request->validate(['papel' => ['required', Rule::in(array_map(fn (Papel $p) => $p->value, Papel::equipe()))], 'transferirPara' => ['nullable', 'string', 'max:40']], [
            'papel.*' => 'Escolha a função.',
        ]);
        $u = $request->user();
        $pessoa = User::query()->whereIn('papel', Papel::equipe())->find($id);
        if (! $pessoa) {
            $this->falhar('Pessoa não encontrada.');
        }
        if ($pessoa->id === $u->id) {
            $this->falhar('Você não pode mudar a sua própria função. Peça a outro gestor.');
        }
        $novo = Papel::from($d['papel']);
        if ($pessoa->papel === $novo) {
            $this->falhar("{$pessoa->name} já é {$novo->rotulo()}.");
        }
        if ($novo === Papel::Gestor || $pessoa->papel === Papel::Gestor) {
            $this->confirmarSenha($request);
        }
        $destino = (string) ($d['transferirPara'] ?? '');
        $n = $this->tentar(fn () => DB::transaction(function () use ($pessoa, $novo, $destino, $numeros) {
            User::query()->whereKey($pessoa->id)->lockForUpdate()->first(['id']);
            if ($pessoa->papel === Papel::Gestor && $pessoa->ativo && ! User::query()->where('papel', Papel::Gestor)->where('ativo', true)->whereKeyNot($pessoa->id)->exists()) {
                throw new ErroNegocio('A loja precisa de pelo menos um gestor ativo. Promova outra pessoa a gestor antes.');
            }
            $n = 0;
            if ($novo === Papel::Gestor) {
                $n = Cliente::query()->where('vendedorId', $pessoa->id)->count();
                $pendentes = Pedido::query()->where('vendedorId', $pessoa->id)->where('status', 'pendente')->count();
                if ($n > 0 || $pendentes > 0) {
                    if (! User::query()->whereKey($destino)->atendem()->where('ativo', true)->whereKeyNot($pessoa->id)->exists()) {
                        throw ValidationException::withMessages(['transferirPara' => 'Escolha para quem passar os clientes e os pedidos em aberto: o gestor não fica com carteira.']);
                    }
                    $numeros->transferirCarteira($pessoa->id, $destino);
                }
                Atendimento::query()->where('responsavelId', $pessoa->id)->whereNull('fechadoEm')->update(['responsavelId' => $destino !== '' ? $destino : null]);
            }
            User::query()->whereKey($pessoa->id)->update(['papel' => $novo, ...($novo === Papel::Gestor ? ['numeroPrincipalId' => null] : [])]);
            Conversas::acertarResponsaveis();

            return $n;
        }));
        $extra = $n ? ' '.Texto::plural($n, 'cliente transferido', 'clientes transferidos').'.' : '';
        // Fica no histórico da própria pessoa (perfil e acompanhamento) e ela é avisada.
        $equipe->registrar($pessoa->id, AcaoEquipe::FuncaoAlterada->value, ['descricao' => "{$pessoa->papel->rotulo()} → {$novo->rotulo()} · por {$u->name}"]);
        $notificacoes->notificar([$pessoa->id], TipoNotificacao::FuncaoAlterada, "Sua função agora é {$novo->rotulo()}", "{$novo->oQueFaz()} Alterado por {$u->name}.", '/painel/tutorial', null,
            ['assunto' => "Sua função na loja agora é {$novo->rotulo()}", 'texto' => "Olá, {$pessoa->name}.\n\n{$u->name} mudou a sua função na loja para {$novo->rotulo()}.\n{$novo->oQueFaz()}\n\nO menu do painel já mostra o que mudou. Veja o resumo em Como usar: ".url('/painel/tutorial')]);

        return back()->with('sucesso', "{$pessoa->name} agora é {$novo->rotulo()}.{$extra}");
    }

    /** RN-01: desativar exige transferir os clientes e os pedidos em aberto; as sessões abertas são encerradas. */
    public function desativar(Request $request, string $id, Numeros $numeros): RedirectResponse
    {
        $u = $request->user();
        $pessoa = User::query()->whereKey($id)->whereIn('papel', Papel::equipe())->first(['id', 'papel', 'ativo']);
        if ($id === $u->id || ! $pessoa) {
            $this->falhar('Pessoa não encontrada.');
        }
        if ($pessoa->papel === Papel::Gestor && ! User::query()->where('papel', Papel::Gestor)->where('ativo', true)->whereKeyNot($id)->exists()) {
            $this->falhar('A loja precisa de pelo menos um gestor ativo.');
        }
        if ($pessoa->papel === Papel::Gestor) {
            $this->confirmarSenha($request);
        }
        $destino = (string) $request->input('transferirPara');
        $n = DB::transaction(function () use ($id, $destino, $numeros, $u) {
            $n = Cliente::query()->where('vendedorId', $id)->count();
            $pendentes = Pedido::query()->where('vendedorId', $id)->where('status', 'pendente')->count();
            $temCarteira = $n > 0 || $pendentes > 0;
            if ($temCarteira && ! User::query()->whereKey($destino)->atendem()->where('ativo', true)->where('id', '<>', $id)->exists()) {
                throw ValidationException::withMessages(['transferirPara' => 'Escolha para quem transferir os clientes e os pedidos em aberto.']);
            }
            if ($temCarteira) {
                $numeros->transferirCarteira($id, $destino);
            }
            $numeros->encerrarVinculosDoUsuario($id, $u->id, 'Vendedor desativado');
            Atendimento::query()->where('responsavelId', $id)->whereNull('fechadoEm')->update(['responsavelId' => $temCarteira ? $destino : null]);
            User::query()->whereKey($id)->update(['ativo' => false]);
            Contas::encerrarAcessos($id);

            return $n;
        });

        return back()->with('sucesso', $n ? 'Acesso desativado. '.Texto::plural($n, 'cliente transferido', 'clientes transferidos').'.' : 'Acesso desativado.');
    }

    public function reativar(string $id): RedirectResponse
    {
        if (! User::query()->whereKey($id)->whereIn('papel', Papel::equipe())->update(['ativo' => true])) {
            $this->falhar('Pessoa não encontrada.');
        }

        return back()->with('sucesso', 'Acesso reativado.');
    }

    public function meta(Request $request, string $id): RedirectResponse
    {
        $mes = (string) $request->input('mes');
        $valor = Dinheiro::lerValor((string) $request->input('valor'));
        if (! preg_match('/^\d{4}-\d{2}$/', $mes)) {
            throw ValidationException::withMessages(['mes' => 'Escolha o mês.']);
        }
        if (! ($valor >= 0)) {
            throw ValidationException::withMessages(['valor' => 'Informe a meta em reais.']);
        }
        abort_unless(User::query()->whereKey($id)->atendem()->exists(), 404);
        Meta::query()->updateOrCreate(['vendedorId' => $id, 'mes' => $mes], ['valor' => number_format($valor, 2, '.', '')]);

        return back()->with('sucesso', 'Meta salva.');
    }

    /**
     * Confere a senha de quem está fazendo (campo `senhaAtual`) antes de mexer no acesso de um gestor ou de dar acesso de
     * gestor. Cinco tentativas por minuto por pessoa, para a sessão aberta não virar um jeito de adivinhar a senha.
     */
    private function confirmarSenha(Request $request): void
    {
        $u = $request->user();
        $chave = "confirmar-senha:{$u->id}";
        if (RateLimiter::tooManyAttempts($chave, 5)) {
            throw ValidationException::withMessages(['senhaAtual' => 'Muitas tentativas. Espere um minuto e tente de novo.']);
        }
        $senha = (string) $request->input('senhaAtual');
        if ($senha === '' || ! Auth::getProvider()->validateCredentials($u, ['password' => $senha])) {
            RateLimiter::hit($chave, 60);
            throw ValidationException::withMessages(['senhaAtual' => $senha === '' ? 'Digite a sua senha para confirmar.' : 'Senha incorreta.']);
        }
        RateLimiter::clear($chave);
    }
}
