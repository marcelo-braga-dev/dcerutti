import { useEffect, useRef, useState } from 'react';
import { Box, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { DeleteOutlined, Mic, Send, Stop } from '@mui/icons-material';
import { COR } from '@/lib/cor-numero';
import { postForm } from '@/lib/http';
import { TocarAudio } from './TocarAudio';
import { relogio, semQueda, type Resultado } from './tipos';

const MAXIMO = 300;
const BARRAS = 36;
const BOTAO = { width: 44, height: 44, flexShrink: 0 } as const;
const VERDE = { ...BOTAO, bgcolor: COR.principal, color: '#fff', '&:hover': { bgcolor: COR.escura }, '&.Mui-disabled': { bgcolor: 'action.disabledBackground' } } as const;
type Pronto = { dados: Blob; url: string; chave: string; segundos: number; ondas: number[] };

/** Grava pelo microfone e envia como mensagem de voz, direto ou depois de ouvir. O servidor converte para o formato do WhatsApp. */
export function GravarAudio({ conversaId, parado, aberta, enviou, falhou }: { conversaId: number; parado: boolean; aberta: (sim: boolean) => void; enviou: () => void; falhou: (erro: string | null) => void }) {
  const [segundos, setSegundos] = useState<number | null>(null);
  const [niveis, setNiveis] = useState<number[]>([]);
  const [pronto, setPronto] = useState<Pronto | null>(null);
  const [enviando, setEnviando] = useState(false);
  const gravador = useRef<MediaRecorder | null>(null);
  const aoParar = useRef<'ouvir' | 'enviar' | 'descartar'>('ouvir');
  const picos = useRef<number[]>([]);
  const vivo = useRef(true);
  const url = useRef<string | null>(null);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
      if (gravador.current?.state === 'recording') gravador.current.stop();
      if (url.current) URL.revokeObjectURL(url.current);
    };
  }, []);
  const gravando = segundos !== null;
  // Enquanto há gravação, ela ocupa o lugar do campo de escrever.
  useEffect(() => { aberta(gravando || !!pronto); }, [gravando, pronto]); // eslint-disable-line react-hooks/exhaustive-deps

  const parar = (depois: typeof aoParar.current) => { aoParar.current = depois; if (gravador.current?.state === 'recording') gravador.current.stop(); };
  const comecar = async () => {
    falhou(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { falhou('Este navegador não grava áudio. Use o celular ou anexe um arquivo.'); return; }
    let som: MediaStream;
    try { som = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { falhou('O navegador não liberou o microfone. Permita o uso no cadeado ao lado do endereço.'); return; }
    if (!vivo.current) { som.getTracks().forEach(t => t.stop()); return; }
    const partes: Blob[] = [];
    const g = new MediaRecorder(som);
    const contexto = new AudioContext();
    const medidor = contexto.createAnalyser();
    medidor.fftSize = 4096;
    contexto.createMediaStreamSource(som).connect(medidor);
    const amostra = new Uint8Array(medidor.fftSize);
    const inicio = Date.now();
    picos.current = [];
    const relogioDaGravacao = setInterval(() => {
      medidor.getByteTimeDomainData(amostra);
      picos.current.push(Math.min(100, Math.round(amostra.reduce((m, v) => Math.max(m, Math.abs(v - 128)), 0) * 1.6)));
      setNiveis(picos.current.slice(-BARRAS));
      const s = Math.floor((Date.now() - inicio) / 1000);
      setSegundos(s);
      if (s >= MAXIMO) parar('ouvir');
    }, 100);
    g.ondataavailable = e => { if (e.data.size) partes.push(e.data); };
    g.onstop = () => {
      clearInterval(relogioDaGravacao);
      som.getTracks().forEach(t => t.stop());
      void contexto.close();
      if (!vivo.current) return;
      setSegundos(null);
      if (aoParar.current === 'descartar') return;
      const dados = new Blob(partes, { type: g.mimeType });
      if (!dados.size) { falhou('Nada foi gravado. Tente de novo.'); return; }
      url.current = URL.createObjectURL(dados);
      const passo = Math.max(1, picos.current.length / 40);
      const novo: Pronto = { dados, url: url.current, chave: crypto.randomUUID(), segundos: Math.max(1, Math.round((Date.now() - inicio) / 1000)), ondas: Array.from({ length: 40 }, (_, i) => picos.current[Math.floor(i * passo)] ?? 0) };
      setPronto(novo);
      if (aoParar.current === 'enviar') void enviar(novo);
    };
    aoParar.current = 'ouvir';
    gravador.current = g;
    g.start();
    setNiveis([]);
    setSegundos(0);
  };
  const descartar = () => { if (url.current) URL.revokeObjectURL(url.current); url.current = null; setPronto(null); };
  const enviar = async (a: Pronto) => {
    setEnviando(true); falhou(null);
    const f = new FormData();
    f.append('chave', a.chave);
    f.append('voz', '1');
    f.append('arquivo', a.dados, 'voz');
    const r = await semQueda(postForm<Resultado>(`/painel/conversas/${conversaId}/enviar`, f));
    if (!vivo.current) return;
    setEnviando(false);
    if (r.ok) { descartar(); enviou(); } else falhou(r.erro ?? 'Não foi possível enviar.');
  };

  if (!gravando && !pronto) return <Tooltip title="Gravar áudio" arrow><span><IconButton aria-label="Gravar áudio" disabled={parado} onClick={comecar} sx={VERDE}><Mic /></IconButton></span></Tooltip>;
  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flex: 1, minWidth: 0 }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flex: 1, minWidth: 0, minHeight: 52, pl: 0.5, pr: 1, borderRadius: 2.6, bgcolor: 'background.paper', boxShadow: '0 1px 2px rgba(58,46,39,.12)' }}>
        <Tooltip title="Descartar" arrow><span><IconButton color="error" aria-label="Descartar a gravação" disabled={enviando} onClick={() => (pronto ? descartar() : parar('descartar'))}><DeleteOutlined /></IconButton></span></Tooltip>
        {pronto ? <TocarAudio src={pronto.url} segundos={pronto.segundos} ondas={pronto.ondas} rotulo="sua gravação" /> : (
          <>
            <Box aria-hidden sx={{ width: 11, height: 11, borderRadius: '50%', bgcolor: 'error.main', flexShrink: 0, animation: 'gravando 1.2s ease-in-out infinite', '@keyframes gravando': { '50%': { opacity: 0.25 } }, '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }} />
            <Typography role="status" aria-label="Gravando" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>{relogio(segundos ?? 0)}</Typography>
            <Box aria-hidden sx={{ flex: 1, minWidth: 0, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '2px', overflow: 'hidden' }}>{niveis.map((n, i) => <Box key={i} sx={{ width: 3, flexShrink: 0, height: `${Math.max(10, n)}%`, borderRadius: 9, bgcolor: COR.principal }} />)}</Box>
            <Tooltip title="Parar e ouvir antes" arrow><IconButton aria-label="Parar a gravação" onClick={() => parar('ouvir')}><Stop /></IconButton></Tooltip>
          </>
        )}
      </Stack>
      <Tooltip title="Enviar áudio" arrow><span><IconButton aria-label="Enviar áudio" loading={enviando} disabled={parado} onClick={() => (pronto ? void enviar(pronto) : parar('enviar'))} sx={VERDE}><Send /></IconButton></span></Tooltip>
    </Stack>
  );
}
