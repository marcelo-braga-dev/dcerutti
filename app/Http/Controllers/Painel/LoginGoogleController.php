<?php

namespace App\Http\Controllers\Painel;

use App\Enums\Papel;
use App\Http\Controllers\Controller;
use App\Models\Account;
use App\Services\Config;
use App\Services\LoginGoogle;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Configurações → Login com Google (só o gestor). A chave secreta entra por aqui, mas nunca volta para a tela. */
class LoginGoogleController extends Controller
{
    public function __construct(private Config $config, private LoginGoogle $google) {}

    public function show(): Response
    {
        $cfg = $this->config->get('loginGoogle');
        $segredo = $this->google->segredo();
        $ligadas = fn (bool $equipe) => Account::query()->where('providerId', LoginGoogle::PROVEDOR)
            ->whereHas('user', fn (Builder $q) => $q->where('papel', $equipe ? '<>' : '=', Papel::Cliente))->count();

        return Inertia::render('Painel/Configuracoes/LoginGoogle', [
            'cfg' => ['ligado' => $cfg['ligado'], 'clientId' => $cfg['clientId'], 'cadastro' => $cfg['cadastro'], 'equipe' => $cfg['equipe']],
            'segredoFinal' => $segredo === '' ? null : '••••'.substr($segredo, -4),
            'segredoIlegivel' => $segredo === '' && $cfg['segredo'] !== '',
            'pronto' => $this->google->configurado(),
            'retorno' => LoginGoogle::enderecoDeRetorno(),
            'origem' => LoginGoogle::site(),
            'contas' => ['clientes' => $ligadas(false), 'equipe' => $ligadas(true)],
        ]);
    }

    public function salvar(Request $request): RedirectResponse
    {
        $d = $request->validate([
            'ligado' => ['required', 'boolean'], 'cadastro' => ['required', 'boolean'], 'equipe' => ['required', 'boolean'],
            'clientId' => ['nullable', 'string', 'max:200', 'regex:/^[\w-]+\.apps\.googleusercontent\.com$/'],
            'segredo' => ['nullable', 'string', 'min:10', 'max:200', 'regex:/^\S+$/'],
        ], [
            'clientId.*' => 'O ID do cliente termina com .apps.googleusercontent.com. Copie inteiro do Google.',
            'segredo.*' => 'Confira a chave secreta: copie inteira do Google, sem espaços.',
        ]);
        $clientId = (string) ($d['clientId'] ?? '');
        $novo = (string) ($d['segredo'] ?? '');
        $mesmoId = $clientId === $this->google->clientId();
        // A chave pertence a um ID: trocar (ou apagar) o ID descarta a chave antiga.
        $segredo = match (true) {
            $clientId === '' => '',
            $novo !== '' => Crypt::encryptString($novo),
            $mesmoId && $this->google->segredo() !== '' => $this->config->get('loginGoogle.segredo'),
            default => '',
        };
        if ($clientId === '' && $novo !== '') {
            throw ValidationException::withMessages(['clientId' => 'Informe também o ID do cliente desta chave.']);
        }
        if ($clientId !== '' && $segredo === '') {
            throw ValidationException::withMessages(['segredo' => 'Informe a chave secreta deste ID do cliente.']);
        }
        if ($d['ligado'] && $clientId === '') {
            throw ValidationException::withMessages(['ligado' => 'Para ligar, informe antes o ID do cliente e a chave secreta.']);
        }
        $this->config->salvar(['loginGoogle' => [
            'ligado' => $request->boolean('ligado'), 'clientId' => $clientId, 'segredo' => $segredo, 'cadastro' => $request->boolean('cadastro'), 'equipe' => $request->boolean('equipe'),
        ]]);

        return back()->with('sucesso', $request->boolean('ligado') ? 'Login com Google salvo e ligado.' : 'Configuração salva. O login com Google está desligado.');
    }

    /** "Testar credenciais": usa o que está salvo. */
    public function testar(): JsonResponse
    {
        return response()->json($this->google->configurado() ? $this->google->testar() : ['ok' => false, 'mensagem' => 'Salve antes o ID do cliente e a chave secreta.']);
    }
}
