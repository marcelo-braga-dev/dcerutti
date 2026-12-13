<?php

namespace App\Services;

use App\Enums\Papel;
use App\Models\Account;
use App\Models\User;
use App\Services\Loja\Navegacao;
use DateTimeInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

/** Contas de acesso (src/server/contas.ts): o usuário e a senha em `account` (provider "credential"). */
class Contas
{
    /** Sem senha (cadastro pelo Google), a pessoa pode criar uma depois em "Esqueci a senha". */
    public function criar(string $nome, string $email, ?string $senha, Papel $papel, ?string $telefone = null, ?DateTimeInterface $aceitouPrivacidadeEm = null): User
    {
        $u = User::query()->create([
            'name' => $nome, 'email' => mb_strtolower(trim($email)), 'papel' => $papel, 'telefone' => $telefone, 'emailVerified' => false,
            'aceitouPrivacidadeEm' => $aceitouPrivacidadeEm, 'ativo' => true,
        ]);
        if ($senha !== null) {
            Account::query()->create(['userId' => $u->id, 'accountId' => $u->id, 'providerId' => 'credential', 'password' => Hash::make($senha)]);
        }

        return $u;
    }

    /** Troca a senha e encerra as sessões abertas do usuário (quem tinha a senha antiga sai). */
    public function trocarSenha(string $userId, string $senha): void
    {
        Account::query()->updateOrCreate(['userId' => $userId, 'providerId' => 'credential'], ['accountId' => $userId, 'password' => Hash::make($senha)]);
        self::encerrarAcessos($userId);
    }

    /** Trocou o e-mail de acesso: o Google ligado era do e-mail antigo e deixa de entrar. Chamar antes de gravar. */
    public function antesDeTrocarEmail(string $userId, string $emailNovo): void
    {
        if (User::query()->whereKey($userId)->where('email', '<>', $emailNovo)->exists()) {
            Account::query()->where('userId', $userId)->where('providerId', LoginGoogle::PROVEDOR)->delete();
        }
    }

    /** Registra a entrada (senha ou Google) no último login e no acompanhamento da equipe ou da cliente. */
    public function registrarEntrada(User $u, ?string $ua): void
    {
        $u->forceFill(['ultimoLoginEm' => now()])->saveQuietly();
        app(Equipe::class)->registrarLogin($u, $ua);
        if (! $u->ehEquipe()) {
            rescue(fn () => app(Navegacao::class)->registrarLogin($u->id, $ua));
        }
    }

    /** Derruba a pessoa de todos os aparelhos: sessões abertas e o "lembrar de mim" (troca de senha, conta desativada). */
    public static function encerrarAcessos(string $userId): void
    {
        DB::table('sessions')->where('user_id', $userId)->delete();
        User::query()->whereKey($userId)->update(['remember_token' => null]);
    }
}
