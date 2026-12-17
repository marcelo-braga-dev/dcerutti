/** Fotos dos produtos (docs/34): o que o FotosController manda. */
export type Candidata = {
  id: number; miniatura: string; grande: string; origem: 'marca' | 'web' | 'envio' | 'site' | 'manual'; origemRotulo: string; fonte: string; motivo: string;
  confianca: number; largura: number; altura: number; titulo: string | null; link: string | null;
};

export type ProdutoRevisao = {
  id: number; referencia: string; nome: string; cor: string | null; marca: string | null; ativo: boolean; estoque: number; tamanhos: string;
  eans: string[]; fotos: string[]; consulta: string; candidatas: Candidata[];
  /** Busca assistida: a busca de imagens já pronta, para achar a foto e colar no cartão. */
  buscas: { rotulo: string; url: string }[];
};

export type Resumo = {
  semFoto: number; paraRevisar: number; semSugestao: number; naLista: number;
  web: { disponivel: boolean; nome: string | null; hoje: number; porDia: number };
  busca: { feitos: number; total: number; sugeridas: number; aprovadas: number } | null;
};

/** Nota a partir da qual a sugestão já vem escolhida. */
export const NOTA_ESCOLHIDA = 60;

export const corDaNota = (n: number): 'success' | 'warning' | 'default' => (n >= 90 ? 'success' : n >= NOTA_ESCOLHIDA ? 'warning' : 'default');

/** O que foi colado ou arrastado: o arquivo da imagem ou o endereço dela. */
export type Colado = { file: File } | { url: string };

/** Tira do que foi colado ou arrastado a imagem: arquivo, endereço (uri-list ou texto) ou o src de um <img> em HTML. */
export function lerColado(d: DataTransfer | null): Colado | null {
  if (!d) return null;
  const file = [...d.files].find(f => f.type.startsWith('image/'));
  if (file) return { file };
  const lista = d.getData('text/uri-list').split('\n').map(l => l.trim()).find(l => l && !l.startsWith('#'));
  const html = d.getData('text/html').match(/<img[^>]+src=["']([^"']+)["']/i)?.[1]?.replace(/&amp;/g, '&');
  const texto = d.getData('text/plain').trim();
  const url = html || lista || texto;
  return url && /^(https?:\/\/|data:image\/)/i.test(url) ? { url } : null;
}
