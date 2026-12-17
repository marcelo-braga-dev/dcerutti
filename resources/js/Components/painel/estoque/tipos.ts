/** Importação da planilha de estoque (docs/25): o que o servidor manda para a prévia e para o histórico. */
export type Modo = 'atualizacao' | 'fornecedores' | 'completa' | 'cadastro';
export type Regras = Record<string, { marca: string; ignorar: boolean }>;
export type Opcoes = { estoque: boolean; precos: boolean; novos: boolean; custos: boolean; marcas: boolean; vendas?: boolean };
/** Chave da marca na planilha → nome no site (em branco: sem marca). */
export type Marcas = Record<string, string>;
export type MarcaDaPlanilha = { chave: string; nome: string; marca: string | null; situacao: 'escolhida' | 'guardada' | 'sem' | 'igual' | 'site' | 'parecida' | 'nova'; linhas: number; fornecedores: string[] };

export type Contagens = {
  produtosNovos: number; variantesNovas: number; estoqueAlterado: number; precosAlterados: number; desativados: number; reativados: number; ignoradas: number; avisos: number;
  zerados?: number; pecasZeradas?: number; tamanhosNovos?: number; custos?: number; marcasTrocadas?: number; vendasDescontadas?: number;
};
export type Totais = { pecasPlanilha: number; valorPlanilha: number; pecasSiteAntes: number; pecasSiteDepois: number };
type Peca = { referencia: string; nome: string };

/** Nas importações de antes dos modos faltam os campos opcionais. */
export type Resumo = {
  modo?: Modo; opcoes?: Opcoes; assinatura?: string; sai?: boolean; exige?: ('sai' | 'antiga')[]; alertas?: { tipo: 'repetida' | 'antiga' | 'sem-data'; texto: string }[]; cobertura?: { pecas: number; naPlanilha: number; produtosFora: number; pecasFora: number };
  linhas: number; totais: Totais; contagens: Contagens; marcasNovas: string[]; categoriasNovas: string[];
  fornecedores: { nome: string; marca: string; ignorar: boolean; novo: boolean; skus: number; pecas: number }[];
  produtosNovos: (Peca & { marca: string; categoria: string; genero: string; preco: number; tamanhos: string; pecas: number })[];
  tamanhosNovos?: { nome: string; tamanho: string; estoque: number; codigo: string }[];
  estoque: { nome: string; tamanho: string; de: number; para: number }[];
  zerados?: { nome: string; tamanho: string; de: number }[];
  precos: (Peca & { preco: number | null; precoCheio: number | null; antes?: [number, number] })[];
  desativados: Peca[]; reativados: Peca[]; marcas?: MarcaDaPlanilha[];
  custos?: (Peca & { de: number | null; para: number })[]; marcasTrocadas?: (Peca & { de: string; para: string })[];
  vendasDescontadas?: { nome: string; tamanho: string; planilha: number; vendidas: number; para: number }[];
  ignoradas: { linha: number; codigo: string; descricao: string; motivo: string }[]; avisos: string[];
};

export type Importacao = {
  id: string; nomeOriginal: string; modo: Modo; situacao: 'rascunho' | 'gravando' | 'concluida' | 'falhou'; erro: string | null; criadoEm: string; geradaEm: string | null; usuario: string | null;
  desfeitaEm: string | null; desfeitaPor: string | null; podeDesfazer: boolean; podeVer: boolean; temArquivo: boolean;
};

export const MODOS: Record<Modo, { titulo: string; curto: string; para: string; fora: string }> = {
  atualizacao: { titulo: 'Atualizar peças', curto: 'Atualização', para: 'A planilha traz só algumas peças.', fora: 'O que não está nela fica como está. Nada é desativado.' },
  fornecedores: { titulo: 'Corrigir fornecedores', curto: 'Fornecedores', para: 'A planilha traz todo o estoque dos fornecedores que estão nela.', fora: 'As peças desses fornecedores que faltarem são zeradas e desativadas.' },
  completa: { titulo: 'Corrigir o estoque inteiro', curto: 'Estoque inteiro', para: 'A planilha traz todo o estoque da loja.', fora: 'Toda peça que faltar nela é zerada e desativada.' },
  cadastro: { titulo: 'Custos e marcas', curto: 'Custos e marcas', para: 'Relatório por referência, com marca e custo, sem o código de cada tamanho.', fora: 'O estoque não muda.' },
};
/** O relatório por referência é reconhecido sozinho: não é uma escolha. */
export const MODOS_DE_ESTOQUE = ['atualizacao', 'fornecedores', 'completa'] as const;

export const numero = (v: number) => v.toLocaleString('pt-BR');
