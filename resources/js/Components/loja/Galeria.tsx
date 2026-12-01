import { useEffect, useState, type MouseEvent } from 'react';
import { Box, Dialog, IconButton, Stack, Typography } from '@mui/material';
import { ArrowBackIosNew, ArrowForwardIos, Close, PlayArrow, ZoomIn } from '@mui/icons-material';
import { FotoCheia } from '@/Components/loja/Vitrine';
import { useTrilho } from './Trilho';

type Video = { url: string; capa: string | null };
type Item = { tipo: 'foto' | 'video'; src: string; capa: string | null };

/** Foto com zoom que segue o mouse (computador). */
function FotoComZoom({ src, alt, primeira }: { src: string; alt: string; primeira: boolean }) {
  const [origem, setOrigem] = useState<string | null>(null);
  const mover = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setOrigem(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
  };
  return (
    <Box onMouseMove={mover} onMouseLeave={() => setOrigem(null)} sx={{ position: 'absolute', inset: 0, overflow: 'hidden', cursor: { lg: 'zoom-in' } }}>
      <FotoCheia src={src} alt={alt} prioridade={primeira} sizes="(min-width: 1200px) 50vw, 100vw"
        sx={{ transition: origem ? 'transform .15s ease-out' : 'transform .45s cubic-bezier(.2,.8,.2,1)', transform: { lg: origem ? 'scale(1.9)' : 'none' }, transformOrigin: origem ?? 'center', ...(primeira ? { viewTransitionName: 'foto-peca' } : {}) }} />
    </Box>
  );
}

const midia = (i: Item, nome: string, inteira: boolean, primeira: boolean) => (i.tipo === 'video'
  ? <Box component="video" src={i.src} poster={i.capa ?? undefined} controls playsInline muted loop sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: inteira ? 'contain' : 'cover', bgcolor: '#000' }} />
  : inteira ? <FotoCheia src={i.src} alt={nome} sizes="100vw" sx={{ objectFit: 'contain' }} /> : <FotoComZoom src={i.src} alt={nome} primeira={primeira} />);

const seta = { position: 'absolute', top: '50%', transform: 'translateY(-50%)', zIndex: 2, width: 44, height: 44, bgcolor: 'rgba(255,253,249,.9)', backdropFilter: 'blur(8px)', color: 'marca.marrom-950', boxShadow: '0 8px 20px -10px rgba(46,37,32,.5)', '&:hover': { bgcolor: 'background.paper' }, '&.Mui-disabled': { opacity: 0 } } as const;

/**
 * Fotos e vídeos da peça (docs/30): carrossel com arraste em todas as telas, miniaturas no computador, bolinhas no
 * celular, zoom ao passar o mouse e tela cheia ao tocar. A primeira foto recebe a que "voa" do cartão do catálogo.
 */
