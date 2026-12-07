/**
 * Notificações da equipe (D-28) — os tipos, o que cada um avisa e os padrões de entrega. Cada pessoa liga ou desliga
 * cada tipo no painel e por e-mail (Painel → Notificações → Preferências).
 */

export type TipoNotificacao =
  | 'pedido_novo' | 'pedido_cancelado' | 'carrinho_visto' | 'carrinho_respondido' | 'sacola_parada'
  | 'prazo_vencendo' | 'peca_esgotada' | 'meta_batida' | 'cliente_nova' | 'carrinho_vencendo' | 'numero_alterado' | 'atendimento_novo' | 'retorno_vencendo' | 'pos_venda_hoje'
  | 'pagamento_aprovado' | 'pagamento_problema' | 'funcao_alterada' | 'preco_abaixo_custo';

export type Canal = 'painel' | 'email';

/** `para`: só quem cuida do catálogo (gestor e gerente) ou só o gestor; sem ele, toda a equipe. */
export const TIPOS_NOTIFICACAO: Record<TipoNotificacao, { rotulo: string; descricao: string; email: boolean; para?: 'catalogo' | 'gestor' }> = {
  pedido_novo: { rotulo: 'Pedido novo', descricao: 'Uma cliente enviou um pedido ou condicional (pela loja ou pelos condicionais).', email: true },
  pedido_cancelado: { rotulo: 'Pedido cancelado', descricao: 'A cliente cancelou um pedido em aberto.', email: true },
  carrinho_visto: { rotulo: 'Condicional visto', descricao: 'A cliente abriu pela primeira vez o condicional que você enviou.', email: false },
  carrinho_respondido: { rotulo: 'Condicional respondido', descricao: 'A cliente marcou as peças e disse que ainda está pensando.', email: false },
  carrinho_vencendo: { rotulo: 'Condicional vencendo', descricao: 'Um condicional enviado vence nas próximas 24 horas sem virar pedido.', email: false },
  sacola_parada: { rotulo: 'Sacola parada', descricao: 'A cliente deixou peças na sacola e não enviou o pedido.', email: true },
  prazo_vencendo: { rotulo: 'Prazo vencendo', descricao: 'Um pedido em aberto vence nas próximas 24 horas.', email: false },
  peca_esgotada: { rotulo: 'Peça esgotada', descricao: 'Um tamanho acabou no estoque depois de uma venda.', email: false, para: 'catalogo' },
  meta_batida: { rotulo: 'Meta batida', descricao: 'Um vendedor alcançou a meta do mês.', email: false },
  cliente_nova: { rotulo: 'Cliente nova', descricao: 'Alguém criou a conta pela loja e ficou com você.', email: false },
  atendimento_novo: { rotulo: 'Atendimento novo', descricao: 'Um contato ficou com você para atender.', email: false },
  retorno_vencendo: { rotulo: 'Retorno de atendimento', descricao: 'Chegou a hora de retomar um contato.', email: false },
  pos_venda_hoje: { rotulo: 'Pós-venda de hoje', descricao: 'Há clientes para contatar depois da venda.', email: false },
  pagamento_aprovado: { rotulo: 'Pagamento online aprovado', descricao: 'A cliente pagou pelo link (Pix ou cartão).', email: true },
  pagamento_problema: { rotulo: 'Problema no pagamento online', descricao: 'Pago com peça esgotada, pago duas vezes, valor divergente, contestação ou falha na confirmação.', email: true },
  funcao_alterada: { rotulo: 'Função na equipe', descricao: 'A gestão mudou a sua função (vendedor, gerente ou gestor).', email: true },
  preco_abaixo_custo: { rotulo: 'Preço abaixo do custo', descricao: 'O gerente ou a planilha deixaram um preço abaixo do custo ou da margem mínima.', email: false, para: 'gestor' },
  numero_alterado: { rotulo: 'Número de WhatsApp', descricao: 'A gestora ligou você a um número da loja ou tirou você dele.', email: false },
};

export const ehTipoNotificacao = (v: unknown): v is TipoNotificacao => typeof v === 'string' && v in TIPOS_NOTIFICACAO;

/** Preferências guardadas: os tipos DESLIGADOS em cada canal (vazio = tudo no padrão). */
export type Preferencias = { painel: TipoNotificacao[]; email: TipoNotificacao[] };

export function lerPreferencias(v: unknown): Preferencias {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const lista = (x: unknown) => (Array.isArray(x) ? x.filter(ehTipoNotificacao) : []);
  return { painel: lista(o.painel), email: lista(o.email) };
}

/** A pessoa quer este tipo neste canal? Painel: ligado por padrão. E-mail: o padrão do tipo. */
export function quer(prefs: Preferencias, tipo: TipoNotificacao, canal: Canal, emailPadrao = TIPOS_NOTIFICACAO[tipo].email) {
  if (canal === 'painel') return !prefs.painel.includes(tipo);
  // No e-mail a lista guarda a escolha contrária ao padrão: desligados (padrão ligado) ou ligados (padrão desligado).
  return emailPadrao ? !prefs.email.includes(tipo) : prefs.email.includes(tipo);
}

export const MESES_RETENCAO_NOTIFICACOES = 6;
