import { useEffect, useState } from 'react';
import { Box, Typography } from '@mui/material';
import { brl, descontoPct } from '@/lib/dinheiro';
import { LinkSimples } from './LinkSimples';
import { Trilho } from './Trilho';
import { FotoCheia, TituloSecao } from './Vitrine';

/** Peça vista, guardada só no navegador da cliente (docs/31, L5). */
type Vista = { referencia: string; nome: string; preco: number; precoCheio: number; imagem: string | null };
const CHAVE = 'dcerutti:vistos';
const MAXIMO = 12;
const ler = (): Vista[] => { try { const l = JSON.parse(localStorage.getItem(CHAVE) ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };

/** Registra a peça aberta e mostra as outras vistas há pouco (a atual fica de fora). */
export function VistosRecentemente({ atual }: { atual: Vista }) {
  const [vistos, setVistos] = useState<Vista[]>([]);
  useEffect(() => {
    const anteriores = ler().filter(v => v.referencia !== atual.referencia);
    setVistos(anteriores);
    try { localStorage.setItem(CHAVE, JSON.stringify([atual, ...anteriores].slice(0, MAXIMO))); } catch { /* sem armazenamento */ }
  }, [atual.referencia]); // eslint-disable-line react-hooks/exhaustive-deps
  if (vistos.length < 2) return null;
  return (
    <Box component="section" sx={{ minWidth: 0 }}>
      <Trilho rotulo="Vistos recentemente" larguras={{ xs: '40%', sm: '26%', md: '19%', lg: '14.5%' }} espaco={{ xs: 10, sm: 14, lg: 16 }}
        cabecalho={setas => <TituloSecao titulo="Vistos recentemente" sobre="Para não perder de vista" setas={setas} />}
        itens={vistos.map(v => {
          const desconto = descontoPct(v.preco, v.precoCheio);
          return {
            chave: v.referencia,
            no: (
              <LinkSimples href={`/produto/${encodeURIComponent(v.referencia)}`} sx={{ display: 'block', textDecoration: 'none', color: 'inherit', '&:hover img': { transform: 'scale(1.04)' } }}>
                <Box sx={{ position: 'relative', aspectRatio: '3 / 4', borderRadius: 3, overflow: 'hidden', bgcolor: 'marca.bege', '& img': { transition: 'transform .6s' } }}><FotoCheia src={v.imagem} sizes="160px" /></Box>
                <Typography sx={{ mt: 1, fontSize: 13, lineHeight: 1.3, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{v.nome}</Typography>
                <Typography sx={{ fontSize: 13, fontWeight: 800, color: desconto > 0 ? 'imperdivel.main' : 'marca.marrom-950' }}>{brl(v.preco)}</Typography>
              </LinkSimples>
            ),
          };
        })} />
    </Box>
  );
}
