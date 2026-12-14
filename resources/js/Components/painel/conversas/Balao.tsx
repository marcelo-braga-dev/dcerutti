import type { ReactNode } from 'react';
import { Box, Button, CircularProgress, IconButton, Stack, Tooltip, Typography } from '@mui/material';
import { AccessTime, Done, DoneAll, Download, ErrorOutlined, HelpOutlined, InsertDriveFile, LockOutlined, Reply, SmartToyOutlined } from '@mui/icons-material';
import { WHATSAPP } from '@/tema/cores';
import { TocarAudio } from './TocarAudio';
import { hora, tamanho, type Mensagem } from './tipos';

/** Links clicáveis e *negrito*, como no WhatsApp. Só texto: nada vira HTML. */
function formatar(texto: string): ReactNode[] {
  return texto.split(/(https?:\/\/[^\s]+|\*[^*\n]+\*)/g).map((p, i) => {
    if (/^https?:\/\//.test(p)) return <Box key={i} component="a" href={p} target="_blank" rel="noopener noreferrer nofollow" sx={{ color: '#1f5f99', textDecoration: 'underline', overflowWrap: 'anywhere' }}>{p}</Box>;
    if (/^\*[^*\n]+\*$/.test(p)) return <strong key={i}>{p.slice(1, -1)}</strong>;
    return p;
  });
}
const soEmoji = (t: string) => /^(?:[\p{Extended_Pictographic}\p{Emoji_Modifier}‍️]|\s){1,12}$/u.test(t) && t.trim() !== '';

const ICONE = { na_fila: AccessTime, enviando: AccessTime, enviada: Done, entregue: DoneAll, lida: DoneAll, falhou: ErrorOutlined, nao_confirmada: HelpOutlined } as const;
const ROTULO = { na_fila: 'Na fila', enviando: 'Enviando', enviada: 'Enviada', entregue: 'Entregue', lida: 'Lida', falhou: 'Não enviada', nao_confirmada: 'Sem confirmação' } as const;

function Anexo({ m, ampliar }: { m: Mensagem; ampliar: (url: string) => void }) {
  const a = m.midia!;
  if (!a.url) {
    return (
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, px: 1.25, py: 1, borderRadius: 0.8, bgcolor: 'rgba(58,46,39,.06)', fontSize: 14, color: 'text.secondary' }}>
        {a.situacao === 'baixando' ? <CircularProgress size={16} color="inherit" /> : <ErrorOutlined fontSize="small" />}
        {{ baixando: 'Baixando o arquivo…', falhou: 'O arquivo não veio. Veja no celular.', recusada: 'Tipo de arquivo não aceito no painel. Veja no celular.', apagada: 'Arquivo já apagado pelo prazo de guarda.', pronta: '' }[a.situacao]}
      </Stack>
    );
  }
  if (a.naTela && (m.tipo === 'imagem' || m.tipo === 'figurinha')) {
    const figurinha = m.tipo === 'figurinha';
    return (
      <Box component="button" type="button" onClick={() => ampliar(a.url!)} aria-label={`Ampliar a foto${m.texto ? `: ${m.texto.slice(0, 80)}` : ''}`} sx={{ display: 'block', p: 0, border: 0, bgcolor: 'transparent', cursor: 'zoom-in', borderRadius: 0.8, overflow: 'hidden', width: figurinha ? 130 : 290, maxWidth: '100%' }}>
        <Box component="img" src={a.url} alt="" loading="lazy" sx={{ display: 'block', width: '100%', minHeight: figurinha ? undefined : 120, maxHeight: 360, objectFit: 'cover', bgcolor: figurinha ? 'transparent' : 'marca.bege' }} />
      </Box>
    );
  }
  if (a.naTela && m.tipo === 'audio') return <Box sx={{ pt: 0.5 }}><TocarAudio src={a.url} segundos={a.segundos} ondas={a.ondas} rotulo={`áudio das ${hora(m.horarioEm)}`} /></Box>;
  if (a.naTela && m.tipo === 'video') return <Box component="video" controls preload="metadata" src={a.url} aria-label="Vídeo" sx={{ display: 'block', width: 290, maxWidth: '100%', maxHeight: 380, borderRadius: 0.8, bgcolor: '#000' }} />;
  return (
    <Stack component="a" href={a.url} download direction="row" sx={{ alignItems: 'center', gap: 1.25, p: 1.25, width: 280, maxWidth: '100%', borderRadius: 0.8, bgcolor: 'rgba(58,46,39,.07)', color: 'inherit', textDecoration: 'none', '&:hover': { bgcolor: 'rgba(58,46,39,.12)' } }}>
      <InsertDriveFile sx={{ color: 'marca.vermelho' }} />
      <Box sx={{ minWidth: 0, flex: 1 }}><Typography noWrap sx={{ fontSize: 14, fontWeight: 600 }}>{a.nome ?? 'Documento'}</Typography>{a.tamanho && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{[a.nome?.includes('.') ? a.nome.split('.').pop()!.toUpperCase() : null, tamanho(a.tamanho)].filter(Boolean).join(' · ')}</Typography>}</Box>
      <Download fontSize="small" />
    </Stack>
  );
}

