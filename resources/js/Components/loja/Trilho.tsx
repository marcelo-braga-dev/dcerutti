import { useCallback, useEffect, useState, type ReactNode } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import { Box, IconButton, Stack } from '@mui/material';
import { ArrowBackIosNew, ArrowForwardIos } from '@mui/icons-material';

type Larguras = { xs?: string; sm?: string; md?: string; lg?: string; xl?: string };

/** Setas redondas do trilho (o mesmo visual em todo lugar). */
export function SetasTrilho({ anterior, proximo, podeVoltar, podeAvancar, rotulo, claro = false }: { anterior: () => void; proximo: () => void; podeVoltar: boolean; podeAvancar: boolean; rotulo: string; claro?: boolean }) {
  const estilo = {
    width: 44, height: 44, border: 1, borderColor: claro ? 'rgba(246,242,236,.3)' : 'marca.borda-forte', color: claro ? 'marca.creme' : 'marca.marrom-950', transition: 'all .25s',
    '&:hover': { bgcolor: claro ? 'marca.creme' : 'marca.marrom-950', color: claro ? 'marca.marrom-950' : 'marca.creme', borderColor: 'transparent' },
    '&.Mui-disabled': { opacity: 0.35, color: claro ? 'marca.creme' : 'marca.marrom-950' },
  } as const;
  return (
    <Stack direction="row" spacing={1} sx={{ display: { xs: 'none', md: 'flex' } }}>
      <IconButton onClick={anterior} disabled={!podeVoltar} aria-label={`${rotulo}: anteriores`} sx={estilo}><ArrowBackIosNew sx={{ fontSize: 16 }} /></IconButton>
      <IconButton onClick={proximo} disabled={!podeAvancar} aria-label={`${rotulo}: próximos`} sx={estilo}><ArrowForwardIos sx={{ fontSize: 16 }} /></IconButton>
    </Stack>
  );
}

/** Estado do Embla que as setas e a barra precisam. */
export function useTrilho(opcoes: Parameters<typeof useEmblaCarousel>[0] = {}, plugins: Parameters<typeof useEmblaCarousel>[1] = []) {
  const [ref, api] = useEmblaCarousel({ align: 'start', containScroll: 'trimSnaps', dragFree: false, ...opcoes }, plugins);
  const [estado, setEstado] = useState({ podeVoltar: false, podeAvancar: false, progresso: 0, indice: 0, total: 0 });
  const atualizar = useCallback(() => {
    if (!api) return;
    setEstado({ podeVoltar: api.canScrollPrev(), podeAvancar: api.canScrollNext(), progresso: Math.max(0, Math.min(1, api.scrollProgress())), indice: api.selectedScrollSnap(), total: api.scrollSnapList().length });
  }, [api]);
  useEffect(() => {
    if (!api) return;
    atualizar();
    api.on('select', atualizar).on('reInit', atualizar).on('scroll', atualizar);
    return () => { api.off('select', atualizar).off('reInit', atualizar).off('scroll', atualizar); };
  }, [api, atualizar]);
  return { ref, api, ...estado, anterior: () => api?.scrollPrev(), proximo: () => api?.scrollNext(), ir: (i: number) => api?.scrollTo(i) };
}

/**
 * Trilho horizontal (Embla): arrasta no toque e no mouse, setas no computador e barra de progresso. Cada filho é um slide
 * com a largura de `larguras`. `cabecalho` recebe as setas para pôr ao lado do título da seção.
 */
export function Trilho({ itens, rotulo, larguras = { xs: '72%', sm: '42%', md: '31%', lg: '23.5%' }, espaco = { xs: 12, sm: 16, lg: 24 }, cabecalho, sangrar = true }: {
  itens: { chave: string | number; no: ReactNode }[]; rotulo: string; larguras?: Larguras; espaco?: { xs: number; sm?: number; lg?: number }; cabecalho?: (setas: ReactNode) => ReactNode; sangrar?: boolean;
}) {
  const t = useTrilho();
  const setas = <SetasTrilho anterior={t.anterior} proximo={t.proximo} podeVoltar={t.podeVoltar} podeAvancar={t.podeAvancar} rotulo={rotulo} />;
  const gap = (n?: number) => (n == null ? undefined : `${n}px`);
  return (
    <Box role="region" aria-roledescription="carrossel" aria-label={rotulo} sx={{ minWidth: 0 }}>
      {cabecalho ? cabecalho(setas) : <Stack direction="row" sx={{ justifyContent: 'flex-end', mb: 2 }}>{setas}</Stack>}
      <Box ref={t.ref} sx={{ overflow: 'hidden', ...(sangrar ? { mx: { xs: 'calc(var(--loja-margem) * -1)', lg: 0 }, px: { xs: 'var(--loja-margem)', lg: 0 } } : {}) }}>
        <Box sx={{ display: 'flex', touchAction: 'pan-y pinch-zoom', ml: { xs: `-${espaco.xs}px`, sm: gap(espaco.sm && -espaco.sm), lg: gap(espaco.lg && -espaco.lg) } }}>
          {itens.map(i => (
            <Box key={i.chave} sx={{ flex: '0 0 auto', minWidth: 0, width: larguras, pl: { xs: gap(espaco.xs), sm: gap(espaco.sm), lg: gap(espaco.lg) } }}>{i.no}</Box>
          ))}
        </Box>
      </Box>
      {t.total > 1 && (
        <Box aria-hidden sx={{ mt: 3, mx: 'auto', width: { xs: 120, sm: 200 }, height: 3, borderRadius: 2.5, bgcolor: 'marca.borda', overflow: 'hidden' }}>
          <Box sx={{ height: '100%', width: `${Math.max(12, t.progresso * 100)}%`, bgcolor: 'marca.marrom-950', borderRadius: 2.5, transition: 'width .2s' }} />
        </Box>
      )}
    </Box>
  );
}
