import { useState } from 'react';
import { Avatar, Box, Dialog, IconButton, Typography } from '@mui/material';
import { ChevronLeft, ChevronRight, Close, Person } from '@mui/icons-material';

const TONS = ['#8a5a3c', '#5e6b43', '#3f6b74', '#8a4a5e', '#6b5a86', '#9a6a1f'];

/** A foto que a pessoa usa no WhatsApp; sem foto, as iniciais numa cor só dela. */
export function FotoContato({ nome, foto, lado = 48, ampliar }: { nome: string; foto: string | null; lado?: number; ampliar?: () => void }) {
  const limpo = nome.replace(/[^\p{L}\s]/gu, '').trim();
  const iniciais = limpo.split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? '').join('');
  const cor = TONS[[...nome].reduce((s, l) => s + l.charCodeAt(0), 0) % TONS.length];
  const avatar = (
    <Avatar src={foto ?? undefined} alt="" sx={{ width: lado, height: lado, fontSize: lado * 0.36, fontWeight: 700, color: cor, bgcolor: `color-mix(in srgb, ${cor} 16%, #fffdf9)`, flexShrink: 0 }}>
      {iniciais ? <span aria-hidden>{iniciais}</span> : <Person sx={{ fontSize: lado * 0.55 }} />}
    </Avatar>
  );
  if (!foto || !ampliar) return avatar;
  return <Box component="button" type="button" onClick={ampliar} aria-label={`Ver a foto de ${nome}`} sx={{ p: 0, border: 0, borderRadius: '50%', bgcolor: 'transparent', cursor: 'zoom-in', flexShrink: 0, display: 'block', '&:focus-visible': { outline: 3, outlineColor: 'secondary.main', outlineOffset: 2 } }}>{avatar}</Box>;
}

export type Imagem = { url: string; legenda?: string | null };

/** Fotos da conversa em tela cheia, com setas do teclado para passar de uma para outra. */
export function VerImagem({ imagens, inicio, fechar }: { imagens: Imagem[]; inicio: number; fechar: () => void }) {
  const [i, setI] = useState(Math.max(0, inicio));
  const atual = imagens[i];
  const ir = (passo: number) => setI(n => Math.min(imagens.length - 1, Math.max(0, n + passo)));
  if (!atual) return null;
  const seta = { position: 'absolute', top: '50%', transform: 'translateY(-50%)', color: '#fff', bgcolor: 'rgba(0,0,0,.45)', '&:hover': { bgcolor: 'rgba(0,0,0,.7)' } } as const;
  return (
    <Dialog fullScreen open onClose={fechar} aria-label="Foto" onKeyDown={e => { if (e.key === 'ArrowLeft') ir(-1); if (e.key === 'ArrowRight') ir(1); }} slotProps={{ paper: { sx: { bgcolor: 'rgba(22,17,14,.95)', color: '#fff' } } }}>
      <Box onClick={fechar} sx={{ flex: 1, minHeight: 0, display: 'grid', placeItems: 'center', p: { xs: 1, md: 4 } }}>
        <Box component="img" src={atual.url} alt={atual.legenda ?? 'Foto'} onClick={e => e.stopPropagation()} sx={{ maxWidth: '100%', maxHeight: atual.legenda ? 'calc(100dvh - 130px)' : 'calc(100dvh - 60px)', minWidth: 'min(320px, 80vw)', objectFit: 'contain', borderRadius: 1 }} />
      </Box>
      {atual.legenda && <Typography sx={{ textAlign: 'center', px: 3, pb: 3, whiteSpace: 'pre-wrap', maxHeight: 90, overflowY: 'auto' }}>{atual.legenda}</Typography>}
      <IconButton autoFocus onClick={fechar} aria-label="Fechar" sx={{ ...seta, top: 12, right: 12, transform: 'none' }}><Close /></IconButton>
      {i > 0 && <IconButton onClick={() => ir(-1)} aria-label="Foto anterior" sx={{ ...seta, left: 12 }}><ChevronLeft /></IconButton>}
      {i < imagens.length - 1 && <IconButton onClick={() => ir(1)} aria-label="Próxima foto" sx={{ ...seta, right: 12 }}><ChevronRight /></IconButton>}
    </Dialog>
  );
}
