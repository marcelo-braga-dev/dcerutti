import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Box, IconButton } from '@mui/material';
import { ChevronLeft, ChevronRight } from '@mui/icons-material';

/**
 * Área dos quadros (kanban): ocupa a altura que sobra na tela, então a barra de rolagem horizontal fica sempre à vista
 * no rodapé; cada coluna rola por dentro. Setas ‹ › no topo andam uma coluna para os lados.
 */
export function QuadroRolavel({ children, rotulo }: { children: ReactNode; rotulo: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [altura, setAltura] = useState<number | null>(null);
  const [lados, setLados] = useState({ esquerda: false, direita: false });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => {
      // Até o fim da tela, descontando só o espaço de baixo da página (padding do <main>): sem rolagem vertical.
      const topo = el.getBoundingClientRect().top + window.scrollY;
      const main = el.closest('main');
      const embaixo = main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 24;
      setAltura(Math.max(320, Math.floor(window.innerHeight - topo - embaixo - 1)));
      setLados({ esquerda: el.scrollLeft > 4, direita: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    // Aviso ou filtro que aparece em cima muda o topo do quadro: mede de novo.
    if (el.parentElement?.parentElement) obs.observe(el.parentElement.parentElement);
    window.addEventListener('resize', medir);
    el.addEventListener('scroll', medir, { passive: true });
    return () => { obs.disconnect(); window.removeEventListener('resize', medir); el.removeEventListener('scroll', medir); };
  }, []);
  const andar = (lado: 1 | -1) => ref.current?.scrollBy({ left: lado * 300, behavior: 'smooth' });
  const marrom = '#6d402a';
  const seta = (lado: 'left' | 'right') => ({
    position: 'absolute', top: '45%', [lado]: { xs: 4, md: -18 }, zIndex: 3, width: 48, height: 48, bgcolor: marrom, color: '#fff',
    boxShadow: '0 10px 24px -8px rgba(46,37,32,.6)', '&:hover': { bgcolor: '#4f2d1d' },
  }) as const;
  const sombra = (lado: 'left' | 'right') => ({
    position: 'absolute', top: 0, bottom: 28, [lado]: 0, width: 36, pointerEvents: 'none', zIndex: 2,
    background: `linear-gradient(to ${lado === 'left' ? 'right' : 'left'}, rgba(46,37,32,.18), rgba(46,37,32,0))`,
  }) as const;
  return (
    <Box sx={{ position: 'relative' }}>
      {lados.esquerda && <><Box sx={sombra('left')} /><IconButton onClick={() => andar(-1)} aria-label="Ver colunas à esquerda" sx={seta('left')}><ChevronLeft fontSize="large" /></IconButton></>}
      {lados.direita && <><Box sx={sombra('right')} /><IconButton onClick={() => andar(1)} aria-label="Ver colunas à direita" sx={seta('right')}><ChevronRight fontSize="large" /></IconButton></>}
      <Box ref={ref} role="region" aria-label={rotulo} tabIndex={0}
        sx={{
          display: 'flex', gap: 1.5, overflowX: 'scroll', overflowY: 'hidden', alignItems: 'stretch', pb: 1.25, mx: { xs: -2, md: 0 }, px: { xs: 2, md: 0 },
          height: altura ?? 'calc(100dvh - 200px)',
          // Barra de rolagem grossa e na cor da marca, com trilho à vista (Firefox e Chrome/Safari).
          scrollbarWidth: 'auto', scrollbarColor: `${marrom} #eadfd3`,
          '&::-webkit-scrollbar': { height: 16 },
          '&::-webkit-scrollbar-track': { bgcolor: '#eadfd3', borderRadius: 8 },
          '&::-webkit-scrollbar-thumb': { bgcolor: marrom, borderRadius: 8, border: '3px solid #eadfd3' },
          '&::-webkit-scrollbar-thumb:hover': { bgcolor: '#4f2d1d' },
          '& > section': { maxHeight: '100%' },
        }}>
        {children}
      </Box>
    </Box>
  );
}
