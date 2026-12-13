<?php

namespace App\Enums;

/** Gerado de prisma/schema.prisma (enum AcaoEquipe). O valor é o que está gravado no banco. */
enum AcaoEquipe: string
{
    case Login = 'login';
    case ClienteCadastrado = 'cliente_cadastrado';
    case ClienteEditado = 'cliente_editado';
    case PedidoCriado = 'pedido_criado';
    case OfertaEnviada = 'oferta_enviada';
    case PedidoEditado = 'pedido_editado';
    case PedidoConfirmado = 'pedido_confirmado';
    case PedidoCancelado = 'pedido_cancelado';
    case VendaDesfeita = 'venda_desfeita';
    case VendaBalcao = 'venda_balcao';
    case VendaCaixa = 'venda_caixa';
    case VendaManual = 'venda_manual';
    case VendaExcluida = 'venda_excluida';
    case CupomPedido = 'cupom_pedido';
    case Whatsapp = 'whatsapp';
    case CupomEnviado = 'cupom_enviado';
    case ConviteEnviado = 'convite_enviado';
    case NumeroCadastrado = 'numero_cadastrado';
    case NumeroVinculado = 'numero_vinculado';
    case NumeroDesvinculado = 'numero_desvinculado';
    case AtendimentoCriado = 'atendimento_criado';
    case AtendimentoContato = 'atendimento_contato';
    case AtendimentoFechado = 'atendimento_fechado';
    case AtendimentoEncaminhado = 'atendimento_encaminhado';
    case PecaEnviada = 'peca_enviada';
    case PosVendaFeito = 'pos_venda_feito';
    case CaixaAberto = 'caixa_aberto';
    case CaixaFechado = 'caixa_fechado';
    case CaixaMovimento = 'caixa_movimento';
    case DescontoAutorizado = 'desconto_autorizado';
    case FuncaoAlterada = 'funcao_alterada';
    case ProdutoCriado = 'produto_criado';
    case ProdutoEditado = 'produto_editado';
    case PrecoAlterado = 'preco_alterado';
    case EstoqueAjustado = 'estoque_ajustado';
    case CupomCriado = 'cupom_criado';
    case CupomEditado = 'cupom_editado';
    case CupomApagado = 'cupom_apagado';
    case PlanilhaImportada = 'planilha_importada';
    case PromocaoCriada = 'promocao_criada';
    case PromocaoEncerrada = 'promocao_encerrada';
    case ReajusteAplicado = 'reajuste_aplicado';
    case MarcaCriada = 'marca_criada';
    case MarcaEditada = 'marca_editada';
    case MarcaApagada = 'marca_apagada';
    case CategoriaCriada = 'categoria_criada';
    case CategoriaEditada = 'categoria_editada';
    case CategoriaApagada = 'categoria_apagada';
}
