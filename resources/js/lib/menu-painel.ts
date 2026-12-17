/**
 * Menu do painel (D-35, refeito em 29/11/2026). Agrupado por tarefa: poucos itens diretos (Início, Caixa, Como usar) e
 * grupos com submenus que abrem e fecham (Vendas, Atendimento, Clientes, Divulgação e, para o gestor, Catálogo, Equipe e
 * Configurações; o gerente vê o Catálogo e as Campanhas, sem Equipe nem Configurações). O grupo da página aberta abre sozinho; os outros lembram se a pessoa deixou abertos. O mesmo desenho
 * alimenta a coluna, a faixa recolhida (submenu flutuante) e a gaveta do celular.
 */

/** Uma página do menu (item direto ou entrada de um submenu). */
export type Pagina = {
  href: string; rotulo: string; contador?: number; telaPropria?: boolean; urgente?: boolean;
  /** Outro endereço que conta como esta página (a lista e o detalhe dos pedidos marcam "Pedidos", que abre o quadro). */
  inclui?: string;
};

/** Item da coluna: direto (`href`) ou grupo com submenu (`filhos`). */
export type ItemMenu = {
  chave: string;
  rotulo: string;
  /** Chave do ícone (Layouts/PainelLayout.tsx). */
  icone: string;
  href?: string;
  filhos?: Pagina[];
  contador?: number;
  /** O contador pede atenção já (pedidos novos): cor própria e pulsando. */
  urgente?: boolean;
  /** Abre uma tela própria, fora do painel (o caixa). */
  telaPropria?: boolean;
};

export type SecaoMenu = { titulo?: string; itens: ItemMenu[] };

type Opcoes = {
  atendimento?: { fila: number } | null; vitrines?: boolean; pagamentos?: boolean; avisos?: number;
  /** Conversas do WhatsApp esperando resposta (docs/33); null = a pessoa não atende por nenhum número conectado. */
  conversas?: number | null;
  /** Gerente e gestor: produtos, estoque e importação; cupons e campanhas. */
  catalogo?: boolean; cupons?: boolean;
};

const direto = (chave: string, href: string, rotulo: string, icone: string, extra: Partial<ItemMenu> = {}): ItemMenu => ({ chave, href, rotulo, icone, ...extra });

/** Grupo: o contador soma os dos filhos (aparece no grupo fechado e na faixa recolhida). */
function grupo(chave: string, rotulo: string, icone: string, filhos: (Pagina | false | null | undefined)[]): ItemMenu {
  const lista = filhos.filter((f): f is Pagina => !!f);
  const contador = lista.reduce((t, f) => t + (f.contador ?? 0), 0);
  const urgente = lista.some(f => f.urgente && f.contador);
  return { chave, rotulo, icone, filhos: lista, ...(contador ? { contador } : {}), ...(urgente ? { urgente } : {}) };
}

