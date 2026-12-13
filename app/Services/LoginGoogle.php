<?php

namespace App\Services;

use App\Exceptions\ErroNegocio;
use App\Models\Account;
use App\Models\User;
use App\Support\Url;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

/**
 * Login pelo Google (OpenID Connect, fluxo de código com state, nonce e PKCE). As credenciais ficam na configuração
 * `loginGoogle`, com a chave secreta criptografada (APP_KEY). A ligação fica em `account` (provider "google",
 * accountId = `sub`); nenhum token do Google é guardado.
 *
 * Um e-mail que já tem conta nunca é ligado sozinho: a loja não confirma e-mails no cadastro, então alguém poderia ter
 * criado a conta antes com o e-mail de outra pessoa. A identidade espera na sessão e é ligada quando a pessoa entra com
 * a senha (ligarPendente) ou, se o e-mail é novo, quando conclui o cadastro.
 */
class LoginGoogle
{
    public const PROVEDOR = 'google';

    private const AUTORIZACAO = 'https://accounts.google.com/o/oauth2/v2/auth';

    private const TOKEN = 'https://oauth2.googleapis.com/token';

    private const SESSAO_IDA = 'google.ida';

    private const SESSAO_PENDENTE = 'google.pendente';

    private const VALIDADE_MIN = 15;

    public function __construct(private Config $config, private Arquivos $arquivos) {}

    public function clientId(): string
    {
        return (string) $this->config->get('loginGoogle.clientId');
    }

    /** A chave secreta aberta; vazia se não existe ou se foi gravada com outra APP_KEY. */
    public function segredo(): string
    {
        $cifrado = (string) $this->config->get('loginGoogle.segredo');
        if ($cifrado === '') {
            return '';
        }
        try {
            return Crypt::decryptString($cifrado);
        } catch (DecryptException) {
            return '';
        }
    }

    public function configurado(): bool
    {
        return $this->clientId() !== '' && $this->segredo() !== '';
    }

    public function ligado(): bool
    {
        return (bool) $this->config->get('loginGoogle.ligado') && $this->configurado();
    }

    public function aceitaCadastro(): bool
    {
        return $this->ligado() && (bool) $this->config->get('loginGoogle.cadastro');
    }

    /** A equipe só entra pelo Google se o gestor liberar. */
    public function aceita(User $u): bool
    {
        return $this->ligado() && (! $u->ehEquipe() || (bool) $this->config->get('loginGoogle.equipe'));
    }

    public static function site(): string
    {
        return rtrim((string) config('app.url'), '/');
    }

    public static function enderecoDeRetorno(): string
    {
        return self::site().'/entrar/google/retorno';
    }

    /** Guarda a ida na sessão e devolve o endereço do Google. */
    public function iniciar(Request $request): string
    {
        $ida = [
            'state' => Str::random(40), 'nonce' => Str::random(40), 'verificador' => Str::random(64), 'em' => now()->getTimestamp(),
            'volta' => Url::caminhoInterno((string) $request->query('volta')), 'convite' => Str::limit((string) $request->query('v'), 40, '') ?: null,
        ];
        $request->session()->put(self::SESSAO_IDA, $ida);
        $request->session()->forget(self::SESSAO_PENDENTE);

        return self::AUTORIZACAO.'?'.http_build_query([
            'client_id' => $this->clientId(), 'redirect_uri' => self::enderecoDeRetorno(), 'response_type' => 'code', 'scope' => 'openid email profile',
            'state' => $ida['state'], 'nonce' => $ida['nonce'], 'prompt' => 'select_account',
            'code_challenge' => self::base64Url(hash('sha256', $ida['verificador'], true)), 'code_challenge_method' => 'S256',
        ]);
    }

    /** @return array<string, mixed>|null A ida guardada (uso único). */
    public function retomar(Request $request): ?array
    {
        return $request->session()->pull(self::SESSAO_IDA);
    }

