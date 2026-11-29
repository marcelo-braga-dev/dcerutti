<?php

namespace App\Http\Controllers\Painel;

use App\Http\Controllers\Controller;
use App\Services\Config;
use App\Support\Politicas;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

/** Dados legais da empresa e textos das políticas (docs/31, L1 e L2). Só o gestor. */
class EmpresaController extends Controller
{
    public function show(Config $config): Response
    {
        return Inertia::render('Painel/Configuracoes/Empresa', [
            'empresa' => $config->get('empresa'), 'politicas' => $config->get('politicas'),
            'modelos' => ['trocas' => Politicas::TROCAS, 'termos' => Politicas::TERMOS],
        ]);
    }

    public function salvar(Request $request, Config $config): RedirectResponse
    {
        $d = $request->validate([
            'razaoSocial' => ['nullable', 'string', 'max:120'], 'cnpj' => ['nullable', 'string', 'max:20'], 'endereco' => ['nullable', 'string', 'max:200'],
            'email' => ['nullable', 'email', 'max:120'], 'horario' => ['nullable', 'string', 'max:120'],
            'trocas' => ['nullable', 'string', 'max:12000'], 'termos' => ['nullable', 'string', 'max:12000'],
        ], ['email.email' => 'Confira o e-mail.', '*.max' => 'Texto longo demais.']);
        $cnpj = preg_replace('/\D/', '', (string) ($d['cnpj'] ?? ''));
        if ($cnpj !== '' && strlen($cnpj) !== 14) {
            throw ValidationException::withMessages(['cnpj' => 'O CNPJ tem 14 números.']);
        }
        $limpo = fn (?string $v) => trim((string) preg_replace('/[ \t]+/', ' ', (string) $v));
        $config->salvar([
            'empresa' => [
                'razaoSocial' => $limpo($d['razaoSocial'] ?? ''), 'endereco' => $limpo($d['endereco'] ?? ''), 'email' => mb_strtolower($limpo($d['email'] ?? '')), 'horario' => $limpo($d['horario'] ?? ''),
                'cnpj' => $cnpj === '' ? '' : vsprintf('%s.%s.%s/%s-%s', [substr($cnpj, 0, 2), substr($cnpj, 2, 3), substr($cnpj, 5, 3), substr($cnpj, 8, 4), substr($cnpj, 12, 2)]),
            ],
            // Igual ao modelo = vazio: a loja continua recebendo as melhorias do modelo.
            'politicas' => collect(['trocas' => Politicas::TROCAS, 'termos' => Politicas::TERMOS])->map(fn ($modelo, $k) => trim(str_replace("\r", '', (string) ($d[$k] ?? ''))) === trim($modelo) ? '' : trim(str_replace("\r", '', (string) ($d[$k] ?? ''))))->all(),
        ]);

        return back()->with('sucesso', 'Dados da empresa e políticas salvos.');
    }
}
