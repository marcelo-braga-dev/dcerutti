<?php

namespace App\Support;

use App\Models\User;
use App\Services\HistoricoDeAlteracoes;

/** Compara configurações salvas e dá nome a cada uma, para o histórico de alterações. */
class RotulosConfig
{
    /** Regras internas da importação: mudam junto com marcas e categorias, que já entram no histórico. */
    private const FORA = ['fornecedores', 'categoriasDaPlanilha'];

    private const SECOES = [
        'whatsappLoja' => 'WhatsApp da loja', 'cepsCondicional' => 'CEPs do condicional', 'cidadeCondicional' => 'Cidade do condicional', 'frete' => 'Frete', 'parcelas' => 'Parcelas na loja',
        'diasExpiracao' => 'Validade do pedido', 'catalogoPublico' => 'Catálogo público', 'vendedorPadraoId' => 'Vendedor padrão', 'rodizio' => 'Rodízio de clientes', 'cupons' => 'Cupons',
        'proximaCompra' => 'Cupom de próxima compra', 'historico' => 'Navegação das clientes', 'atendimento' => 'Atendimento', 'vitrines' => 'Vitrines', 'instagramLoja' => 'Instagram', 'caixa' => 'Caixa da loja',
        'identidade' => 'Identidade visual', 'inicio' => 'Página inicial', 'empresa' => 'Empresa', 'politicas' => 'Políticas', 'loginGoogle' => 'Login com Google', 'pagamentoOnline' => 'Pagamento online', 'whatsapp' => 'Conversas do WhatsApp',
    ];

    private const CAMPOS = [
        'ligado' => 'Ligado', 'ligados' => 'Ligados', 'ligadas' => 'Ligadas', 'vendedorAplica' => 'Vendedor aplica cupom', 'valor' => 'Valor', 'gratisAcima' => 'Grátis acima de',
        'minimoParaGerar' => 'Compra mínima para gerar', 'diasParaComecar' => 'Dias para começar', 'diasValidade' => 'Dias de validade', 'geraComCupom' => 'Gera em compra com cupom', 'acumula' => 'Acumula',
        'avisarSacola' => 'Avisar sacola parada', 'horasSacola' => 'Horas até avisar', 'descontoMaxVendedor' => 'Desconto máximo do vendedor (%)', 'parcelasMax' => 'Máximo de parcelas',
        'parcelasSemJuros' => 'Parcelas sem juros', 'chavePix' => 'Chave Pix', 'cidadePix' => 'Cidade do Pix', 'pix' => 'Pix', 'cartao' => 'Cartão', 'pagarNaSacola' => 'Pagar na sacola',
        'confirmarAoPagar' => 'Confirmar ao pagar', 'minutosPix' => 'Minutos do Pix', 'minutosCheckout' => 'Minutos do checkout', 'quemEstorna' => 'Quem estorna', 'clientId' => 'ID do cliente',
        'segredo' => 'Chave secreta', 'cadastro' => 'Criar conta pelo Google', 'equipe' => 'Equipe entra pelo Google', 'nome' => 'Nome', 'slogan' => 'Assinatura', 'cores' => 'Cor', 'logo' => 'Logo',
        'logoClara' => 'Logo para fundo escuro', 'favicon' => 'Favicon', 'textos' => 'Texto', 'imagens' => 'Foto', 'links' => 'Link', 'ocultas' => 'Seções ocultas', 'razaoSocial' => 'Razão social',
        'cnpj' => 'CNPJ', 'endereco' => 'Endereço', 'email' => 'E-mail', 'horario' => 'Horário', 'trocas' => 'Trocas e devoluções', 'termos' => 'Termos de uso', 'diasPosVenda' => 'Dias do pós-venda',
        'entrega' => 'entrega', 'satisfacao' => 'satisfação', 'sugestao' => 'sugestão', 'reativacao' => 'reativação',
        'diasResposta' => 'Dias para responder sem limite', 'retomadasPorDia' => 'Pessoas chamadas por dia', 'mesesMensagens' => 'Meses guardando mensagens', 'mesesArquivos' => 'Meses guardando arquivos',
        'semana' => 'segunda a sexta', 'sabado' => 'sábado', 'domingo' => 'domingo', 'abre' => 'abre', 'fecha' => 'fecha', 'avisos' => 'Avisos automáticos', 'foraDoHorario' => 'Resposta fora do horário',
        'pagamento' => 'Pagamento aprovado', 'pedido' => 'Andamento do pedido', 'textoForaDoHorario' => 'Texto fora do horário',
    ];

    private const DINHEIRO = ['frete.valor', 'frete.gratisAcima', 'proximaCompra.minimoParaGerar'];

    /** @return list<array{titulo: string, campos: list<array<string, mixed>>}> */
    public static function diferencas(array $antes, array $depois, array $chaves): array
    {
        $linhas = [];
        foreach (array_diff($chaves, self::FORA) as $chave) {
            [$a, $d] = [self::folhas($chave, $antes[$chave] ?? null), self::folhas($chave, $depois[$chave] ?? null)];
            $campos = [];
            foreach (array_keys($a + $d) as $caminho) {
                [$de, $para] = [$a[$caminho] ?? null, $d[$caminho] ?? null];
                if (self::igual($de, $para)) {
                    continue;
                }
                $campos[] = in_array($caminho, self::DINHEIRO, true)
                    ? HistoricoDeAlteracoes::dinheiro(self::rotulo($caminho), $de === null ? null : (float) $de, $para === null ? null : (float) $para)
                    : ['campo' => self::rotulo($caminho), 'de' => self::valor($caminho, $de), 'para' => self::valor($caminho, $para)];
            }
            if ($campos) {
                $linhas[] = ['titulo' => self::SECOES[$chave] ?? $chave, 'campos' => $campos];
            }
        }

        return $linhas;
    }

    private static function igual(mixed $a, mixed $b): bool
    {
        return is_numeric($a) && is_numeric($b) && ! is_string($a) && ! is_string($b) ? (float) $a === (float) $b : (($a === '' ? null : $a) === ($b === '' ? null : $b));
    }

    /** @return array<string, mixed> */
    private static function folhas(string $caminho, mixed $v): array
    {
        if ($v === null || $v === []) {
            return [];
        }
        if (! is_array($v) || array_is_list($v)) {
            return [$caminho => $v];
        }
        // Uma imagem (url, largura, altura) conta como um campo só.
        if (isset($v['url'])) {
            return [$caminho => $v['url']];
        }
        $r = [];
        foreach ($v as $k => $x) {
            $r += self::folhas("{$caminho}.{$k}", $x);
        }

        return $r;
    }

    private static function rotulo(string $caminho): string
    {
        $partes = explode('.', $caminho, 3);
        if (count($partes) === 1) {
            return self::SECOES[$caminho] ?? $caminho;
        }
        $campo = self::CAMPOS[$partes[1]] ?? $partes[1];

        return isset($partes[2]) ? $campo.': '.(self::CAMPOS[$partes[2]] ?? $partes[2]) : $campo;
    }

    private static function valor(string $caminho, mixed $v): ?string
    {
        if ($v === null || $v === '') {
            return null;
        }

        return match ($caminho) {
            'loginGoogle.segredo' => '(oculta)',
            'vendedorPadraoId' => User::query()->whereKey($v)->value('name') ?? (string) $v,
            default => HistoricoDeAlteracoes::texto($v),
        };
    }
}
