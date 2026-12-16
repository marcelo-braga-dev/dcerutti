import { useEffect, useRef, useState } from 'react';
import { Box, IconButton, Stack } from '@mui/material';
import { Pause, PlayArrow } from '@mui/icons-material';
import { COR } from '@/lib/cor-numero';
import { relogio } from './tipos';

const VELOCIDADES = [1, 1.5, 2];
const LISO = Array.from({ length: 40 }, () => 18);
let tocando: HTMLAudioElement | null = null;

/** Player de áudio com o desenho do som. Um toca por vez, e a velocidade escolhida vale para os próximos. */
export function TocarAudio({ src, segundos, ondas, rotulo = 'Áudio' }: { src: string; segundos: number | null; ondas: number[] | null; rotulo?: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [ativo, setAtivo] = useState(false);
  const [agora, setAgora] = useState(0);
  const [total, setTotal] = useState(segundos ?? 0);
  const [velocidade, setVelocidade] = useState(1);
  const [falhou, setFalhou] = useState(false);
  const barras = ondas?.length ? ondas : LISO;
  useEffect(() => { const a = audio.current; return () => { a?.pause(); if (tocando === a) tocando = null; }; }, []);
  // O navegador avisa a posição só quatro vezes por segundo: aqui ela anda junto com o som.
  useEffect(() => {
    if (!ativo) return;
    let q = requestAnimationFrame(function passo() { setAgora(audio.current?.currentTime ?? 0); q = requestAnimationFrame(passo); });
    return () => cancelAnimationFrame(q);
  }, [ativo]);
  const alternar = () => {
    const a = audio.current;
    if (!a) return;
    if (!a.paused) { a.pause(); return; }
    if (tocando !== a) tocando?.pause();
    tocando = a;
    a.playbackRate = velocidade;
    a.play().catch(() => setFalhou(true));
  };
  const parte = total ? Math.min(1, agora / total) : 0;
  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 1, width: 280, maxWidth: '100%', flex: '1 1 auto' }}>
      <audio ref={audio} src={src} preload={segundos ? 'none' : 'metadata'} onPlay={() => setAtivo(true)} onPause={() => setAtivo(false)} onEnded={() => { setAtivo(false); setAgora(0); }} onError={() => setFalhou(true)}
        onLoadedMetadata={e => { if (Number.isFinite(e.currentTarget.duration)) setTotal(e.currentTarget.duration); }} />
      <IconButton onClick={alternar} disabled={falhou} aria-label={ativo ? `Pausar: ${rotulo}` : `Ouvir: ${rotulo}`} sx={{ width: 40, height: 40, flexShrink: 0, bgcolor: COR.principal, color: '#fff', '&:hover': { bgcolor: COR.escura } }}>{ativo ? <Pause /> : <PlayArrow />}</IconButton>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ position: 'relative', height: 30, display: 'flex', alignItems: 'center', gap: '2px', '&:focus-within': { outline: 2, outlineColor: 'secondary.main', borderRadius: 0.5 } }}>
          {barras.map((h, i) => <Box key={i} aria-hidden sx={{ flex: 1, minWidth: 0, height: `${Math.max(10, h)}%`, borderRadius: 9, bgcolor: (i + 0.5) / barras.length <= parte ? COR.principal : 'rgba(58,46,39,.28)' }} />)}
          <Box component="input" type="range" min={0} max={total || 1} step={0.1} value={agora} aria-label={`Posição: ${rotulo}`} aria-valuetext={`${relogio(agora)} de ${relogio(total)}`}
            onChange={e => { const t = Number(e.target.value); setAgora(t); if (audio.current) audio.current.currentTime = t; }} sx={{ position: 'absolute', inset: 0, width: '100%', m: 0, opacity: 0, cursor: 'pointer' }} />
        </Box>
        <Box sx={{ fontSize: 12, color: falhou ? 'error.main' : 'text.secondary', fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>{falhou ? 'Não foi possível tocar.' : relogio(ativo || agora ? agora : total)}</Box>
      </Box>
      <Box component="button" type="button" aria-label={`Velocidade: ${String(velocidade).replace('.', ',')} vezes`} onClick={() => { const v = VELOCIDADES[(VELOCIDADES.indexOf(velocidade) + 1) % VELOCIDADES.length]; setVelocidade(v); if (audio.current) audio.current.playbackRate = v; }}
        sx={{ border: 0, borderRadius: 9, px: 1, minWidth: 40, height: 26, bgcolor: 'rgba(58,46,39,.1)', color: 'text.primary', font: 'inherit', fontSize: 12, fontWeight: 700, cursor: 'pointer', flexShrink: 0, '&:hover': { bgcolor: 'rgba(58,46,39,.18)' } }}>{String(velocidade).replace('.', ',')}×</Box>
    </Stack>
  );
}
