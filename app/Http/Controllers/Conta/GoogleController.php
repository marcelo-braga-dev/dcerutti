<?php

namespace App\Http\Controllers\Conta;

use App\Exceptions\ErroNegocio;
use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Models\User;
use App\Services\Contas;
use App\Services\LoginGoogle;
use App\Support\Url;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/** Entrar com o Google: ida, volta e desligar (regras em App\Services\LoginGoogle). */
class GoogleController extends Controller
{
    public function __construct(private LoginGoogle $google, private Contas $contas) {}

    public function ir(Request $request): RedirectResponse
    {
        if (! $this->google->ligado()) {
            return redirect('/entrar')->with('erro', 'A entrada pelo Google está desligada. Use e-mail e senha.');
        }
        // O Google volta sempre para o endereço de APP_URL: quem está em outro (www) perderia a sessão no caminho.
        if ($request->getHost() !== parse_url(LoginGoogle::site(), PHP_URL_HOST)) {
            return redirect()->away(LoginGoogle::site().$request->getRequestUri());
        }

        return redirect()->away($this->google->iniciar($request));
    }

    public function retorno(Request $request): RedirectResponse
    {
        $ida = $this->google->retomar($request);
        $volta = Url::caminhoInterno($ida['volta'] ?? null);
        $entrar = $this->com('/entrar', ['volta' => $volta]);
        if (! $this->google->ligado()) {
            return redirect($entrar)->with('erro', 'A entrada pelo Google está desligada. Use e-mail e senha.');
        }
        try {
            $identidade = $this->google->identidade($request, $ida);
        } catch (ErroNegocio $e) {
            return redirect($entrar)->with('erro', $e->getMessage());
        }
        $ligada = $this->google->dono($identidade['sub']);
        $u = $ligada ?? User::query()->where('email', $identidade['email'])->first();
        if ($u && ! $u->ativo) {
            return redirect($entrar)->with('erro', 'Esta conta foi desativada. Fale com a loja.');
        }
        if ($u && ! $this->google->aceita($u)) {
            return redirect($entrar)->with('erro', 'A equipe entra com e-mail e senha.');
        }
        if ($ligada) {
            Auth::login($ligada, true);
            $request->session()->regenerate();
            $this->contas->registrarEntrada($ligada, $request->userAgent());

            return redirect($volta ?? ($ligada->ehEquipe() ? '/painel' : '/'));
        }
        if (! $u && ! $this->google->aceitaCadastro()) {
            return redirect($entrar)->with('erro', 'Não há conta com este e-mail. Crie a sua conta ou entre com outro e-mail.');
        }
        $this->google->guardarPendente($request, $identidade);

        return redirect($u ? $entrar : $this->com('/cadastro', ['google' => 1, 'v' => $ida['convite'] ?? null, 'volta' => $volta]));
    }

    /** A própria pessoa desliga o Google. Sem senha, ela ficaria sem como entrar. */
    public function desligar(Request $request): RedirectResponse
    {
        $u = $request->user();
        if (! $this->google->situacao($u)['temSenha']) {
            return back()->withErrors(['google' => 'Crie uma senha antes, em "Esqueci a senha"; sem ela você ficaria sem acesso.']);
        }
        Account::query()->where('userId', $u->id)->where('providerId', LoginGoogle::PROVEDOR)->delete();

        return back()->with('sucesso', 'Google desligado. Entre com e-mail e senha.');
    }

    /** @param array<string, mixed> $parametros */
    private function com(string $caminho, array $parametros): string
    {
        $q = http_build_query(array_filter($parametros));

        return $q === '' ? $caminho : "{$caminho}?{$q}";
    }
}
