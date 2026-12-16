import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, IconButton, InputBase, ListItemIcon, Menu, MenuItem, MenuList, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { AccessTime, Add, Bolt, Checkroom, Close, EmojiEmotionsOutlined, InsertDriveFileOutlined, LockOutlined, PhotoOutlined, Reply, Send } from '@mui/icons-material';
import { COR } from '@/lib/cor-numero';
import { Dialogo } from '@/Components/ui/Dialogo';
import { Foto } from '@/Components/ui/Basicos';
import { montarResposta, type VariaveisResposta } from '@/lib/atendimento';
import { brl } from '@/lib/dinheiro';
import { getJson, postForm, postJson } from '@/lib/http';
import { linkWhatsApp } from '@/lib/whatsapp';
import { Emojis } from './Emojis';
import { GravarAudio } from './GravarAudio';
import { ha, semQueda, tamanho, type Aberta, type Mensagem, type Pronto, type Rascunho, type Resultado } from './tipos';

type Resposta = { id: number; titulo: string; texto: string };
type Achada = { id: number; referencia: string; nome: string; preco: number; imagem: string | null };

const FOTOS = 'image/*,video/mp4';
const DOCUMENTOS = 'audio/*,.pdf,.doc,.docx,.xls,.xlsx';
const LIMITE = 16 * 1024 * 1024;

/** Por conversa, o texto pronto que entrou por último. */
const prontos = new Map<number, string>();

/**
 * O campo de escrever. Enter envia e Shift+Enter quebra a linha; "/" abre as respostas prontas; colar ou soltar uma foto anexa.
 * A chave do envio só muda depois que deu certo: repetir o clique (ou a internet cair) não manda duas vezes.
 */
