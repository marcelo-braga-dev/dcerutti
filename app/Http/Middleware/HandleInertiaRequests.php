<?php

namespace App\Http\Middleware;

use App\Enums\StatusPedido;
use App\Http\Controllers\Painel\AtendimentoController;
use App\Http\Controllers\Painel\AvisoEstoqueController;
use App\Models\Notificacao;
use App\Models\Pedido;
use App\Models\User;
use App\Services\Config;
use App\Services\WhatsApp\Conversas;
use Closure;
use Illuminate\Http\Request;
use Inertia\Middleware;

/** Props que toda página recebe (resources/js/types/inertia.d.ts). */
class HandleInertiaRequests extends Middleware
{
    /**
     * A URL da página como chegou, sem reordenar a query (o padrão usa fullUrl(), que ordena os parâmetros e faz o
     * endereço da barra mudar sozinho, ex.: /catalogo?genero=feminino&estoque=disponiveis).
     */
    public function urlResolver(): Closure
    {
        return fn (Request $request): string => $request->getRequestUri();
    }

    protected $rootView = 'app';

    /** @return array<string, mixed> */
    public function share(Request $request): array
    {
        $config = app(Config::class);
        /** @var User|null $u */
        $u = $request->user();
        $loja = $config->nomeDaLoja();
        $identidade = $config->get('identidade');

        return [
            ...parent::share($request),
            'usuario' => $u ? ['id' => $u->id, 'nome' => $u->name, 'email' => $u->email, 'papel' => $u->papel->value, 'foto' => $u->image, 'permissoes' => $u->permissoes()] : null,
            'identidade' => [
                'nome' => $loja['nome'],
                'slogan' => $loja['slogan'],
                'cores' => (object) ($identidade['cores'] ?? []),
                'logo' => $identidade['logo'] ?? ['url' => '/logo-dcerutti.png', 'largura' => 620, 'altura' => 285],
                'logoClara' => $identidade['logoClara'] ?? ['url' => '/logo-dcerutti-claro.png', 'largura' => 620, 'altura' => 285],
                // Decreto 7.962/2013: rodapé da loja e das páginas públicas.
                'empresa' => $config->get('empresa'),
            ],
            'flash' => ['sucesso' => $request->session()->get('sucesso'), 'erro' => $request->session()->get('erro'), 'avisarCliente' => (bool) $request->session()->get('avisarCliente')],
            // Menu do painel (D-35): só para a equipe e só nas telas do painel.
            // Fotos da equipe (avatar ao lado do nome de vendedoras e gestores nas telas do painel).
            'equipe' => fn () => $u && $u->ehEquipe() && $request->is('painel', 'painel/*', 'caixa', 'caixa/*')
                ? User::query()->where('papel', '<>', 'cliente')->get(['id', 'name', 'image'])->map(fn (User $x) => ['id' => $x->id, 'nome' => $x->name, 'foto' => $x->image])->all()
                : null,
            // Para quem atende por um número conectado, todo botão de WhatsApp do painel e do caixa abre o chat interno (docs/33).
            'enviaWhatsApp' => fn () => $u && $u->ehEquipe() && $request->is('painel', 'painel/*', 'caixa', 'caixa/*') && Conversas::enviaPeloPainel($u),
            // O ícone do WhatsApp no alto: quem espera resposta; null = a pessoa não atende por nenhum número conectado.
            'esperandoWhatsApp' => fn () => $u && $u->ehEquipe() && $request->is('painel', 'painel/*', 'caixa', 'caixa/*') ? Conversas::contador($u) : null,
            'menuRecolhido' => fn () => $request->cookie('menu-recolhido') === '1',
            'painel' => fn () => $u && $u->ehEquipe() && $request->is('painel', 'painel/*') ? [
                'pendentes' => Pedido::query()->where('status', StatusPedido::Pendente)->when(! $u->ehGestor(), fn ($q) => $q->where('vendedorId', $u->id))->count(),
                'notificacoes' => Notificacao::query()->where('usuarioId', $u->id)->whereNull('lidaEm')->count(),
                'atendimento' => (bool) $config->get('atendimento.ligado'),
                'fila' => $config->get('atendimento.ligado') ? AtendimentoController::contarFila($u) : 0,
                'vitrines' => (bool) $config->get('vitrines.ligadas'),
                'pagamentos' => (bool) $config->get('pagamentoOnline.ligado'),
                'avisos' => AvisoEstoqueController::prontos($u),
            ] : null,
        ];
    }
}