    /**
     * Confere a volta do Google e troca o código pela identidade da pessoa.
     *
     * @param  array<string, mixed>|null  $ida
     * @return array{sub: string, email: string, nome: string, foto: ?string}
     */
    public function identidade(Request $request, ?array $ida): array
    {
        $refazer = 'Não foi possível confirmar a entrada pelo Google. Tente de novo.';
        $state = $request->query('state');
        if (! $ida || ! is_string($state) || ! hash_equals($ida['state'], $state) || self::venceu($ida['em'])) {
            throw new ErroNegocio($refazer);
        }
        if ($request->query('error')) {
            throw new ErroNegocio($request->query('error') === 'access_denied' ? 'A entrada pelo Google foi cancelada.' : $refazer);
        }
        $codigo = $request->query('code');
        if (! is_string($codigo) || $codigo === '') {
            throw new ErroNegocio($refazer);
        }
        try {
            $r = $this->http()->post(self::TOKEN, [
                'grant_type' => 'authorization_code', 'code' => $codigo, 'code_verifier' => $ida['verificador'], 'redirect_uri' => self::enderecoDeRetorno(),
                'client_id' => $this->clientId(), 'client_secret' => $this->segredo(),
            ]);
        } catch (ConnectionException) {
            throw new ErroNegocio('O Google não respondeu. Tente de novo em instantes.');
        }
        if (! $r->successful()) {
            Log::error('Login pelo Google: o Google recusou a troca do código', ['http' => $r->status(), 'erro' => $r->json('error')]);
            throw new ErroNegocio($refazer);
        }
        $dados = $this->conferirToken((string) $r->json('id_token'), $ida['nonce']);
        if (! $dados) {
            Log::warning('Login pelo Google: id_token recusado');
            throw new ErroNegocio($refazer);
        }
        if (! filter_var($dados['email_verified'] ?? false, FILTER_VALIDATE_BOOL) || empty($dados['email'])) {
            throw new ErroNegocio('O e-mail desta conta Google ainda não foi confirmado. Confirme no Google ou entre com e-mail e senha.');
        }

        return ['sub' => (string) $dados['sub'], 'email' => mb_strtolower(trim((string) $dados['email'])), 'nome' => Str::limit(trim((string) ($dados['name'] ?? '')), 120, ''), 'foto' => self::enderecoDaFoto($dados['picture'] ?? null)];
    }

    /** Pessoa já ligada a esta conta Google. */
    public function dono(string $sub): ?User
    {
        return Account::query()->where('providerId', self::PROVEDOR)->where('accountId', $sub)->with('user')->first()?->user;
    }

    /** @param array{sub: string, email: string, nome: string, foto: ?string} $identidade */
    public function guardarPendente(Request $request, array $identidade): void
    {
        $request->session()->put(self::SESSAO_PENDENTE, [...$identidade, 'em' => now()->getTimestamp()]);
    }

    /** @return array{sub: string, email: string, nome: string, foto: ?string, em: int}|null */
    public function pendente(Request $request): ?array
    {
        $p = $request->session()->get(self::SESSAO_PENDENTE);

        return $this->ligado() && is_array($p) && ! self::venceu($p['em']) ? $p : null;
    }

    public function esquecerPendente(Request $request): void
    {
        $request->session()->forget(self::SESSAO_PENDENTE);
    }

    /** Depois de entrar com a senha: liga o Google que esperava, se for do mesmo e-mail. */
    public function ligarPendente(Request $request, User $u): void
    {
        $p = $this->pendente($request);
        $this->esquecerPendente($request);
        if ($p && $p['email'] === mb_strtolower($u->email) && $this->aceita($u) && ! $this->dono($p['sub'])) {
            $this->ligar($u, $p['sub']);
        }
    }

    /** Liga a conta Google de mesmo e-mail (confirmado pelo Google) à pessoa; uma só por pessoa. */
    public function ligar(User $u, string $sub): void
    {
        Account::query()->updateOrCreate(['userId' => $u->id, 'providerId' => self::PROVEDOR], ['accountId' => $sub]);
        $u->forceFill(['emailVerified' => true])->saveQuietly();
    }