export function Galeria({ imagens, videos, nome }: { imagens: string[]; videos: Video[]; nome: string }) {
  const itens: Item[] = [...imagens.map(src => ({ tipo: 'foto' as const, src, capa: src })), ...videos.map(v => ({ tipo: 'video' as const, src: v.url, capa: v.capa }))];
  const t = useTrilho({ align: 'center', containScroll: false, loop: false });
  const [cheia, setCheia] = useState<number | null>(null);
  if (!itens.length) return <Box sx={{ position: 'relative', aspectRatio: '3 / 4', borderRadius: 5, overflow: 'hidden' }}><FotoCheia src={null} /></Box>;
  const atual = t.indice;
  const ir = (n: number) => t.ir(n);
  const varias = itens.length > 1;

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { lg: varias ? '88px 1fr' : '1fr' }, gap: 1.5, minWidth: 0, alignItems: 'start' }}>
      {varias && (
        <Stack spacing={1} sx={{ display: { xs: 'none', lg: 'flex' }, position: 'sticky', top: 96, maxHeight: '80vh', overflowY: 'auto', scrollbarWidth: 'none' }}>
          {itens.map((i, n) => (
            <Box key={i.src} component="button" type="button" onClick={() => ir(n)} aria-label={`Ver ${i.tipo === 'video' ? 'vídeo' : 'foto'} ${n + 1}`} aria-current={n === atual}
              sx={{ position: 'relative', p: 0, border: 0, cursor: 'pointer', aspectRatio: '3 / 4', borderRadius: 3, overflow: 'hidden', bgcolor: 'marca.bege', flexShrink: 0, opacity: n === atual ? 1 : 0.6, outline: n === atual ? '2px solid' : '2px solid transparent', outlineColor: n === atual ? 'marca.marrom-950' : 'transparent', outlineOffset: 2, transition: 'opacity .25s, outline-color .25s', '&:hover': { opacity: 1 } }}>
              <FotoCheia src={i.capa} sizes="88px" />
              {i.tipo === 'video' && <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: '#fff', bgcolor: 'rgba(0,0,0,.25)' }}><PlayArrow /></Box>}
            </Box>
          ))}
        </Stack>
      )}
      <Box sx={{ position: 'relative', minWidth: 0 }}>
        <Box ref={t.ref} sx={{ overflow: 'hidden', borderRadius: { xs: 4, sm: 5 }, mx: { xs: 'calc(var(--loja-margem) * -1)', sm: 0 }, bgcolor: 'marca.bege' }}>
          <Box sx={{ display: 'flex', touchAction: 'pan-y pinch-zoom' }}>
            {itens.map((i, n) => (
              <Box key={i.src} onClick={() => i.tipo === 'foto' && setCheia(n)} sx={{ position: 'relative', flex: '0 0 100%', minWidth: 0, aspectRatio: '3 / 4' }} role="group" aria-roledescription="foto" aria-label={`${n + 1} de ${itens.length}`}>
                {midia(i, nome, false, n === 0)}
              </Box>
            ))}
          </Box>
        </Box>
        {varias && (
          <>
            <IconButton onClick={t.anterior} disabled={!t.podeVoltar} aria-label="Foto anterior" sx={{ ...seta, left: 14, display: { xs: 'none', lg: 'inline-flex' } }}><ArrowBackIosNew sx={{ fontSize: 16 }} /></IconButton>
            <IconButton onClick={t.proximo} disabled={!t.podeAvancar} aria-label="Próxima foto" sx={{ ...seta, right: 14, display: { xs: 'none', lg: 'inline-flex' } }}><ArrowForwardIos sx={{ fontSize: 16 }} /></IconButton>
            <Box sx={{ position: 'absolute', left: 14, bottom: 14, display: { xs: 'none', lg: 'flex' }, alignItems: 'center', gap: 0.75, px: 1.5, height: 32, borderRadius: 2, bgcolor: 'rgba(46,37,32,.72)', backdropFilter: 'blur(8px)', color: 'marca.creme', fontSize: 12, fontWeight: 600, pointerEvents: 'none' }}>
              <ZoomIn sx={{ fontSize: 16 }} />{atual + 1} / {itens.length} · passe o mouse para ampliar
            </Box>
          </>
        )}
        {varias && (
          <Stack direction="row" sx={{ display: { lg: 'none' }, justifyContent: 'center', mt: 1 }}>
            {itens.map((i, n) => (
              <Box key={i.src} component="button" type="button" onClick={() => ir(n)} aria-label={`${i.tipo === 'video' ? 'Vídeo' : 'Foto'} ${n + 1}`} aria-current={n === atual}
                sx={{ p: 0.75, border: 0, bgcolor: 'transparent', cursor: 'pointer', display: 'grid', placeItems: 'center' }}>
                <Box component="span" sx={{ width: n === atual ? 22 : 6, height: 6, borderRadius: 2, bgcolor: n === atual ? 'marca.marrom-950' : 'marca.borda-forte', transition: 'all .3s cubic-bezier(.2,.8,.2,1)' }} />
              </Box>
            ))}
          </Stack>
        )}
      </Box>
      <TelaCheia itens={itens} nome={nome} inicio={cheia} fechar={() => setCheia(null)} />
    </Box>
  );
}

/** Tela cheia: arrasta entre as fotos, setas e Esc. */
function TelaCheia({ itens, nome, inicio, fechar }: { itens: Item[]; nome: string; inicio: number | null; fechar: () => void }) {
  const t = useTrilho({ align: 'center', containScroll: false, startIndex: inicio ?? 0 });
  useEffect(() => { if (inicio != null) t.api?.scrollTo(inicio, true); }, [inicio, t.api]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Dialog fullScreen open={inicio != null} onClose={fechar} aria-label={`Fotos de ${nome}`} slotProps={{ paper: { sx: { bgcolor: '#111' } } }}>
      <IconButton onClick={fechar} aria-label="Fechar" sx={{ position: 'absolute', right: 12, top: 12, zIndex: 3, color: '#fff', bgcolor: 'rgba(255,255,255,.12)' }}><Close /></IconButton>
      <Typography sx={{ position: 'absolute', left: 16, top: 20, zIndex: 3, color: 'rgba(255,255,255,.8)', fontSize: 14 }}>{t.indice + 1} / {itens.length}</Typography>
      <Box ref={t.ref} sx={{ overflow: 'hidden', height: '100%' }}>
        <Box sx={{ display: 'flex', height: '100%' }}>
          {itens.map((i, n) => <Box key={i.src} sx={{ position: 'relative', flex: '0 0 100%', minWidth: 0, height: '100%' }}>{midia(i, nome, true, n === 0 && false)}</Box>)}
        </Box>
      </Box>
      {itens.length > 1 && (
        <>
          <IconButton onClick={t.anterior} disabled={!t.podeVoltar} aria-label="Foto anterior" sx={{ ...seta, left: 16 }}><ArrowBackIosNew sx={{ fontSize: 16 }} /></IconButton>
          <IconButton onClick={t.proximo} disabled={!t.podeAvancar} aria-label="Próxima foto" sx={{ ...seta, right: 16 }}><ArrowForwardIos sx={{ fontSize: 16 }} /></IconButton>
        </>
      )}
    </Dialog>
  );
}
