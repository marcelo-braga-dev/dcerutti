import { useCallback, useEffect, useRef, useState } from 'react';
import type { DescontoGeral } from '@/lib/caixa';

export type ItemVenda = { varianteId: number; quantidade: number; precoCombinado: number | null };
export type ClienteCaixa = { id: string; nome: string; telefone: string; vendedor: string };
export type Autorizacao = { token: string; gestor: string; ate: number; expira: number };

export type Venda = {
  id: string;
  criadaEm: number;
  itens: ItemVenda[];
  geral: DescontoGeral;
  cliente: ClienteCaixa | null;
  vendedorId: string;
  codigoCupom: string;
  autorizacao: Autorizacao | null;
};

export const MAX_ESPERA = 5;

const novoId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
const vazia = (vendedorId = ''): Venda => ({ id: novoId(), criadaEm: Date.now(), itens: [], geral: null, cliente: null, vendedorId, codigoCupom: '', autorizacao: null });

/**
 * Estado do caixa (docs/32): a venda atual e as vendas em espera (até MAX_ESPERA), guardadas no navegador de quem está
 * logado — recarregar a página não perde nada. Lê também a venda guardada pela versão anterior do caixa.
 */
export function useVenda(usuarioId: string | undefined) {
  const chave = `dcerutti-caixa2:${usuarioId}`;
  const [atual, setAtual] = useState<Venda>(() => vazia());
  const [espera, setEspera] = useState<Venda[]>([]);
  const carregado = useRef(false);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(chave) ?? 'null');
      if (s?.atual) {
        setAtual({ ...vazia(), ...s.atual, autorizacao: s.atual.autorizacao?.expira > Date.now() ? s.atual.autorizacao : null });
        setEspera(Array.isArray(s.espera) ? s.espera.slice(0, MAX_ESPERA) : []);
      } else {
        const antiga = JSON.parse(localStorage.getItem(`dcerutti-caixa:${usuarioId}`) ?? 'null');
        if (antiga && Array.isArray(antiga.itens)) {
          setAtual({ ...vazia(antiga.vendedorId ?? ''), itens: antiga.itens, geral: antiga.geral ?? null, cliente: antiga.cliente ?? null, codigoCupom: antiga.codigoCupom ?? '' });
          localStorage.removeItem(`dcerutti-caixa:${usuarioId}`);
        }
      }
    } catch { /* sem armazenamento */ }
    carregado.current = true;
  }, [chave, usuarioId]);

  useEffect(() => {
    if (!carregado.current) return;
    try { localStorage.setItem(chave, JSON.stringify({ atual, espera })); } catch { /* sem armazenamento */ }
  }, [chave, atual, espera]);

  const mudar = useCallback((m: Partial<Venda> | ((v: Venda) => Partial<Venda>)) => setAtual(v => ({ ...v, ...(typeof m === 'function' ? m(v) : m) })), []);

  // Espelho da venda atual para decidir na hora (duas leituras seguidas do leitor chegam antes do próximo render).
  const espelho = useRef(atual);
  espelho.current = atual;
  const adicionar = useCallback((varianteId: number, disponivel: number): boolean => {
    const v = espelho.current;
    const ja = v.itens.find(i => i.varianteId === varianteId);
    if ((ja?.quantidade ?? 0) >= disponivel) return false;
    const nova = { ...v, itens: ja ? v.itens.map(i => (i.varianteId === varianteId ? { ...i, quantidade: i.quantidade + 1 } : i)) : [...v.itens, { varianteId, quantidade: 1, precoCombinado: null }] };
    espelho.current = nova;
    setAtual(nova);
    return true;
  }, []);

  const alterar = useCallback((varianteId: number, delta: number, disponivel: number) => setAtual(v => ({
    ...v,
    itens: v.itens.flatMap(i => {
      if (i.varianteId !== varianteId) return [i];
      const q = Math.min(disponivel, i.quantidade + delta);
      return q > 0 ? [{ ...i, quantidade: q }] : [];
    }),
  })), []);

  const remover = useCallback((varianteId: number) => setAtual(v => ({ ...v, itens: v.itens.filter(i => i.varianteId !== varianteId) })), []);
  const definirPreco = useCallback((varianteId: number, preco: number | null) => setAtual(v => ({ ...v, itens: v.itens.map(i => (i.varianteId === varianteId ? { ...i, precoCombinado: preco } : i)) })), []);
  const limpar = useCallback(() => setAtual(v => vazia(v.vendedorId)), []);

  /** Guarda a venda atual e começa outra. Devolve false se já há MAX_ESPERA guardadas ou se a atual está vazia. */
  const guardar = useCallback((): boolean => {
    if (!atual.itens.length || espera.length >= MAX_ESPERA) return false;
    setEspera(e => [{ ...atual, autorizacao: null }, ...e]);
    setAtual(vazia(atual.vendedorId));
    return true;
  }, [atual, espera.length]);

  /** Retoma uma venda em espera; a atual (se tem peças) vai para a espera no lugar dela. */
  const retomar = useCallback((id: string) => {
    const alvo = espera.find(v => v.id === id);
    if (!alvo) return;
    setEspera(e => [...(atual.itens.length ? [{ ...atual, autorizacao: null }] : []), ...e.filter(v => v.id !== id)]);
    setAtual({ ...alvo, criadaEm: alvo.criadaEm });
  }, [atual, espera]);

  const descartar = useCallback((id: string) => setEspera(e => e.filter(v => v.id !== id)), []);

  return { atual, espera, mudar, adicionar, alterar, remover, definirPreco, limpar, guardar, retomar, descartar };
}

export { novoId };
