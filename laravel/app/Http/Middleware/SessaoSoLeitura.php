<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Session\SessionManager;
use Symfony\Component\HttpFoundation\Response;

/**
 * Sessão só para ler, nos sinais que o navegador manda sozinho (histórico da cliente, presença da equipe). Eles precisam
 * saber quem está logado, mas não podem gravar a sessão: sem trava de sessão, o sinal que termina por último regrava a
 * sessão antiga por cima da ação que a pessoa acabou de fazer (some, por exemplo, a mensagem de "Dados atualizados.").
 * Usar no lugar de StartSession (tirado da rota com withoutMiddleware).
 */
class SessaoSoLeitura
{
    public function __construct(private SessionManager $sessoes) {}

    public function handle(Request $request, Closure $next): Response
    {
        $sessao = $this->sessoes->driver();
        $sessao->setId((string) $request->cookies->get($sessao->getName()));
        $sessao->setRequestOnHandler($request);
        $sessao->start();
        $request->setLaravelSession($sessao);

        return $next($request);
    }
}