export function menuDoPainel(gestor: boolean, pendentes: number, o: Opcoes = {}): SecaoMenu[] {
  const at = o.atendimento;
  const secoes: SecaoMenu[] = [
    {
      itens: [
        direto('inicio', '/painel', gestor ? 'Início' : 'Meu painel', 'inicio'),
        // D-23: o caixa da loja física é uma tela cheia, à parte do painel.
        direto('caixa', '/caixa', 'Caixa da loja', 'caixa', { telaPropria: true }),
      ],
    },
    {
      titulo: 'Dia a dia',
      itens: [
        grupo('vendas', 'Vendas', 'pedidos', [
          // Pedidos: o quadro (kanban) é a entrada; a lista abre por ele. Pedidos novos em destaque (cor do "Novo", pulsando).
          { href: '/painel/pedidos/quadro', rotulo: 'Pedidos', contador: pendentes, urgente: true, inclui: '/painel/pedidos' },
          // Condicional (antigas sugestões): seleção de peças por link para a cliente escolher.
          { href: '/painel/condicional/quadro', rotulo: 'Condicional', inclui: '/painel/condicional' },
          { href: '/painel/vendas', rotulo: 'Histórico de vendas' },
          gestor && { href: '/painel/resultados', rotulo: 'Resultados e lucro' },
          // docs/27: conferência do que entrou pelo Mercado Pago.
          gestor && o.pagamentos && { href: '/painel/pagamentos', rotulo: 'Pagamentos online' },
        ]),
        // docs/26: a fila do dia, a lista completa e as respostas prontas.
        ...(at || o.conversas != null ? [grupo('atendimento', 'Atendimento', 'atendimento', [
          // docs/33: o WhatsApp da loja dentro do painel; o contador é quem espera resposta.
          o.conversas != null && { href: '/painel/conversas', rotulo: 'WhatsApp', contador: o.conversas, urgente: true },
          // Quadro único (kanban) com a fila de hoje: o contador é o que pede ação hoje.
          at && { href: '/painel/atendimento', rotulo: 'Quadro de atendimento', contador: at.fila, urgente: true },
          at && { href: '/painel/atendimento/historico', rotulo: 'Histórico de atendimento' },
          at && { href: '/painel/atendimento/respostas', rotulo: 'Respostas prontas' },
        ])] : []),
        grupo('clientes', 'Clientes', 'clientes', [
          { href: '/painel/clientes', rotulo: gestor ? 'Clientes' : 'Meus clientes' },
          // docs/21: o que as clientes veem e procuram na loja.
          { href: '/painel/interesse', rotulo: 'Interesse na loja' },
          // docs/31, L4: quem pediu aviso de tamanho esgotado (o contador é de peças que já voltaram).
          { href: '/painel/avise-me', rotulo: 'Avise-me quando chegar', contador: o.avisos },
        ]),
        // D-27, docs/26: o que a equipe manda para atrair a cliente (vitrines e cupons; o condicional fica em Vendas).
        grupo('divulgacao', 'Divulgação', 'divulgacao', [
          o.vitrines && { href: '/painel/vitrines', rotulo: 'Vitrines' },
          { href: '/painel/cupons', rotulo: 'Cupons' },
          (gestor || o.cupons) && { href: '/painel/cupons/campanhas', rotulo: 'Campanhas' },
        ]),
      ],
    },
  ];
  if (!gestor && o.catalogo)
    secoes.push({
      titulo: 'Gestão',
      itens: [
        grupo('catalogo', 'Catálogo', 'produtos', [
          { href: '/painel/produtos', rotulo: 'Produtos e estoque' },
          { href: '/painel/produtos/fotos', rotulo: 'Fotos dos produtos' },
          { href: '/painel/produtos/importar', rotulo: 'Importar planilha' },
          { href: '/painel/marcas-e-categorias', rotulo: 'Marcas e categorias' },
          { href: '/painel/promocoes', rotulo: 'Promoções e reajustes' },
          { href: '/painel/historico', rotulo: 'Histórico de alterações' },
        ]),
      ],
    });
  if (gestor)
    secoes.push({
      titulo: 'Gestão',
      itens: [
        grupo('catalogo', 'Catálogo', 'produtos', [
          { href: '/painel/produtos', rotulo: 'Produtos e estoque' },
          { href: '/painel/produtos/fotos', rotulo: 'Fotos dos produtos' },
          { href: '/painel/produtos/importar', rotulo: 'Importar planilha' },
          { href: '/painel/marcas-e-categorias', rotulo: 'Marcas e categorias' },
          { href: '/painel/promocoes', rotulo: 'Promoções e reajustes' },
          { href: '/painel/historico', rotulo: 'Histórico de alterações' },
        ]),
        grupo('equipe', 'Equipe', 'equipe', [
          { href: '/painel/vendedores', rotulo: 'Pessoas da equipe' },
          // D-26: o que a equipe fez; e a carteira de atendimento de cada uma.
          { href: '/painel/equipe', rotulo: 'Acompanhamento' },
          // docs/31: quem recebe as clientes que chegam sozinhas, e o que cada uma fez com elas.
          { href: '/painel/rodizio', rotulo: 'Rodízio de clientes' },
          at && { href: '/painel/atendimento/equipe', rotulo: 'Atendimento da equipe' },
          { href: '/painel/numeros', rotulo: 'Números de WhatsApp' },
        ]),
        grupo('configuracoes', 'Configurações', 'configuracoes', [
          { href: '/painel/configuracoes', rotulo: 'Geral' },
          { href: '/painel/configuracoes/pagamento', rotulo: 'Pagamento online' },
          { href: '/painel/configuracoes/whatsapp', rotulo: 'WhatsApp' },
          { href: '/painel/configuracoes/google', rotulo: 'Login com Google' },
          { href: '/painel/identidade', rotulo: 'Identidade visual' },
          { href: '/painel/configuracoes/empresa', rotulo: 'Empresa e políticas' },
        ]),
      ],
    });
  // Tutorial da equipe: o essencial de cada área, com atalhos.
  secoes.push({ titulo: 'Ajuda', itens: [direto('tutorial', '/painel/tutorial', 'Como usar', 'tutorial')] });
  return secoes;
}

/** O endereço é a página ou uma página dentro dela (a ficha dentro de Clientes)? */
export const casa = (href: string, caminho: string) => (href === '/painel' ? caminho === href : caminho === href || caminho.startsWith(`${href}/`));

/**
 * Página do menu que corresponde ao endereço aberto, e o item (grupo ou direto) que a contém. O endereço mais específico
 * ganha: em /painel/pedidos/123 vale "Pedidos" (o quadro inclui a lista e o detalhe); em /painel/atendimento/equipe vale "Atendimento da
 * equipe" (Equipe), não "Quadro de atendimento" (Atendimento).
 */
export function paginaAtiva(menu: SecaoMenu[], caminho: string): { item: ItemMenu; pagina: Pagina } | null {
  let melhor: { item: ItemMenu; pagina: Pagina } | null = null;
  let melhorHref = '';
  for (const s of menu)
    for (const i of s.itens)
      for (const p of i.filhos ?? (i.href ? [{ href: i.href, rotulo: i.rotulo }] : []))
        for (const h of [p.href, p.inclui])
          if (h && casa(h, caminho) && (!melhor || h.length > melhorHref.length)) { melhor = { item: i, pagina: p }; melhorHref = h; }
  return melhor;
}
