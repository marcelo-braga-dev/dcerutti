<?php

namespace App\Support;

/**
 * Textos de Trocas e devoluções e de Termos de uso (docs/31, L2). A loja edita em Configurações → Empresa e políticas;
 * sem texto próprio, vale o modelo abaixo. Linhas começando com "## " viram títulos; linha em branco separa parágrafos.
 * Marcadores: {loja}, {cidade}, {whatsapp}, {email}, {razao}, {cnpj}.
 *
 * MODELO: precisa ser revisado pela loja (e, se possível, por quem cuida da parte jurídica) antes da produção.
 */
class Politicas
{
    public const TROCAS = <<<'TXT'
## Prazo para trocar
Você pode trocar qualquer peça em até 30 dias depois de receber, por outro tamanho, outra cor ou outra peça da loja. A peça precisa estar sem uso, sem lavagem e com a etiqueta.

## Direito de arrependimento
Na compra feita pelo catálogo, sem vir à loja, você pode desistir em até 7 dias depois de receber, sem precisar explicar o motivo (art. 49 do Código de Defesa do Consumidor). Devolvemos o valor pago, inclusive o frete, pelo mesmo meio do pagamento: no Pix, em até 2 dias úteis depois de recebermos a peça; no cartão, o estorno aparece na fatura conforme o prazo do banco.

## Prove em casa (condicional)
No condicional em {cidade}, você recebe as peças, prova com calma e fica só com o que quiser. O que voltar não é cobrado. Combine com quem te atende o dia de devolver.

## Peça com defeito
Se a peça chegar com defeito, fale com a loja em até 90 dias (art. 26 do CDC). Trocamos a peça ou devolvemos o valor, sem custo para você.

## Como pedir
Chame a loja no WhatsApp {whatsapp} ou fale com quem te atende, com o número do pedido. Em {cidade}, combinamos a retirada; fora dela, enviamos as instruções de envio. Na troca por defeito ou no arrependimento, o frete de volta é por conta da loja.
TXT;

    public const TERMOS = <<<'TXT'
## Quem somos
Este catálogo é da {loja}{razao_cnpj}, loja em {cidade}. Atendimento pelo WhatsApp {whatsapp}{email_contato}.

## Cadastro
Para ver os preços e fazer pedidos, é preciso criar uma conta com nome, WhatsApp e e-mail verdadeiros. A senha é pessoal: não a compartilhe. Você pode excluir sua conta quando quiser em "Minha conta".

## Pedidos
O pedido enviado pelo catálogo é uma reserva das peças: uma pessoa da loja confirma pelo WhatsApp a disponibilidade, o valor final, a entrega e o pagamento. Preços e estoque podem mudar até a confirmação; se algo mudar, avisamos antes de cobrar.

## Pagamento
O pagamento online é feito pelo Mercado Pago (Pix ou cartão). A loja não recebe nem guarda os dados do seu cartão. Também é possível combinar o pagamento com quem te atende.

## Entrega
O frete e o prazo são informados antes da confirmação. Em {cidade}, há a opção de retirar na loja e o prove em casa.

## Trocas e devoluções
Seguem a política de trocas da loja, disponível em /trocas, e o Código de Defesa do Consumidor.

## Privacidade
O uso dos seus dados segue a política de privacidade, disponível em /privacidade (Lei 13.709/2018, LGPD).

## Fale com a gente
Dúvidas, reclamações e pedidos: WhatsApp {whatsapp}{email_contato}.
TXT;

    /**
     * Texto em uso (o da loja ou o modelo) com os marcadores trocados.
     *
     * @param  array{razaoSocial?: string, cnpj?: string, email?: string}  $empresa
     */
    public static function texto(string $tipo, string $proprio, string $loja, string $cidade, string $whatsapp, array $empresa): string
    {
        $base = trim($proprio) !== '' ? $proprio : ($tipo === 'termos' ? self::TERMOS : self::TROCAS);
        $razao = trim($empresa['razaoSocial'] ?? '');
        $cnpj = trim($empresa['cnpj'] ?? '');
        $email = trim($empresa['email'] ?? '');

        return strtr($base, [
            '{loja}' => $loja, '{cidade}' => $cidade, '{whatsapp}' => $whatsapp, '{email}' => $email, '{razao}' => $razao, '{cnpj}' => $cnpj,
            '{razao_cnpj}' => $razao || $cnpj ? ' ('.implode(', ', array_filter([$razao, $cnpj ? "CNPJ {$cnpj}" : ''])).')' : '',
            '{email_contato}' => $email ? " e pelo e-mail {$email}" : '',
        ]);
    }
}
