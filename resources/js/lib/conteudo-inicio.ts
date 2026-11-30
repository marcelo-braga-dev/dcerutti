/**
 * Conteúdo editável da página inicial (editor visual, /editar/inicio). Só os textos, as fotos e os links que o gestor
 * mudou ficam gravados (chave `inicio` da tabela `configuracao`); o resto segue o padrão abaixo.
 *
 * Nos textos, {cidade} vira a cidade do condicional, {frete} a regra de frete, {parcelas} o número de parcelas e
 * {modelos} quantos modelos estão com estoque.
 */
export type ConteudoInicio = {
  textos: Record<string, string>;
  /** Foto escolhida pelo gestor em cada espaço; sem ela, a foto automática (das peças do catálogo). */
  imagens: Record<string, string>;
  /** Destino escolhido pelo gestor em cada botão ou card; sem ele, o destino padrão (ver `linkPadrao`). */
  links: Record<string, string>;
  /** Seções escondidas da página. */
  ocultas: string[];
};

export const CONTEUDO_INICIO_VAZIO: ConteudoInicio = { textos: {}, imagens: {}, links: {}, ocultas: [] };

export const TEXTOS_INICIO = {
  'banner.selo': 'Nova estação · {modelos} modelos prontos',
  'banner.titulo': 'O básico,',
  'banner.destaque': 'com aconchego.',
  'banner.texto': 'Hering e John John originais. Escolha aqui, finalize no WhatsApp e, em {cidade}, prove em casa antes de pagar.',
  'banner.botao1': 'Ver novidades',
  'banner.botao2': 'Ofertas',
  'banner.feminino': 'Feminino',
  'banner.masculino': 'Masculino',
  'banner.novidades': 'Novidades',
  'banner.feminino.sobre': 'Para ela',
  'banner.masculino.sobre': 'Para ele',
  'banner.novidades.sobre': 'Acabou de chegar',
  'confianca.1.titulo': 'Prove em casa',
  'confianca.1.texto': 'Condicional em {cidade}: pague só o que ficar.',
  'confianca.2.titulo': 'Atendimento humano',
  'confianca.2.texto': 'Uma pessoa da loja cuida do seu pedido no WhatsApp.',
  'confianca.3.titulo': 'Peças originais',
  'confianca.3.texto': 'Hering, Hering Sports, Intimates e John John.',
  'confianca.4.titulo': 'Pronta-entrega',
  'confianca.4.texto': '{frete}',
  'categorias.sobre': 'Comece por aqui',
  'categorias.titulo': 'Compre por categoria',
  'novidades.sobre': 'Acabou de chegar',
  'novidades.titulo': 'Novidades',
  'maisPedidos.sobre': 'As queridinhas',
  'maisPedidos.titulo': 'Mais pedidos',
  'ofertas.imperdivel.sobre': 'Preço de ocasião',
  'ofertas.imperdivel.titulo': 'Imperdível',
  'ofertas.imperdivel.texto': 'Peças selecionadas com o menor preço da loja. Quando acabam, não voltam.',
  'ofertas.promocoes.sobre': 'Por tempo limitado',
  'ofertas.promocoes.titulo': 'Promoções',
  'ofertas.promocoes.texto': 'Modelos com desconto, com o estoque pronto para você.',
  'ofertas.botao': 'Aproveitar',
  'imperdivel.sobre': 'Preço de ocasião',
  'imperdivel.titulo': 'Imperdível',
  'condicional.sobre': 'Condicional em {cidade}',
  'condicional.titulo': 'Prove em casa,',
  'condicional.destaque': 'pague só o que ficar',
  'condicional.texto': 'Escolha as peças, receba em casa e devolva o que não servir. Sem pressa e sem custo para provar.',
  'condicional.botao': 'Montar minha sacola',
  'condicional.ajuda': 'Tirar dúvida no WhatsApp',
  'condicional.1.titulo': 'Monte sua sacola',
  'condicional.1.texto': 'Escolha as peças e os tamanhos no catálogo.',
  'condicional.2.titulo': 'Envie pelo WhatsApp',
  'condicional.2.texto': 'A mensagem vai pronta para quem te atende.',
  'condicional.3.titulo': 'Receba e prove',
  'condicional.3.texto': 'Experimente com calma, no seu tempo.',
  'condicional.4.titulo': 'Pague só o que ficar',
  'condicional.4.texto': 'O resto volta para a loja, sem custo.',
  'promocoes.sobre': 'Por tempo limitado',
  'promocoes.titulo': 'Promoções',
  'precos.sobre': 'Cabe no bolso',
  'precos.titulo': 'Compre por preço',
  'marcas.sobre': 'Originais',
  'marcas.titulo': 'Marcas da loja',
  'contato.sobre': 'De pessoa para pessoa',
  'contato.titulo': 'Ficou com dúvida?',
  'contato.destaque': 'A gente te ajuda.',
  'contato.texto': 'Tamanho, cor, entrega ou condicional: uma pessoa da loja responde você pelo WhatsApp.',
  'contato.botao': 'Chamar no WhatsApp',
  'contato.instagram': 'Seguir no Instagram',
} as const;

export type CampoTexto = keyof typeof TEXTOS_INICIO;

