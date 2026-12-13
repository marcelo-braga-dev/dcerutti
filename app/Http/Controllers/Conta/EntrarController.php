<?php

namespace App\Http\Controllers\Conta;

use App\Http\Controllers\Controller;
use App\Http\Requests\Conta\EntrarRequest;
use App\Services\Config;
use App\Services\Contas;
use App\Services\LoginGoogle;
use App\Support\Url;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class EntrarController extends Controller
{
    public function show(Request $request, Config $config, LoginGoogle $google): Response
    {
        return Inertia::render('Conta/Entrar', [
            'volta' => Url::caminhoInterno($request->query('volta')),
            'redefinida' => $request->boolean('redefinida'),
            // `pendente`: o e-mail do Google já tem conta; entrar com a senha uma vez liga os dois.
            'google' => ['ligado' => $google->ligado(), 'pendente' => $google->pendente($request)['email'] ?? null],
            'whatsappLoja' => $config->get('whatsappLoja'),
        ]);
    }

    public function store(EntrarRequest $request, Contas $contas, LoginGoogle $google): RedirectResponse
    {
        $request->autenticar();
        $request->session()->regenerate();
        $u = $request->user();
        $google->ligarPendente($request, $u);
        $contas->registrarEntrada($u, $request->userAgent());

        return redirect(Url::caminhoInterno($request->input('volta')) ?? ($u->ehEquipe() ? '/painel' : '/'));
    }

    public function destroy(Request $request): RedirectResponse
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/');
    }
}
