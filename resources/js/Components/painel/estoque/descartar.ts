import { confirmar } from '@/lib/confirmar';
import { postForm } from '@/lib/http';
import type { Importacao } from './tipos';

type Resposta = { ok: true } | { ok: false; erro: string };

/** Pergunta e apaga uma planilha ainda não importada. Null se a pessoa desistiu. */
export async function descartarImportacao(h: Pick<Importacao, 'id' | 'nomeOriginal'>): Promise<Resposta | null> {
  if (!(await confirmar({ titulo: `Descartar "${h.nomeOriginal}"?`, acao: 'Descartar planilha', perigo: true, texto: 'A planilha enviada e as escolhas feitas nela são apagadas. O site não muda.' }))) return null;
  const dados = new FormData();
  dados.set('_method', 'DELETE');
  return postForm<Resposta>(`/painel/produtos/importar/${h.id}`, dados).catch((): Resposta => ({ ok: false, erro: 'Sem conexão. Tente de novo.' }));
}
