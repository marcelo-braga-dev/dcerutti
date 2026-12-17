import { confirmar } from '@/lib/confirmar';
import { postJson } from '@/lib/http';
import { plural } from '@/lib/pedido';
import type { Importacao } from './tipos';

type Resposta = { ok: true; estoques: number; produtos: number; custos: number; mantidos: number; desativados: number } | { ok: false; erro: string };

/** Pergunta e desfaz. Devolve o texto do que aconteceu, ou null se a pessoa desistiu. */
export async function desfazerImportacao(h: Pick<Importacao, 'id' | 'nomeOriginal'>): Promise<{ ok: boolean; texto: string } | null> {
  const sim = await confirmar({
    titulo: `Desfazer a importação de "${h.nomeOriginal}"?`, acao: 'Desfazer importação', perigo: true,
    texto: 'O estoque, os preços, os custos, as marcas e a situação das peças voltam a ser os de antes dela. As vendas feitas depois são mantidas.\n\nO que alguém já mudou à mão no preço, no custo, na marca ou na situação fica como está. As peças que ela criou ficam desativadas, sem o estoque que ganharam.',
  });
  if (!sim) return null;
  const r = await postJson<Resposta>(`/painel/produtos/importar/${h.id}/desfazer`, {}).catch((): Resposta => ({ ok: false, erro: 'Sem conexão. Tente de novo.' }));
  if (!r.ok) return { ok: false, texto: r.erro };
  return { ok: true, texto: `Importação desfeita: ${plural(r.estoques, 'estoque voltou', 'estoques voltaram')} e ${plural(r.produtos, 'produto voltou', 'produtos voltaram')} ao que eram${r.custos ? `, e ${plural(r.custos, 'custo também', 'custos também')}` : ''}.${r.mantidos ? ` ${plural(r.mantidos, 'dado mudado depois ficou', 'dados mudados depois ficaram')} como está.` : ''}` };
}
