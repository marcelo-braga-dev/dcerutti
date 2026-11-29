/**
 * Etapa de trabalho de um pedido: sai do status, do tipo e da situação do pagamento. Cada etapa tem uma cor própria,
 * usada na etiqueta de status (lista, pedido, ficha, busca) e nas colunas do quadro (kanban) de pedidos.
 */
export type Etapa = 'novo' | 'aguardandoPagamento' | 'pago' | 'condicional' | 'aEnviar' | 'enviado' | 'concluido' | 'cancelado';

export type CorEtapa = { fundo: string; texto: string; forte: string };

/**
 * Fluxo da compra (docs/31): Novo → Aguardando pagamento → Pago → A enviar → Enviado → Finalizado, sem pular etapa
 * (retirada na loja vai de A enviar direto para Finalizado). Confirmar a venda = passar de Pago para A enviar.
 * Condicional: com a cliente até fechar, e aí Finalizado. Venda do caixa já nasce Finalizada.
 * Cores fixas de status (não seguem a identidade da loja: precisam ser reconhecidas igual em toda tela).
 */
export const ETAPAS: Record<Etapa, { rotulo: string; rotuloCurto: string; ajuda: string; cor: CorEtapa }> = {
  novo: { rotulo: 'Novo · combinar', rotuloCurto: 'Novo', ajuda: 'Chame a cliente e combine o pagamento e a entrega.', cor: { fundo: '#e7effb', texto: '#1f4f8f', forte: '#2f6fc4' } },
  aguardandoPagamento: { rotulo: 'Aguardando pagamento', rotuloCurto: 'Aguardando pagamento', ajuda: 'Pagamento combinado. Pelo link do Mercado Pago muda sozinho; Pix, cartão ou dinheiro: marque quando receber.', cor: { fundo: '#fdf1dc', texto: '#8a5300', forte: '#d98a0b' } },
  pago: { rotulo: 'Pago · confirmar', rotuloCurto: 'Pago', ajuda: 'Pagamento recebido: confirme a venda (baixa o estoque) e ela vai para A enviar.', cor: { fundo: '#dcf3ee', texto: '#0f6150', forte: '#16917a' } },
  condicional: { rotulo: 'Condicional com a cliente', rotuloCurto: 'Condicional', ajuda: 'Peças na casa da cliente: feche o condicional com o que ficou.', cor: { fundo: '#efe7f8', texto: '#5a2f8a', forte: '#8250c4' } },
  aEnviar: { rotulo: 'A enviar', rotuloCurto: 'A enviar', ajuda: 'Venda confirmada: separe, embale e poste (ou combine a retirada).', cor: { fundo: '#e3f1f6', texto: '#145a72', forte: '#1f86a8' } },
  enviado: { rotulo: 'Enviado', rotuloCurto: 'Enviado', ajuda: 'Postado ou saiu para entrega: a caminho da cliente. Marque Finalizado quando ela receber.', cor: { fundo: '#eef0fb', texto: '#3b3f8f', forte: '#5a60c4' } },
  concluido: { rotulo: 'Finalizado', rotuloCurto: 'Finalizado', ajuda: 'Venda feita e peça com a cliente (últimos 7 dias).', cor: { fundo: '#e6f0dd', texto: '#3e5a22', forte: '#5e8a35' } },
  cancelado: { rotulo: 'Cancelado', rotuloCurto: 'Cancelado', ajuda: 'Cancelados nos últimos 7 dias.', cor: { fundo: '#fbe5e1', texto: '#8f2a1a', forte: '#c4432c' } },
};

export const ORDEM_ETAPAS: Etapa[] = ['novo', 'aguardandoPagamento', 'pago', 'condicional', 'aEnviar', 'enviado', 'concluido', 'cancelado'];

/** Compra que precisa de envio (não é condicional nem venda do caixa). */
export const temEnvio = (p: { tipo?: string; origem?: string }) => p.tipo === 'compra' && p.origem !== 'balcao';

export function etapaDoPedido(p: { status: string; tipo?: string; origem?: string; pagamentoSituacao?: string | null; entregaSituacao?: string | null }): Etapa {
  if (p.status === 'cancelado') return 'cancelado';
  if (p.status === 'confirmado') {
    if (!temEnvio(p) || !p.entregaSituacao || p.entregaSituacao === 'entregue') return 'concluido';
    return p.entregaSituacao === 'enviado' ? 'enviado' : 'aEnviar';
  }
  if (p.tipo === 'condicional') return 'condicional';
  if (p.pagamentoSituacao === 'pago') return 'pago';
  if (p.pagamentoSituacao === 'aguardando') return 'aguardandoPagamento';
  return 'novo';
}
