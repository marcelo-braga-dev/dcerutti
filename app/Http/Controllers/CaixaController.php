<?php

namespace App\Http\Controllers;

use App\Exceptions\ErroCaixa;
use App\Exceptions\ErroNegocio;
use App\Models\User;
use App\Queries\Caixa as ConsultasCaixa;
use App\Services\Caixa;
use App\Services\Config;
use App\Services\TurnoCaixa;
use App\Support\AutorizacaoDesconto;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\RateLimiter;
use Inertia\Inertia;
use Inertia\Response;

/** Caixa da loja física (D-23 e docs/32): tela própria, sem o menu do painel, com o turno (abertura, movimentos e fechamento). */
class CaixaController extends Controller
{
    private const LINHAS = [
        'linhas' => ['required', 'array', 'min:1', 'max:40'], 'linhas.*.varianteId' => ['required', 'integer', 'min:1'],
        'linhas.*.quantidade' => ['required', 'integer', 'min:1', 'max:20'], 'linhas.*.precoCombinado' => ['nullable', 'numeric', 'min:0'],
        'descontoGeral' => ['nullable', 'array'], 'descontoGeral.tipo' => ['required_with:descontoGeral', 'in:percentual,valor'], 'descontoGeral.valor' => ['required_with:descontoGeral', 'numeric', 'min:0', 'max:100000'],
    ];

    public function index(Request $request, ConsultasCaixa $consultas, Config $config, TurnoCaixa $turnos): Response
    {
        /** @var User $u */
        $u = $request->user();
        $gestor = $u->ehGestor();
        $turno = $turnos->atual();

        return Inertia::render('Caixa/Index', [
            'produtos' => $consultas->produtos(),
            'vendedores' => $gestor ? User::query()->atendem()->where('ativo', true)->orderBy('name')->get(['id', 'name']) : null,
            // Quem pode autorizar desconto acima do limite (docs/32): gestores e gerentes.
            'gestores' => $u->podeAutorizarDesconto() ? [] : User::query()->whereIn('papel', User::AUTORIZAM_DESCONTO)->where('ativo', true)->orderBy('name')->get(['id', 'name']),
            'limiteDesconto' => (float) $config->get('caixa.descontoMaxVendedor'),
            'parcelasMax' => (int) $config->get('caixa.parcelasMax'),
            'cupons' => (bool) $config->get('cupons.ligados') && ($u->podeGerirCupons() || $config->get('cupons.vendedorAplica')),
            'pix' => ['chave' => (string) $config->get('caixa.chavePix'), 'cidade' => (string) $config->get('caixa.cidadePix')],
            'resumo' => $consultas->resumo($u),
            'turno' => $turno ? $turnos->resumo($turno, $gestor) : null,
            'fundoSugerido' => $turno ? null : $turnos->fundoSugerido(),
        ]);
    }

    public function abrirTurno(Request $request, TurnoCaixa $turnos): JsonResponse
    {
        $v = validator($request->all(), ['fundo' => ['required', 'numeric', 'min:0', 'max:100000'], 'observacao' => ['nullable', 'string', 'max:300']], ['fundo.*' => 'Informe o fundo de troco.']);
        if ($v->fails()) {
            return response()->json(['ok' => false, 'erro' => $v->errors()->first()]);
        }

        return $this->negocio(fn () => ['turno' => $turnos->resumo($turnos->abrir($request->user(), (float) $request->input('fundo'), $request->input('observacao')), $request->user()->ehGestor())]);
    }

    public function movimentar(Request $request, TurnoCaixa $turnos): JsonResponse
    {
        $v = validator($request->all(), ['tipo' => ['required', 'in:sangria,suprimento'], 'valor' => ['required', 'numeric', 'gt:0', 'max:100000'], 'motivo' => ['required', 'string', 'max:'.TurnoCaixa::MOTIVO_MAX]],
            ['valor.*' => 'Informe um valor maior que zero.', 'motivo.required' => 'Diga o motivo.']);
        if ($v->fails()) {
            return response()->json(['ok' => false, 'erro' => $v->errors()->first()]);
        }

        return $this->negocio(function () use ($request, $turnos) {
            $turnos->movimentar($request->user(), $request->input('tipo'), (float) $request->input('valor'), (string) $request->input('motivo'));

            return ['turno' => $turnos->resumo($turnos->atual(), $request->user()->ehGestor())];
        });
    }