/** Espaços de foto que o gestor pode trocar. */
export const IMAGENS_INICIO = {
  'banner.feminino': 'Foto de Feminino',
  'banner.masculino': 'Foto de Masculino',
  'banner.novidades': 'Foto de Novidades',
} as const;

export type CampoImagem = keyof typeof IMAGENS_INICIO;

/**
 * Destino de fábrica de cada botão e card fixo da página. Vazio: não é link até o gestor escolher um destino (os botões
 * de WhatsApp e Instagram, vazios, levam ao WhatsApp e ao Instagram da loja).
 */
export const LINKS_INICIO: Record<string, string> = {
  'banner.botao1': '/catalogo?ordem=novidades',
  'banner.botao2': '/catalogo?promo=1',
  'banner.feminino': '/catalogo?genero=feminino',
  'banner.masculino': '/catalogo?genero=masculino',
  'banner.novidades': '/catalogo?ordem=novidades',
  'confianca.1': '',
  'confianca.2': '',
  'confianca.3': '',
  'confianca.4': '',
  'categorias.link': '/catalogo',
  'novidades.link': '/catalogo?ordem=novidades',
  'ofertas.imperdivel': '/catalogo?imperdivel=1',
  'ofertas.promocoes': '/catalogo?promo=1&ordem=desconto',
  'imperdivel.link': '/catalogo?imperdivel=1',
  'condicional.botao': '/catalogo',
  'condicional.ajuda': '',
  'promocoes.link': '/catalogo?promo=1&ordem=desconto',
  'contato.botao': '',
  'contato.instagram': '',
};

/** Seções que podem ser escondidas, na ordem da página. */
export const SECOES_INICIO = {
  confianca: 'Vantagens da loja',
  categorias: 'Compre por categoria',
  novidades: 'Novidades',
  ofertas: 'Faixas de ofertas',
  maisPedidos: 'Mais pedidos',
  imperdivel: 'Imperdível',
  promocoes: 'Promoções',
  condicional: 'Prove em casa',
  precos: 'Compre por preço',
  marcas: 'Marcas da loja',
  contato: 'Fale com a gente',
} as const;

export type Secao = keyof typeof SECOES_INICIO;

export const LIMITE_TEXTO = 300;
export const LIMITE_LINK = 500;

export const textoBruto = (c: ConteudoInicio, campo: CampoTexto) => c.textos[campo] ?? TEXTOS_INICIO[campo];

/** Troca {cidade}, {frete} e {parcelas} pelos valores da loja. */
export const preencher = (texto: string, vars: Record<string, string>) => texto.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);

/**
 * Destino padrão de um botão ou card; `null` se o campo não existe. Os cards de categoria, preço e marca saem do
 * catálogo, então o campo traz o próprio filtro (`categoria.camisetas` → /catalogo?categoria=camisetas).
 */
export function linkPadrao(campo: string): string | null {
  if (Object.hasOwn(LINKS_INICIO, campo)) return LINKS_INICIO[campo];
  const m = /^(categoria|preco|marca)\.([\w-]{1,80})$/.exec(campo);
  return m ? `/catalogo?${m[1]}=${m[2]}` : null;
}

/** Destino em uso num botão ou card ('' = sem link). */
export const linkDe = (c: ConteudoInicio, campo: string) => c.links[campo] ?? linkPadrao(campo) ?? '';

/** Aceita caminho da loja (/catalogo), http(s), mailto e tel. Barra invertida e `//` poderiam levar a outro site. */
export function linkValido(v: string): boolean {
  if (!v || v.length > LIMITE_LINK || /[\s\\\p{Cc}]/u.test(v)) return false;
  if (v.startsWith('/')) return !v.startsWith('//');
  if (/^(mailto|tel):./i.test(v)) return true;
  return /^https?:\/\//i.test(v) && URL.canParse(v);
}

/** O que o gestor digitou, pronto para gravar: '' se vazio, `null` se inválido. Completa `site.com` com https://. */
export function limparLink(valor: string): string | null {
  const v = valor.trim();
  if (!v) return '';
  const completo = /^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]\S*)?$/.test(v) ? `https://${v}` : v;
  return linkValido(completo) ? completo : null;
}

/** Junta o que veio do editor com o padrão e guarda só o que é diferente dele (texto vazio volta ao padrão). */
export function normalizarConteudo(c: ConteudoInicio): ConteudoInicio {
  const textos: Record<string, string> = {};
  for (const campo of Object.keys(TEXTOS_INICIO) as CampoTexto[]) {
    const v = c.textos[campo]?.replace(/\s+/g, ' ').trim();
    if (v && v !== TEXTOS_INICIO[campo]) textos[campo] = v.slice(0, LIMITE_TEXTO);
  }
  const imagens: Record<string, string> = {};
  for (const campo of Object.keys(IMAGENS_INICIO)) if (c.imagens[campo]) imagens[campo] = c.imagens[campo];
  const links: Record<string, string> = {};
  for (const [campo, v] of Object.entries(c.links ?? {})) {
    const padrao = linkPadrao(campo);
    if (padrao !== null && linkValido(v) && v !== padrao) links[campo] = v;
  }
  const ocultas = (Object.keys(SECOES_INICIO) as Secao[]).filter(s => c.ocultas.includes(s));
  return { textos, imagens, links, ocultas };
}
