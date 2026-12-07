<?php

namespace App\Services;

use App\Enums\TipoNotificacao;
use App\Models\Produto;
use App\Models\User;
use App\Support\Dinheiro;

/**
 * Alerta de preço (docs/06): quando quem não vê o custo (o gerente, ou a importação da planilha) deixa um produto abaixo
 * do custo ou da margem mínima da loja, os gestores ativos são avisados. Nada disso volta para quem mudou o preço: uma
 * mensagem para ele revelaria o custo.
 */
class AlertaDePreco
{
    public function __construct(private Config $config, private Notificacoes $notificacoes) {}

    /**
     * Confere os produtos indicados e avisa os gestores dos que ficaram abaixo do limite. O gestor que muda o preço no
     * painel já vê custo e margem na tela, então essa mudança não gera aviso; a da planilha gera (lá ele não vê a margem
     * de cada peça), e vai para os outros gestores e para ele mesmo.
     *
     * @param  list<int>  $produtoIds
     */
    public function conferir(array $produtoIds, ?User $autor, string $origem = 'no painel'): void
    {
        if (! $produtoIds || ($origem === 'no painel' && $autor?->podeVerCusto())) {
            return;
        }
        $minima = (float) $this->config->get('catalogo.margemMinima');
        $gestores = Notificacoes::gestoresAtivos();
        if (! $gestores) {
            return;
        }
        Produto::query()->whereIn('id', $produtoIds)->whereHas('custo')->with('custo')->get(['id', 'referencia', 'nome', 'preco'])
            ->each(function (Produto $p) use ($minima, $gestores, $autor, $origem) {
                $preco = (float) $p->preco;
                $custo = (float) $p->custo->valor;
                $margem = $preco > 0 ? ($preco - $custo) / $preco * 100 : -100;
                if ($preco >= $custo && $margem >= $minima) {
                    return;
                }
                $titulo = $preco < $custo ? "Preço abaixo do custo: {$p->referencia}" : "Margem abaixo de {$this->numero($minima)}%: {$p->referencia}";
                $quem = $autor ? " por {$autor->name}" : '';
                $this->notificacoes->notificar(
                    $gestores, TipoNotificacao::PrecoAbaixoCusto, $titulo,
                    "{$p->nome} · ".Dinheiro::brl($preco).' (custo '.Dinheiro::brl($custo).", margem {$this->numero(round($margem))}%) · alterado{$quem} {$origem}",
                    "/painel/produtos/{$p->id}", "preco:{$p->id}:".number_format($preco, 2, '.', ''),
                );
            });
    }

    private function numero(float $n): string
    {
        return rtrim(rtrim(number_format($n, 1, ',', ''), '0'), ',');
    }
}