    public function fecharTurno(Request $request, TurnoCaixa $turnos): JsonResponse
    {
        $v = validator($request->all(), ['contado' => ['required', 'numeric', 'min:0', 'max:1000000'], 'observacao' => ['nullable', 'string', 'max:200']], ['contado.*' => 'Informe quanto dinheiro há na gaveta.']);
        if ($v->fails()) {
            return response()->json(['ok' => false, 'erro' => $v->errors()->first()]);
        }

        return $this->negocio(fn () => ['turno' => $turnos->fechar($request->user(), (float) $request->input('contado'), $request->input('observacao'))]);
    }

    /**
     * Autorização do gestor ou do gerente para desconto acima do limite (docs/32): confere a senha de quem autoriza e devolve um token de uso
     * único, só para quem pediu e até o desconto pedido. Cinco tentativas a cada 5 minutos por pessoa.
     */
    public function autorizar(Request $request): JsonResponse
    {
        /** @var User $u */
        $u = $request->user();
        $v = validator($request->all(), ['gestorId' => ['required', 'string', 'max:40'], 'senha' => ['required', 'string', 'max:200'], 'desconto' => ['required', 'numeric', 'min:0', 'max:1']]);
        if ($v->fails()) {
            return response()->json(['ok' => false, 'erro' => 'Escolha quem autoriza e digite a senha.']);
        }
        $chave = 'caixa-autorizacao:'.$u->id;
        if (RateLimiter::tooManyAttempts($chave, 5)) {
            return response()->json(['ok' => false, 'erro' => 'Muitas tentativas. Espere '.ceil(RateLimiter::availableIn($chave) / 60).' min e tente de novo.']);
        }
        $gestor = User::query()->whereKey($request->input('gestorId'))->whereIn('papel', User::AUTORIZAM_DESCONTO)->where('ativo', true)->first();
        if (! $gestor || ! Auth::getProvider()->validateCredentials($gestor, ['password' => (string) $request->input('senha')])) {
            RateLimiter::hit($chave, 300);

            return response()->json(['ok' => false, 'erro' => 'Senha não confere.']);
        }
        RateLimiter::clear($chave);

        return response()->json(['ok' => true, 'token' => AutorizacaoDesconto::emitir($gestor->id, $u->id, (float) $request->input('desconto')), 'gestor' => $gestor->name, 'minutos' => AutorizacaoDesconto::MINUTOS]);
    }

    public function cliente(Request $request, ConsultasCaixa $consultas, string $id): JsonResponse
    {
        $r = $consultas->cliente($request->user(), $id);

        return $r ? response()->json($r) : response()->json(['erro' => 'Cliente não encontrada.'], 404);
    }

    /** @param callable(): array<string, mixed> $acao */
    private function negocio(callable $acao): JsonResponse
    {
        try {
            return response()->json(['ok' => true, ...$acao()]);
        } catch (ErroNegocio $e) {
            return response()->json(['ok' => false, 'erro' => $e->getMessage()]);
        }
    }

    public function vendas(Request $request, ConsultasCaixa $consultas): Response
    {
        return Inertia::render('Caixa/Vendas', ['r' => $consultas->vendasDoDia($request->user(), $request->query('dia'))]);
    }

    public function buscarClientes(Request $request, Caixa $caixa): JsonResponse
    {
        return response()->json($caixa->buscarClientes($request->user(), (string) $request->query('q', '')));
    }

    public function cadastrarCliente(Request $request, Caixa $caixa): JsonResponse
    {
        try {
            return response()->json(['ok' => true, ...$caixa->cadastrarCliente($request->user(), (string) $request->input('nome'), (string) $request->input('telefone'), $request->input('cpf'), $request->input('vendedorId'))]);
        } catch (ErroNegocio $e) {
            return response()->json(['ok' => false, 'erro' => $e->getMessage()]);
        }
    }

    public function previaCupom(Request $request, Caixa $caixa): JsonResponse
    {
        $v = validator($request->all(), [...self::LINHAS, 'codigo' => ['required', 'string', 'max:30'], 'clienteId' => ['nullable', 'string', 'max:40']]);
        if ($v->fails()) {
            return response()->json(['ok' => false, 'erro' => 'A venda está vazia.']);
        }
        $d = $v->validated();
        try {
            return response()->json(['ok' => true, ...$caixa->previaCupom($request->user(), $d['codigo'], $d['clienteId'] ?? null, self::linhas($d), self::geral($d))]);
        } catch (ErroNegocio $e) {
            return response()->json(['ok' => false, 'erro' => $e->getMessage()]);
        }
    }