    /**
     * Copia a foto do Google para os arquivos da loja (400 × 400), no cadastro. Sem foto, ou se a cópia falhar, a conta
     * segue com a inicial do nome: a foto nunca impede o cadastro.
     */
    public function copiarFoto(User $u, ?string $endereco): void
    {
        if (! $endereco || $u->image) {
            return;
        }
        rescue(function () use ($u, $endereco) {
            $r = Http::connectTimeout(3)->timeout(5)->withoutRedirecting()->get($endereco);
            if ($r->successful()) {
                $u->update(['image' => $this->arquivos->salvarFotoPerfil($u->id, $r->body())]);
            }
        });
    }

    /** @return array{disponivel: bool, ligado: bool, temSenha: bool} Para a tela da própria pessoa. */
    public function situacao(User $u): array
    {
        $provedores = $u->accounts()->pluck('providerId');

        return ['disponivel' => $this->aceita($u), 'ligado' => $provedores->contains(self::PROVEDOR), 'temSenha' => $provedores->contains('credential')];
    }

    /**
     * Confere o ID e a chave secreta com um código inventado: com as credenciais certas, o Google reclama só do código.
     *
     * @return array{ok: bool, mensagem: string}
     */
    public function testar(): array
    {
        try {
            $r = $this->http()->post(self::TOKEN, [
                'grant_type' => 'authorization_code', 'code' => 'teste-de-conexao', 'redirect_uri' => self::enderecoDeRetorno(),
                'client_id' => $this->clientId(), 'client_secret' => $this->segredo(),
            ]);
        } catch (ConnectionException) {
            return ['ok' => false, 'mensagem' => 'O Google não respondeu. Tente de novo em instantes.'];
        }

        return match ($r->json('error')) {
            'invalid_grant' => ['ok' => true, 'mensagem' => 'O Google reconheceu o ID e a chave secreta. Falta só entrar uma vez pela loja para conferir o endereço de retorno.'],
            'invalid_client', 'unauthorized_client' => ['ok' => false, 'mensagem' => 'O Google recusou as credenciais. Confira o ID do cliente e a chave secreta.'],
            'redirect_uri_mismatch' => ['ok' => false, 'mensagem' => 'O endereço de retorno não está cadastrado no Google. Copie o endereço desta página e cole em "URIs de redirecionamento autorizados".'],
            default => ['ok' => false, 'mensagem' => 'Resposta inesperada do Google (HTTP '.$r->status().'). Tente de novo em instantes.'],
        };
    }

    /**
     * O id_token vem direto do Google por TLS, então valem as conferências do conteúdo (OpenID Connect Core, 3.1.3.7).
     *
     * @return array<string, mixed>|null
     */
    private function conferirToken(string $token, string $nonce): ?array
    {
        $partes = explode('.', $token);
        $d = count($partes) === 3 ? json_decode((string) base64_decode(strtr($partes[1], '-_', '+/')), true) : null;
        $ok = is_array($d)
            && in_array($d['iss'] ?? null, ['https://accounts.google.com', 'accounts.google.com'], true)
            && ($d['aud'] ?? null) === $this->clientId()
            && (int) ($d['exp'] ?? 0) > now()->getTimestamp()
            && hash_equals($nonce, (string) ($d['nonce'] ?? ''))
            && ! empty($d['sub']);

        return $ok ? $d : null;
    }

    /** Só endereços de foto do próprio Google (o servidor vai buscar), no tamanho que a loja usa. */
    private static function enderecoDaFoto(mixed $url): ?string
    {
        if (! is_string($url) || ! preg_match('#^https://[a-z0-9-]+\.googleusercontent\.com/[^\s@\\\\]+$#i', $url)) {
            return null;
        }

        return preg_replace('/=s\d+(-c)?$/', '=s400-c', $url);
    }

    private function http(): PendingRequest
    {
        return Http::asForm()->acceptJson()->connectTimeout(5)->timeout(10);
    }

    private static function venceu(int $em): bool
    {
        return now()->getTimestamp() - $em > self::VALIDADE_MIN * 60;
    }

    private static function base64Url(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), '+/', '-_'), '=');
    }
}
