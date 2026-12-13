<?php

namespace App\Http\Controllers\Painel;

use App\Exceptions\ErroNegocio;
use App\Http\Controllers\Controller;
use App\Services\Arquivos;
use App\Services\LoginGoogle;
use App\Support\Telefone;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/** Meu perfil (equipe): nome, WhatsApp e foto. O e-mail é o login e só o gestor muda (em Vendedores). */
class PerfilController extends Controller
{
    private const LIMITE_FOTO = 8 * 1024 * 1024;

    public function show(Request $request, LoginGoogle $google): Response
    {
        $u = $request->user();

        return Inertia::render('Painel/Perfil', [
            'perfil' => ['nome' => $u->name, 'email' => $u->email, 'telefone' => $u->telefone, 'foto' => $u->image, 'papel' => $u->papel->value, 'desde' => $u->createdAt?->toIso8601String()],
            'google' => $google->situacao($u),
        ]);
    }

    public function atualizar(Request $request): RedirectResponse
    {
        $d = $request->validate([
            'nome' => ['required', 'string', 'min:3', 'max:80'],
            'telefone' => ['nullable', 'string', 'max:20'],
        ], ['nome.*' => 'Informe o nome (de 3 a 80 letras).']);
        $telefone = trim((string) ($d['telefone'] ?? '')) ?: null;
        if ($telefone && ! Telefone::celularValido($telefone)) {
            return back()->withErrors(['telefone' => 'Informe o WhatsApp com DDD e 9 dígitos, ex.: (49) 99998-0637.']);
        }
        $request->user()->update(['name' => trim($d['nome']), 'telefone' => $telefone ? Telefone::formatar($telefone) : null]);

        return back()->with('sucesso', 'Perfil salvo.');
    }

    public function enviarFoto(Request $request, Arquivos $arquivos): RedirectResponse
    {
        $arquivo = $request->file('foto');
        if (! $arquivo || ! $arquivo->isValid() || ! $arquivo->getSize()) {
            return back()->withErrors(['foto' => 'Escolha uma foto.']);
        }
        if ($arquivo->getSize() > self::LIMITE_FOTO) {
            return back()->withErrors(['foto' => 'A foto passa de 8 MB. Use uma foto menor.']);
        }
        $u = $request->user();
        try {
            $url = $arquivos->salvarFotoPerfil($u->id, (string) file_get_contents($arquivo->getRealPath()), $u->image);
        } catch (ErroNegocio $e) {
            return back()->withErrors(['foto' => $e->getMessage()]);
        }
        $u->update(['image' => $url]);

        return back()->with('sucesso', 'Foto atualizada.');
    }

    public function removerFoto(Request $request, Arquivos $arquivos): RedirectResponse
    {
        $u = $request->user();
        $arquivos->apagarFotoPerfil($u->image);
        $u->update(['image' => null]);

        return back()->with('sucesso', 'Foto removida.');
    }
}