    /**
     * Registra a venda do balcão (confirmada, com os pagamentos). Com `chave` (docs/32), repetir a mesma cobrança — rede
     * que caiu, clique duplo — devolve a mesma venda em vez de gravar outra.
     */
    public function registrar(Request $request, Caixa $caixa): JsonResponse
    {
        $chave = (string) $request->input('chave', '');
        if ($chave === '' || ! preg_match('/^[A-Za-z0-9-]{16,64}$/', $chave)) {
            return $this->registrarAgora($request, $caixa);
        }
        $memoria = 'caixa:venda:'.$request->user()->id.':'.$chave;

        return Cache::lock($memoria.':trava', 60)->block(30, function () use ($memoria, $request, $caixa) {
            if ($ja = Cache::get($memoria)) {
                return response()->json([...$ja, 'repetida' => true]);
            }
            $resposta = $this->registrarAgora($request, $caixa);
            if ($resposta->getData(true)['ok'] ?? false) {
                Cache::put($memoria, $resposta->getData(true), now()->addDay());
            }

            return $resposta;
        });
    }

    private function registrarAgora(Request $request, Caixa $caixa): JsonResponse
    {
        $v = validator($request->all(), [
            ...self::LINHAS, 'clienteId' => ['nullable', 'string', 'max:40'], 'cupom' => ['nullable', 'string', 'max:30'], 'vendedorId' => ['nullable', 'string', 'max:40'], 'autorizacao' => ['nullable', 'string', 'max:2000'],
            'observacao' => ['nullable', 'string', 'max:200'], 'pagamentos' => ['required', 'array', 'min:1', 'max:4'],
            'pagamentos.*.forma' => ['required', 'in:pix,debito,credito,dinheiro'], 'pagamentos.*.valor' => ['required', 'numeric', 'gt:0', 'max:1000000'],
            'pagamentos.*.parcelas' => ['nullable', 'integer', 'min:1', 'max:24'], 'pagamentos.*.recebido' => ['nullable', 'numeric', 'min:0', 'max:1000000'],
        ], ['linhas.required' => 'A venda está vazia.', 'linhas.min' => 'A venda está vazia.', 'pagamentos.required' => 'Informe como a cliente pagou.', 'pagamentos.min' => 'Informe como a cliente pagou.']);
        if ($v->fails()) {
            return response()->json(['ok' => false, 'erro' => $v->errors()->first()]);
        }
        $d = $v->validated();
        try {
            return response()->json($caixa->registrarVenda($request->user(), [
                ...$d, 'linhas' => self::linhas($d), 'descontoGeral' => self::geral($d),
                'pagamentos' => array_map(fn ($p) => ['forma' => $p['forma'], 'valor' => (float) $p['valor'], 'parcelas' => isset($p['parcelas']) ? (int) $p['parcelas'] : null, 'recebido' => isset($p['recebido']) ? (float) $p['recebido'] : null], $d['pagamentos']),
            ]));
        } catch (ErroCaixa $e) {
            return response()->json(['ok' => false, 'erro' => $e->getMessage(), 'total' => $e->total]);
        } catch (ErroNegocio $e) {
            return response()->json(['ok' => false, 'erro' => $e->getMessage()]);
        }
    }

    /** @param array<string, mixed> $d @return list<array{varianteId: int, quantidade: int, precoCombinado: ?float}> */
    private static function linhas(array $d): array
    {
        return array_map(fn ($l) => ['varianteId' => (int) $l['varianteId'], 'quantidade' => (int) $l['quantidade'], 'precoCombinado' => isset($l['precoCombinado']) ? (float) $l['precoCombinado'] : null], $d['linhas']);
    }

    /** @param array<string, mixed> $d @return ?array{tipo: string, valor: float} */
    private static function geral(array $d): ?array
    {
        return ! empty($d['descontoGeral']) ? ['tipo' => $d['descontoGeral']['tipo'], 'valor' => (float) $d['descontoGeral']['valor']] : null;
    }
}
