/**
 * Etapa de trabalho de um pedido: sai do status, do tipo e da situação do pagamento. Cada etapa tem uma cor própria,
 * usada na etiqueta de status (lista, pedido, ficha, busca) e nas colunas do quadro (kanban) de pedidos.
 */
export type Etapa = 'novo' | 'aguardandoPagamento' | 'pago' | 'condicional' | 'confirmado' | 'cancelado';

export type CorEtapa = { fundo: string; texto: string; forte: string };

/** Cores fixas de status (não seguem a identidade da loja: precisam ser reconhecidas igual em toda tela). */
export const ETAPAS: Record<Etapa, { rotulo: string; rotuloCurto: string; ajuda: string; cor: CorEtapa }> = {
  novo: { rotulo: 'Novo · confirmar', rotuloCurto: 'Novo', ajuda: 'Chame a cliente, combine entrega e pagamento e confirme.', cor: { fundo: '#e7effb', texto: '#1f4f8f', forte: '#2f6fc4' } },
  aguardandoPagamento: { rotulo: 'Aguardando pagamento', rotuloCurto: 'Aguardando pagamento', ajuda: 'Link de pagamento enviado: muda sozinho quando a cliente pagar.', cor: { fundo: '#fdf1dc', texto: '#8a5300', forte: '#d98a0b' } },
  pago: { rotulo: 'Pago · confirmar', rotuloCurto: 'Pago', ajuda: 'A cliente pagou online: confira e confirme.', cor: { fundo: '#dcf3ee', texto: '#0f6150', forte: '#16917a' } },
  condicional: { rotulo: 'Condicional com a cliente', rotuloCurto: 'Condicional', ajuda: 'Peças na casa da cliente: feche o condicional com o que ficou.', cor: { fundo: '#efe7f8', texto: '#5a2f8a', forte: '#8250c4' } },
  confirmado: { rotulo: 'Confirmado', rotuloCurto: 'Confirmado', ajuda: 'Venda feita (últimos 7 dias).', cor: { fundo: '#e6f0dd', texto: '#3e5a22', forte: '#5e8a35' } },
  cancelado: { rotulo: 'Cancelado', rotuloCurto: 'Cancelado', ajuda: 'Cancelados nos últimos 7 dias.', cor: { fundo: '#fbe5e1', texto: '#8f2a1a', forte: '#c4432c' } },
};

export const ORDEM_ETAPAS: Etapa[] = ['novo', 'aguardandoPagamento', 'pago', 'condicional', 'confirmado', 'cancelado'];

export function etapaDoPedido(p: { status: string; tipo?: string; pagamentoSituacao?: string | null }): Etapa {
  if (p.status === 'cancelado') return 'cancelado';
  if (p.status === 'confirmado') return 'confirmado';
  if (p.tipo === 'condicional') return 'condicional';
  if (p.pagamentoSituacao === 'pago') return 'pago';
  if (p.pagamentoSituacao === 'aguardando') return 'aguardandoPagamento';
  return 'novo';
}
