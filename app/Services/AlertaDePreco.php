<?php

namespace App\Services;

use App\Enums\TipoNotificacao;
use App\Models\Produto;
use App\Models\User;
use App\Support\Dinheiro;

/**
 * Alerta de preço (docs/06): quando quem não vê o custo (o gerente, ou a importação da planilha) deixa um produto abaixo
 * do custo, os gestores ativos são avisados. Nada disso volta para quem mudou o preço: uma mensagem para ele revelaria
 * o custo.
 */
class AlertaDePreco
{
    public function __construct(private Notificacoes $notificacoes) {}

    /**
     * Confere os produtos indicados e avisa os gestores dos que ficaram abaixo do custo. O gestor que muda o preço no
     * painel já vê o custo na tela, então essa mudança não gera aviso; a da planilha gera (lá ele não vê o custo de cada
     * peça), e vai para os outros gestores e para ele mesmo.
     *
     * @param  list<int>  $produtoIds
     */
    public function conferir(array $produtoIds, ?User $autor, string $origem = 'no painel'): void
    {
        if (! $produtoIds || ($origem === 'no painel' && $autor?->podeVerCusto())) {
            return;
        }
        $gestores = Notificacoes::gestoresAtivos();
        if (! $gestores) {
            return;
        }
        Produto::query()->whereIn('id', $produtoIds)->whereHas('custo')->with('custo')->get(['id', 'referencia', 'nome', 'preco'])
            ->each(function (Produto $p) use ($gestores, $autor, $origem) {
                $preco = (float) $p->preco;
                $custo = (float) $p->custo->valor;
                if ($preco >= $custo) {
                    return;
                }
                $quem = $autor ? " por {$autor->name}" : '';
                $this->notificacoes->notificar(
                    $gestores, TipoNotificacao::PrecoAbaixoCusto, "Preço abaixo do custo: {$p->referencia}",
                    "{$p->nome} · ".Dinheiro::brl($preco).' (custo '.Dinheiro::brl($custo).") · alterado{$quem} {$origem}",
                    "/painel/produtos/{$p->id}", "preco:{$p->id}:".number_format($preco, 2, '.', ''),
                );
            });
    }
}
