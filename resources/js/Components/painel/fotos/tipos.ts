/** Fotos dos produtos (docs/34): o que o FotosController manda. */
export type Candidata = {
  id: number; miniatura: string; grande: string; origem: 'marca' | 'web' | 'envio' | 'site'; origemRotulo: string; fonte: string; motivo: string;
  confianca: number; largura: number; altura: number; titulo: string | null; link: string | null;
};

export type ProdutoRevisao = {
  id: number; referencia: string; nome: string; cor: string | null; marca: string | null; ativo: boolean; estoque: number; tamanhos: string;
  eans: string[]; fotos: string[]; consulta: string; candidatas: Candidata[];
};

export type Resumo = {
  semFoto: number; paraRevisar: number; semSugestao: number;
  web: { disponivel: boolean; nome: string | null; hoje: number; porDia: number };
  busca: { feitos: number; total: number; sugeridas: number; aprovadas: number } | null;
};

/** Nota a partir da qual a sugestão já vem escolhida. */
export const NOTA_ESCOLHIDA = 60;

export const corDaNota = (n: number): 'success' | 'warning' | 'default' => (n >= 90 ? 'success' : n >= NOTA_ESCOLHIDA ? 'warning' : 'default');