/** `primeira`: a que abre uma sequência da mesma pessoa; só ela tem a ponta do balão e o nome de quem escreveu. */
export function Balao({ m, primeira, responder, tentar, ampliar }: { m: Mensagem; primeira: boolean; responder: (m: Mensagem) => void; tentar: (m: Mensagem) => void; ampliar: (url: string) => void }) {
  if (m.direcao === 'nota') {
    return (
      <Box sx={{ alignSelf: 'center', maxWidth: { xs: '92%', sm: '78%' }, my: 1, px: 1.75, py: 1, borderRadius: 1.2, bgcolor: '#fff3cf', border: '1px solid #ecd9a0', fontSize: 14, color: '#5b4715' }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5, fontSize: 12, fontWeight: 700 }}><LockOutlined sx={{ fontSize: 14 }} />Nota interna{m.autor ? ` · ${m.autor.split(' ')[0]}` : ''} · {hora(m.horarioEm)}</Stack>
        <Box sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{m.texto}</Box>
      </Box>
    );
  }
  const nossa = m.direcao === 'saida';
  const Icone = nossa ? ICONE[m.situacao as keyof typeof ICONE] : null;
  const problema = m.situacao === 'falhou' || m.situacao === 'nao_confirmada';
  const cor = nossa ? WHATSAPP.balao : 'background.paper';
  const grande = !m.midia && !!m.texto && !m.responde && soEmoji(m.texto);
  const sobreFoto = !!m.midia?.url && m.midia.naTela && m.tipo === 'imagem' && !m.texto && !m.apagada;
  const rodape = (
    <Stack component="span" direction="row" sx={{ display: 'inline-flex', float: 'right', alignItems: 'center', gap: 0.4, ml: 1.25, mt: m.tipo === 'audio' ? 0 : 0.9, mb: -0.25, fontSize: 11.5, lineHeight: 1, whiteSpace: 'nowrap', color: 'text.secondary', ...(sobreFoto ? { position: 'absolute', right: 10, bottom: 10, float: 'none', m: 0, px: 0.75, py: 0.5, borderRadius: 9, color: '#fff', bgcolor: 'rgba(0,0,0,.5)' } : {}) }}>
      {m.automatica && <Tooltip title="Enviada sozinha pelo sistema" arrow><SmartToyOutlined aria-label="Mensagem automática" sx={{ fontSize: 14 }} /></Tooltip>}
      {m.editada && 'editada · '}{hora(m.horarioEm)}
      {Icone && <Tooltip title={ROTULO[m.situacao as keyof typeof ROTULO]} arrow><Icone aria-label={ROTULO[m.situacao as keyof typeof ROTULO]} sx={{ fontSize: 16, color: problema ? 'error.main' : m.situacao === 'lida' ? '#1b8fd1' : 'inherit' }} /></Tooltip>}
    </Stack>
  );
  return (
    <Stack sx={{ alignItems: nossa ? 'flex-end' : 'flex-start', mt: primeira ? 1 : 0.35, mb: m.reacoes.length ? 1.75 : 0 }}>
      <Stack direction={nossa ? 'row-reverse' : 'row'} sx={{ alignItems: 'center', gap: 0.5, maxWidth: { xs: '92%', sm: '80%' }, minWidth: 0, '&:hover .responder, &:focus-within .responder': { opacity: 1 } }}>
        <Box sx={{
          position: 'relative', minWidth: 0, px: m.midia && !m.responde ? 0.75 : 1.25, py: m.midia && !m.responde ? 0.75 : 0.85, borderRadius: 1.2, fontSize: 15, lineHeight: 1.42, bgcolor: cor, boxShadow: problema ? t => `0 0 0 1.5px ${t.palette.error.main}` : '0 1px 1.5px rgba(58,46,39,.16)',
          ...(primeira ? { [nossa ? 'borderTopRightRadius' : 'borderTopLeftRadius']: 0, '&::before': { content: '""', position: 'absolute', top: 0, [nossa ? 'right' : 'left']: -8, width: 9, height: 12, bgcolor: cor, clipPath: nossa ? 'polygon(0 0, 100% 0, 0 100%)' : 'polygon(0 0, 100% 0, 100% 100%)' } } : {}),
        }}>
          {nossa && primeira && m.autor && <Typography sx={{ fontSize: 12.5, fontWeight: 700, color: 'secondary.main', px: m.midia ? 0.5 : 0, pb: m.midia ? 0.5 : 0 }}>{m.autor.split(' ')[0]}</Typography>}
          {m.responde && <Box sx={{ borderLeft: 4, borderColor: 'whatsapp.main', borderRadius: 0.6, bgcolor: 'rgba(58,46,39,.06)', px: 1, py: 0.5, mb: 0.5, fontSize: 13, color: 'text.secondary', overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{m.responde}</Box>}
          {m.apagada ? <Typography component="span" variant="body2" sx={{ fontStyle: 'italic', color: 'text.secondary' }}>Mensagem apagada</Typography> : (
            <>
              {m.midia && <Anexo m={m} ampliar={ampliar} />}
              {m.texto && <Box component="span" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: grande ? 36 : undefined, lineHeight: grande ? 1.25 : undefined, ...(m.midia ? { display: 'inline-block', pt: 0.6, px: 0.5, maxWidth: 290 } : {}) }}>{formatar(m.texto)}</Box>}
            </>
          )}
          {rodape}
          <Box sx={{ clear: 'both' }} />
          {m.reacoes.length > 0 && <Box sx={{ position: 'absolute', bottom: -15, [nossa ? 'right' : 'left']: 10, px: 0.75, borderRadius: 9, bgcolor: 'background.paper', boxShadow: '0 1px 3px rgba(58,46,39,.25)', fontSize: 15, lineHeight: '22px' }}>{m.reacoes.join(' ')}</Box>}
        </Box>
        {!m.apagada && m.externoId && <Tooltip title="Responder" arrow><IconButton className="responder" size="small" aria-label="Responder esta mensagem" onClick={() => responder(m)} sx={{ opacity: { xs: 0.55, md: 0 }, bgcolor: 'background.paper', boxShadow: '0 1px 2px rgba(58,46,39,.18)', '&:hover': { bgcolor: 'background.paper', color: 'secondary.main' }, '&:focus-visible': { opacity: 1 } }}><Reply sx={{ fontSize: 18 }} /></IconButton></Tooltip>}
      </Stack>
      {problema && (
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'flex-end', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
          <Typography variant="caption" color="error.main" sx={{ fontWeight: 600 }}>{m.motivoFalha}</Typography>
          {m.repetivel && <Button size="small" color="error" onClick={() => tentar(m)}>Tentar de novo</Button>}
        </Stack>
      )}
    </Stack>
  );
}