export function Escrever({ conversa: c, respostas, variaveis, rascunho, guardar, inserir, solto, respondendo, pararDeResponder, enviou }: {
  conversa: Aberta; respostas: Resposta[]; variaveis: VariaveisResposta; rascunho: Rascunho; guardar: (r: Rascunho) => void; inserir: Pronto | null; solto: { arquivo: File } | null; respondendo: Mensagem | null; pararDeResponder: () => void; enviou: () => void;
}) {
  const [texto, setTexto] = useState(rascunho.texto);
  const [nota, setNota] = useState(rascunho.nota);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [mais, setMais] = useState<HTMLElement | null>(null);
  const [emojis, setEmojis] = useState<HTMLElement | null>(null);
  const [marcada, setMarcada] = useState(0);
  const [previa, setPrevia] = useState<string | null>(null);
  const [gravacao, setGravacao] = useState(false);
  const [peca, setPeca] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  const escolherFoto = useRef<HTMLInputElement>(null);
  const escolherDocumento = useRef<HTMLInputElement>(null);
  const tentativa = useRef<{ chave: string; conteudo: string } | null>(null);
  useEffect(() => { guardar({ texto, nota }); }, [texto, nota]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (respondendo) { setNota(false); campo.current?.focus(); } }, [respondendo]);

  // Texto pronto vindo da ficha (cobrança, condicional, cupom): entra depois do que já estava escrito.
  // O último texto pronto que ninguém editou dá lugar ao novo, e o mesmo texto não entra duas vezes.
  useEffect(() => {
    if (!inserir) return;
    const anterior = prontos.get(c.id);
    setNota(false);
    if (inserir.texto) {
      setTexto(t => (t.includes(inserir.texto) ? t : t.trim() && t !== anterior ? `${t.trimEnd()}\n\n${inserir.texto}` : inserir.texto));
      prontos.set(c.id, inserir.texto);
    }
    if (inserir.arquivo) anexar(inserir.arquivo);
    campo.current?.focus();
  }, [inserir]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (solto) anexar(solto.arquivo); }, [solto]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!arquivo?.type.startsWith('image/')) { setPrevia(null); return; }
    const u = URL.createObjectURL(arquivo);
    setPrevia(u);
    return () => URL.revokeObjectURL(u);
  }, [arquivo]);

  const bloqueado = !nota && !!c.naoEnvia;
  const usar = (r: Resposta) => { setTexto(montarResposta(r.texto, variaveis)); setMenu(null); campo.current?.focus(); };
  const anexar = (f: File | undefined | null) => {
    if (!f) return;
    if (f.size > LIMITE) { setErro('O arquivo pode ter até 16 MB.'); return; }
    setErro(null); setNota(false); setArquivo(f); campo.current?.focus();
  };
  const porEmoji = (e: string) => {
    const el = campo.current;
    const [i, f] = [el?.selectionStart ?? texto.length, el?.selectionEnd ?? texto.length];
    setTexto(texto.slice(0, i) + e + texto.slice(f));
    requestAnimationFrame(() => el?.setSelectionRange(i + e.length, i + e.length));
  };
  const chaveDe = (conteudo: string) => {
    if (tentativa.current?.conteudo !== conteudo) tentativa.current = { chave: crypto.randomUUID(), conteudo };
    return tentativa.current.chave;
  };
  const enviar = async () => {
    const limpo = texto.trim();
    if (enviando || bloqueado || (!limpo && !arquivo)) return;
    // Atalho que não achou resposta nunca vai para a cliente.
    if (!nota && /^\/\S*$/.test(limpo)) { setErro('Nenhuma resposta pronta com esse nome. Apague a barra para enviar o texto.'); return; }
    setEnviando(true); setErro(null);
    const chave = chaveDe(JSON.stringify([c.id, nota, limpo, arquivo?.name, arquivo?.size, arquivo?.lastModified, respondendo?.id]));
    let r: Resultado;
    if (nota) r = await semQueda(postJson<Resultado>(`/painel/conversas/${c.id}/nota`, { chave, texto: limpo }));
    else {
      const f = new FormData();
      f.append('chave', chave);
      f.append('texto', limpo);
      if (respondendo?.externoId) f.append('respondeA', respondendo.externoId);
      if (arquivo) f.append('arquivo', arquivo);
      r = await semQueda(postForm<Resultado>(`/painel/conversas/${c.id}/enviar`, f));
    }
    setEnviando(false);
    if (!r.ok) { setErro(r.erro ?? 'Não foi possível enviar.'); return; }
    tentativa.current = null;
    setTexto(''); setArquivo(null); setNota(false); pararDeResponder(); enviou();
    campo.current?.focus();
  };

  // "/" no começo: escolher a resposta pronta digitando parte do título.
  const atalho = /^\/(\S*)$/.exec(texto);
  const sugeridas = atalho ? respostas.filter(r => r.titulo.toLowerCase().includes(atalho[1].toLowerCase())).slice(0, 6) : [];
  const naLista = Math.min(marcada, sugeridas.length - 1);
  const tecla = (e: React.KeyboardEvent) => {
    if (sugeridas.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setMarcada((naLista + (e.key === 'ArrowDown' ? 1 : sugeridas.length - 1)) % sugeridas.length); return; }
    if (e.key === 'Escape') { if (atalho) { e.stopPropagation(); setTexto(''); } else if (respondendo) { e.stopPropagation(); pararDeResponder(); } return; }
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || window.matchMedia('(pointer: coarse)').matches) return;
    e.preventDefault();
    if (sugeridas.length) usar(sugeridas[naLista]); else void enviar();
  };
  const temConteudo = !!texto.trim() || !!arquivo;
  const primeiroNome = c.nome.startsWith('(') ? 'A pessoa' : c.nome.split(' ')[0];
  const faixa = { alignItems: 'center', gap: 1.25, mb: 1, p: 1, borderRadius: 1.2, bgcolor: 'background.paper', boxShadow: '0 1px 2px rgba(58,46,39,.12)' } as const;
  const doMenu = (f: () => void) => () => { setMais(null); f(); };

  return (
    <Box sx={{ position: 'relative', p: { xs: 1, md: 1.5 }, pt: { xs: 0.75, md: 1 }, bgcolor: nota ? '#fff3cf' : '#f3ece2' }}>
      {bloqueado && (
        <Alert severity="info" sx={{ mb: 1 }} action={c.telefoneLink ? <Button color="inherit" size="small" component="a" href={linkWhatsApp(c.telefoneLink, texto)} target="_blank" rel="noopener" data-fora>Abrir WhatsApp</Button> : undefined}>{c.naoEnvia}</Alert>
      )}
      {erro && <Alert severity="error" sx={{ mb: 1 }} onClose={() => setErro(null)}>{erro}</Alert>}
      {c.esperandoDesde && !respondendo && !arquivo && !nota && <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75, px: 0.75, pb: 0.75, fontSize: 13, color: 'text.secondary' }}><AccessTime sx={{ fontSize: 16 }} />{primeiroNome} espera resposta {ha(c.esperandoDesde) === 'agora' ? 'desde agora' : `há ${ha(c.esperandoDesde)}`}.</Stack>}
      {nota && <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75, px: 0.75, pb: 0.75, fontSize: 13, fontWeight: 600, color: '#5b4715' }}><LockOutlined sx={{ fontSize: 16 }} />Nota interna: só a equipe vê.<Button size="small" color="inherit" onClick={() => setNota(false)} sx={{ ml: 'auto', py: 0 }}>Voltar para mensagem</Button></Stack>}
      {respondendo && (
        <Stack direction="row" sx={faixa}>
          <Reply fontSize="small" color="action" />
          <Box sx={{ minWidth: 0, flex: 1, borderLeft: 4, borderColor: COR.principal, pl: 1 }}><Typography sx={{ fontSize: 13, fontWeight: 700 }}>{respondendo.direcao === 'saida' ? 'Loja' : primeiroNome}</Typography><Typography noWrap sx={{ fontSize: 13.5, color: 'text.secondary' }}>{respondendo.texto ?? 'Arquivo'}</Typography></Box>
          <IconButton size="small" aria-label="Não responder a esta mensagem" onClick={pararDeResponder}><Close fontSize="small" /></IconButton>
        </Stack>
      )}
      {arquivo && (
        <Stack direction="row" sx={faixa}>
          {previa ? <Box component="img" src={previa} alt="Foto escolhida" sx={{ width: 60, height: 60, objectFit: 'cover', borderRadius: 0.8 }} /> : <Box sx={{ width: 48, height: 48, borderRadius: 0.8, bgcolor: 'marca.bege', display: 'grid', placeItems: 'center' }}><InsertDriveFileOutlined /></Box>}
          <Box sx={{ minWidth: 0, flex: 1 }}><Typography noWrap sx={{ fontSize: 14, fontWeight: 600 }}>{arquivo.name}</Typography><Typography variant="caption" color="text.secondary">{tamanho(arquivo.size)}{arquivo.type.startsWith('audio/') ? '' : ' · o texto vai como legenda'}</Typography></Box>
          <IconButton size="small" aria-label="Tirar o arquivo" onClick={() => setArquivo(null)}><Close fontSize="small" /></IconButton>
        </Stack>
      )}
      {sugeridas.length > 0 && (
        <Paper elevation={6} sx={{ position: 'absolute', left: 12, right: 12, bottom: 'calc(100% - 4px)', zIndex: 3, borderRadius: 1.4, overflow: 'hidden' }}>
          <MenuList dense aria-label="Respostas prontas" sx={{ maxHeight: 300, overflowY: 'auto' }}>
            {sugeridas.map((r, i) => <MenuItem key={r.id} selected={i === naLista} onMouseEnter={() => setMarcada(i)} onClick={() => usar(r)} sx={{ display: 'block', py: 1 }}><Typography sx={{ fontSize: 14, fontWeight: 700 }}>{r.titulo}</Typography><Typography noWrap sx={{ fontSize: 13, color: 'text.secondary' }}>{montarResposta(r.texto, variaveis)}</Typography></MenuItem>)}
          </MenuList>
          <Typography sx={{ display: { xs: 'none', md: 'block' }, px: 2, py: 0.75, borderTop: 1, borderColor: 'divider', fontSize: 12, color: 'text.secondary' }}>↑ ↓ escolher · Enter usar · Esc cancelar</Typography>
        </Paper>
      )}
      <Stack direction="row" sx={{ alignItems: 'flex-end', gap: { xs: 0, md: 0.25 }, p: 0.6, borderRadius: 2.8, bgcolor: 'background.paper', border: 1, borderColor: nota ? '#ecd9a0' : 'divider', boxShadow: '0 8px 24px -14px rgba(58,46,39,.5)', '&:focus-within': { borderColor: nota ? '#c79a2b' : COR.principal, boxShadow: `0 0 0 3px ${COR.halo}` } }}>
        {!gravacao && (
          <>
            <Tooltip title="Foto, documento ou nota" arrow><IconButton aria-label="Anexar" aria-haspopup="menu" aria-expanded={!!mais} onClick={e => setMais(e.currentTarget)} sx={{ width: 44, height: 44 }}><Add sx={{ transition: 'transform .15s', transform: mais ? 'rotate(45deg)' : 'none' }} /></IconButton></Tooltip>
            <Tooltip title="Enviar peça do catálogo" arrow><span><IconButton aria-label="Enviar peça do catálogo" disabled={!!c.naoEnvia} onClick={() => setPeca(true)} sx={{ width: 44, height: 44 }}><Checkroom /></IconButton></span></Tooltip>
            <Tooltip title="Respostas prontas" arrow><Box component="span" sx={{ display: { xs: 'none', sm: 'inline-flex' } }}><IconButton aria-label="Respostas prontas" disabled={!respostas.length} onClick={e => setMenu(e.currentTarget)} sx={{ width: 44, height: 44 }}><Bolt /></IconButton></Box></Tooltip>
            <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'flex-end', pl: 1, pr: 0.25 }}>
              <InputBase multiline maxRows={7} fullWidth inputRef={campo} value={texto} onChange={e => { setTexto(e.target.value); setMarcada(0); }} onKeyDown={tecla}
                onPaste={e => { const f = [...e.clipboardData.files].find(x => x.type.startsWith('image/')); if (f) { e.preventDefault(); anexar(f); } }}
                placeholder={nota ? 'Escreva a nota' : window.matchMedia('(max-width: 600px)').matches ? 'Mensagem' : `Responder por ${c.numero}`} inputProps={{ 'aria-label': nota ? 'Nota interna' : 'Mensagem', maxLength: nota ? 2000 : 4000 }} sx={{ py: 1.1, fontSize: 15.5, lineHeight: 1.4 }} />
              <Tooltip title="Emojis" arrow><IconButton aria-label="Emojis" onClick={e => setEmojis(e.currentTarget)} sx={{ width: 42, height: 42 }}><EmojiEmotionsOutlined /></IconButton></Tooltip>
            </Box>
          </>
        )}
        {gravacao || (!temConteudo && !nota)
          ? <GravarAudio aberta={setGravacao} conversaId={c.id} parado={!!c.naoEnvia} enviou={enviou} falhou={setErro} />
          : <Tooltip title={nota ? 'Guardar nota' : 'Enviar'} arrow><span><IconButton aria-label={nota ? 'Guardar nota' : 'Enviar'} loading={enviando} disabled={bloqueado || !temConteudo} onClick={enviar} sx={{ width: 44, height: 44, bgcolor: nota ? 'secondary.main' : COR.principal, color: '#fff', '&:hover': { bgcolor: nota ? 'secondary.dark' : COR.escura }, '&.Mui-disabled': { bgcolor: 'action.disabledBackground' } }}><Send /></IconButton></span></Tooltip>}
      </Stack>
      <input ref={escolherFoto} hidden type="file" accept={FOTOS} aria-label="Escolher foto ou vídeo" onChange={e => { anexar(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={escolherDocumento} hidden type="file" accept={DOCUMENTOS} aria-label="Escolher documento" onChange={e => { anexar(e.target.files?.[0]); e.target.value = ''; }} />
      <Menu open={!!mais} anchorEl={mais} onClose={() => setMais(null)} anchorOrigin={{ vertical: 'top', horizontal: 'left' }} transformOrigin={{ vertical: 'bottom', horizontal: 'left' }} slotProps={{ paper: { sx: { borderRadius: 1.4, minWidth: 220, '& .MuiMenuItem-root': { py: 1.25 } } } }}>
        <MenuItem disabled={!!c.naoEnvia} onClick={doMenu(() => escolherFoto.current?.click())}><ListItemIcon><PhotoOutlined sx={{ color: COR.principal }} /></ListItemIcon>Foto ou vídeo</MenuItem>
        <MenuItem disabled={!!c.naoEnvia} onClick={doMenu(() => escolherDocumento.current?.click())}><ListItemIcon><InsertDriveFileOutlined sx={{ color: 'marca.vermelho' }} /></ListItemIcon>Documento</MenuItem>
        {respostas.length > 0 && <MenuItem sx={{ display: { sm: 'none' } }} onClick={() => { setMenu(mais); setMais(null); }}><ListItemIcon><Bolt /></ListItemIcon>Resposta pronta</MenuItem>}
        <MenuItem onClick={doMenu(() => { setNota(true); setArquivo(null); pararDeResponder(); setTimeout(() => campo.current?.focus(), 50); })}><ListItemIcon><LockOutlined sx={{ color: '#c79a2b' }} /></ListItemIcon>Nota interna</MenuItem>
      </Menu>
      <Menu open={!!menu} anchorEl={menu} onClose={() => setMenu(null)} anchorOrigin={{ vertical: 'top', horizontal: 'left' }} transformOrigin={{ vertical: 'bottom', horizontal: 'left' }} slotProps={{ paper: { sx: { width: 420, maxWidth: '95vw', maxHeight: 380, borderRadius: 1.4 } } }}>
        {respostas.map(r => <MenuItem key={r.id} onClick={() => usar(r)} sx={{ display: 'block' }}><Typography variant="body2" sx={{ fontWeight: 700 }}>{r.titulo}</Typography><Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>{montarResposta(r.texto, variaveis)}</Typography></MenuItem>)}
      </Menu>
      <Emojis ancora={emojis} fechar={() => { setEmojis(null); campo.current?.focus(); }} escolher={porEmoji} />
      {peca && <EnviarPecaNaConversa conversaId={c.id} fechar={() => setPeca(false)} enviou={() => { setPeca(false); enviou(); }} />}
    </Box>
  );
}

/** Busca a peça, confere o texto e envia a foto de capa com o preço de agora e o link de quem envia. */
function EnviarPecaNaConversa({ conversaId, fechar, enviou }: { conversaId: number; fechar: () => void; enviou: () => void }) {
  const [termo, setTermo] = useState('');
  const [achadas, setAchadas] = useState<Achada[] | null>(null);
  const [envio, setEnvio] = useState<{ referencia: string; nome: string; texto: string; foto: string | null; semEstoque: boolean; chave: string } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => { getJson<Achada[]>(`/painel/pecas/busca?q=${encodeURIComponent(termo)}`).then(setAchadas).catch(() => setErro('Sem conexão. Tente de novo.')); }, termo ? 300 : 0);
    return () => clearTimeout(t);
  }, [termo]);
  const escolher = async (p: Achada) => {
    setErro(null);
    const r = await semQueda(getJson<Resultado & { referencia: string; nome: string; texto: string; fotos: string[]; semEstoque: boolean }>(`/painel/pecas/${encodeURIComponent(p.referencia)}/envio`));
    if (r.ok) setEnvio({ referencia: r.referencia, nome: r.nome, texto: r.texto, foto: r.fotos[0] ?? null, semEstoque: r.semEstoque, chave: crypto.randomUUID() }); else setErro(r.erro ?? null);
  };
  const enviar = async () => {
    if (!envio) return;
    setOcupado(true); setErro(null);
    const r = await semQueda(postJson<Resultado>(`/painel/conversas/${conversaId}/peca`, { chave: envio.chave, referencia: envio.referencia, texto: envio.texto }));
    setOcupado(false);
    if (r.ok) enviou(); else setErro(r.erro ?? null);
  };
  return (
    <Dialogo titulo={envio ? `Enviar ${envio.nome}` : 'Enviar peça'} aberto fechar={fechar}>
      {erro && <Alert severity="error">{erro}</Alert>}
      {envio ? (
        <>
          {envio.semEstoque && <Alert severity="warning">Esta peça está sem estoque agora.</Alert>}
          <Stack direction="row" sx={{ gap: 2, alignItems: 'flex-start' }}>
            <Foto src={envio.foto} alt={envio.nome} largura={96} />
            <TextField fullWidth multiline minRows={5} label="Texto que vai com a foto" value={envio.texto} onChange={e => setEnvio({ ...envio, texto: e.target.value, chave: crypto.randomUUID() })} slotProps={{ htmlInput: { maxLength: 2000 } }} />
          </Stack>
          <Stack direction="row" sx={{ justifyContent: 'flex-end', gap: 1 }}>
            <Button onClick={() => setEnvio(null)} disabled={ocupado}>Escolher outra</Button>
            <Button variant="contained" color="whatsapp" startIcon={<Send />} loading={ocupado} onClick={enviar}>Enviar</Button>
          </Stack>
        </>
      ) : (
        <>
          <TextField autoFocus size="small" label="Nome ou referência" value={termo} onChange={e => setTermo(e.target.value)} />
          {achadas?.length === 0 && <Typography variant="body2" color="text.secondary">Nenhuma peça com estoque encontrada.</Typography>}
          <MenuList sx={{ maxHeight: 360, overflowY: 'auto', p: 0 }} aria-label="Peças">
            {(achadas ?? []).map(p => (
              <MenuItem key={p.id} onClick={() => escolher(p)} sx={{ gap: 1.5 }}>
                <Foto src={p.imagem} alt="" largura={36} />
                <Box sx={{ minWidth: 0 }}><Typography noWrap variant="body2">{p.nome}</Typography><Typography variant="caption" color="text.secondary">{p.referencia} · {brl(p.preco)}</Typography></Box>
              </MenuItem>
            ))}
          </MenuList>
        </>
      )}
    </Dialogo>
  );
}
