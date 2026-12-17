import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Box, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField, Typography } from '@mui/material';
import { AutoAwesomeOutlined, BrokenImageOutlined, FileUploadOutlined, LinkRounded, PhotoCameraOutlined, VisibilityOffOutlined, VisibilityOutlined } from '@mui/icons-material';
import { limparLink, linkDe, linkPadrao, TEXTOS_INICIO, type CampoImagem, type CampoTexto, type ConteudoInicio, type Secao } from '@/lib/conteudo-inicio';
import { LinkSimples } from './LinkSimples';
import { FotoCheia } from './Vitrine';

/**
 * Edição visual da página inicial (porta de src/components/loja/editavel.tsx). Fora do editor não há provedor e os
 * componentes só mostram o conteúdo; dentro dele, texto editável com um clique, "Trocar foto", "Link" e ocultar seção.
 */
type Edicao = {
  conteudo: ConteudoInicio;
  mudarTexto: (campo: CampoTexto, valor: string) => void;
  trocarImagem: (campo: CampoImagem) => void;
  usarAutomatica: (campo: CampoImagem) => void;
  alternarSecao: (s: Secao) => void;
  abrirLink: (campo: string, rotulo: string) => void;
  /** Foto arrastada para cima de um espaço de foto. */
  soltarImagem: (campo: CampoImagem, arquivo: File) => void;
  versao: number;
  enviando: CampoImagem | null;
  /** Espaços cuja foto salva sumiu do servidor (a loja mostra a automática no lugar). */
  perdidas: CampoImagem[];
};

const Ctx = createContext<Edicao | null>(null);
export const ProvedorEdicao = Ctx.Provider;
export const useEdicao = () => useContext(Ctx);
const AMARELO = '#ffd86b';
/** Botão flutuante do editor: vidro claro, contorno amarelo ao passar o mouse. */
const flutuante = {
  height: 32, px: 1.5, borderRadius: 999, fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', textTransform: 'none', color: 'marca.marrom-950',
  bgcolor: 'rgba(255,253,249,.92)', backdropFilter: 'blur(10px)', boxShadow: '0 6px 18px -8px rgba(46,37,32,.55), 0 0 0 1px rgba(46,37,32,.08)',
  '&:hover': { bgcolor: AMARELO, boxShadow: `0 6px 18px -8px rgba(46,37,32,.55), 0 0 0 2px ${AMARELO}` },
  '& .MuiButton-startIcon': { mr: 0.5 }, '& .MuiSvgIcon-root': { fontSize: 17 },
} as const;
const parar = (ev: React.SyntheticEvent) => { ev.preventDefault(); ev.stopPropagation(); };

/** Texto da página: `valor` pronto (com a cidade, o frete…); `bruto`, o que o gestor edita (com {cidade}). */
export function Texto({ campo, valor, bruto }: { campo: CampoTexto; valor: string; bruto: string }) {
  const e = useEdicao();
  const ref = useRef<HTMLSpanElement>(null);
  const atual = e ? e.conteudo.textos[campo] ?? TEXTOS_INICIO[campo] : bruto;
  // Escrito no elemento só ao montar e no "Desfazer": reescrever a cada tecla faria o cursor pular.
  useEffect(() => {
    if (ref.current && ref.current.textContent !== atual) ref.current.textContent = atual;
  }, [e?.versao]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!e) return <>{valor}</>;
  return (
    <Box component="span" ref={ref} contentEditable="plaintext-only" suppressContentEditableWarning spellCheck data-editavel title="Clique para editar"
      onInput={ev => e.mudarTexto(campo, ev.currentTarget.textContent ?? '')}
      onKeyDown={ev => { if (ev.key === 'Enter') { ev.preventDefault(); ev.currentTarget.blur(); } }}
      onClick={parar}
      sx={{ display: 'inline-block', minWidth: '2ch', borderRadius: '4px', cursor: 'text', mx: '-3px', px: '3px', outline: '1px dashed rgba(224,178,58,.55)', outlineOffset: 2, transition: 'outline-color .15s, background-color .15s, box-shadow .15s',
        '&:hover': { outline: '1.5px solid #e0b23a', bgcolor: 'rgba(255,216,107,.12)' },
        '&:focus': { outline: '2px solid #e0b23a', bgcolor: 'rgba(255,216,107,.22)', boxShadow: '0 0 0 6px rgba(255,216,107,.25)' },
        '&:empty::before': { content: '"Texto padrão"', opacity: 0.45 } }} />
  );
}

/**
 * Foto de um espaço da página: a escolhida pelo gestor ou a automática. No editor, com "Trocar foto", "Automática",
 * o aviso de foto perdida e a área para soltar uma foto arrastada do computador.
 */
export function ImagemEditavel({ campo, salva, automatica, sx, prioridade = false, sizes }: { campo: CampoImagem; salva: string | null; automatica: string | null; sx?: object; prioridade?: boolean; sizes?: string }) {
  const e = useEdicao();
  const marca = useRef<HTMLSpanElement>(null);
  const [arrastando, setArrastando] = useState(false);
  const escolhida = e ? e.conteudo.imagens[campo] ?? null : salva;
  const soltar = e?.soltarImagem;
  // Arrastar e soltar no espaço inteiro (o link em volta da foto), não só nos botões.
  useEffect(() => {
    const alvo = marca.current?.parentElement;
    if (!alvo || !soltar) return;
    const temArquivo = (ev: DragEvent) => !!ev.dataTransfer?.types.includes('Files');
    const sobre = (ev: DragEvent) => { if (!temArquivo(ev)) return; ev.preventDefault(); ev.dataTransfer!.dropEffect = 'copy'; setArrastando(true); };
    const sai = (ev: DragEvent) => { if (!alvo.contains(ev.relatedTarget as Node | null)) setArrastando(false); };
    const solta = (ev: DragEvent) => {
      if (!temArquivo(ev)) return;
      ev.preventDefault();
      setArrastando(false);
      const arquivo = ev.dataTransfer?.files[0];
      if (arquivo?.type.startsWith('image/')) soltar(campo, arquivo);
    };
    alvo.addEventListener('dragover', sobre);
    alvo.addEventListener('dragleave', sai);
    alvo.addEventListener('drop', solta);
    return () => { alvo.removeEventListener('dragover', sobre); alvo.removeEventListener('dragleave', sai); alvo.removeEventListener('drop', solta); };
  }, [campo, soltar]);
  const foto = <FotoCheia src={escolhida || automatica} reserva={automatica} sx={sx} className="zoom" prioridade={prioridade} sizes={sizes} />;
  if (!e) return foto;
  const enviando = e.enviando === campo;
  const perdida = e.perdidas.includes(campo);
  return (
    <>
      {foto}
      <Box component="span" ref={marca} hidden />
      {(arrastando || enviando) && (
        <Box data-editor-ui sx={{ position: 'absolute', inset: 0, zIndex: 9, display: 'grid', placeItems: 'center', borderRadius: 'inherit', bgcolor: 'rgba(46,37,32,.55)', backdropFilter: 'blur(2px)', color: 'marca.creme', outline: arrastando ? `3px dashed ${AMARELO}` : 'none', outlineOffset: -10, pointerEvents: 'none' }}>
          <Stack spacing={1} sx={{ alignItems: 'center', fontSize: 14, fontWeight: 600, textAlign: 'center', px: 2 }}>
            {enviando ? <CircularProgress size={28} sx={{ color: AMARELO }} /> : <FileUploadOutlined sx={{ fontSize: 32 }} />}
            {enviando ? 'Enviando foto…' : 'Solte para trocar a foto'}
          </Stack>
        </Box>
      )}
      <Stack data-editor-ui direction="row" useFlexGap onClick={parar} sx={{ position: 'absolute', left: 12, top: 12, right: 12, zIndex: 10, flexWrap: 'wrap', gap: 0.75 }}>
        <Button size="small" startIcon={<PhotoCameraOutlined />} onClick={() => e.trocarImagem(campo)} disabled={enviando} sx={flutuante}>Trocar foto</Button>
        {escolhida && <Button size="small" startIcon={<AutoAwesomeOutlined />} onClick={() => e.usarAutomatica(campo)} title="Usar a foto escolhida pela loja (das peças do catálogo)" sx={flutuante}>Automática</Button>}
        {perdida && (
          <Box role="status" sx={{ height: 32, px: 1.5, display: 'inline-flex', alignItems: 'center', gap: 0.5, borderRadius: 999, bgcolor: '#b8462f', color: '#fff', fontSize: 12, fontWeight: 600, boxShadow: 2 }}>
            <BrokenImageOutlined sx={{ fontSize: 16 }} />Foto não encontrada: envie de novo
          </Box>
        )}
      </Stack>
    </>
  );
}

const POSICAO = {
  fora: { top: -12, right: -8 },
  dentro: { top: { xs: 8, sm: 12 }, right: { xs: 8, sm: 12 } },
  seta: { right: { xs: 12, sm: 24 }, bottom: { xs: 64, sm: 80 } },
  lado: { right: '100%', mr: 1, top: '50%', transform: 'translateY(-50%)' },
};

/** Botão ou card com destino editável. Sem destino, é só um bloco. Endereço de fora abre em outra aba. */
export function LinkEditavel({ campo, rotulo = '', href, posicao = 'fora', sx, children }: {
  campo?: string; rotulo?: string; href: string; posicao?: keyof typeof POSICAO; sx?: object; children: ReactNode;
}) {
  const e = useEdicao();
  const destino = e && campo ? linkDe(e.conteudo, campo) : href;
  const editar = e && campo ? (
    <Box data-editor-ui onClick={parar} sx={{ position: 'absolute', zIndex: 20, ...POSICAO[posicao] }}>
      <Button size="small" startIcon={<LinkRounded />} onClick={() => e.abrirLink(campo, rotulo)} title={destino ? `Leva para: ${destino}` : 'Sem link'}
        sx={{ ...flutuante, height: 28, px: 1.25, fontSize: 12, ...(e.conteudo.links[campo] ? { bgcolor: AMARELO } : {}) }}>
        Link
      </Button>
    </Box>
  ) : null;
  const estilo = { ...(editar ? { position: 'relative' } : {}), ...sx };
  if (!destino) return <Box sx={estilo}>{children}{editar}</Box>;
  if (/^(https?|mailto|tel):/i.test(destino))
    return <Box component="a" href={destino} {...(/^https?:/i.test(destino) ? { target: '_blank', rel: 'noopener' } : {})} sx={{ color: 'inherit', textDecoration: 'none', display: 'block', ...estilo }}>{children}{editar}</Box>;
  return <LinkSimples href={destino} sx={{ display: 'block', ...estilo }}>{children}{editar}</LinkSimples>;
}

export type GrupoDestinos = { grupo: string; itens: { rotulo: string; href: string }[] };

/** Janela para escolher o destino de um botão ou card: uma página da loja ou um endereço digitado. */
export function DialogoLink({ campo, rotulo, atual, destinos, aoEscolher, aoFechar }: {
  campo: string; rotulo: string; atual: string; destinos: GrupoDestinos[]; aoEscolher: (link: string) => void; aoFechar: () => void;
}) {
  const [valor, setValor] = useState(atual);
  const [erro, setErro] = useState(false);
  const padrao = linkPadrao(campo) ?? '';
  const aplicar = (ev: FormEvent) => {
    ev.preventDefault();
    const limpo = limparLink(valor);
    if (limpo === null) return setErro(true);
    // Endereço copiado da própria loja vira caminho, para não abrir em outra aba.
    const url = URL.canParse(limpo) ? new URL(limpo) : null;
    aoEscolher(url?.origin === location.origin ? url.pathname + url.search + url.hash : limpo);
  };
  const conhecido = destinos.some(g => g.itens.some(d => d.href === valor));
  return (
    <Dialog open onClose={aoFechar} fullWidth maxWidth="sm" slotProps={{ paper: { component: 'form', onSubmit: aplicar, noValidate: true, sx: { borderRadius: 5 } } as never }}>
      <DialogTitle>Para onde este link leva?<Typography variant="body2" color="text.secondary">{rotulo}</Typography></DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField slotProps={{ select: { native: true }, inputLabel: { shrink: true } }} select label="Página da loja" value={conhecido ? valor : ''} onChange={ev => { if (ev.target.value) { setValor(ev.target.value); setErro(false); } }}>
            <option value="">Escolher uma página…</option>
            {destinos.map(g => <optgroup key={g.grupo} label={g.grupo}>{g.itens.map(d => <option key={`${g.grupo}-${d.href}`} value={d.href}>{d.rotulo}</option>)}</optgroup>)}
          </TextField>
          <TextField label="Ou digite o endereço" value={valor} onChange={ev => { setValor(ev.target.value); setErro(false); }} placeholder="/catalogo ou https://site.com.br" autoComplete="off" slotProps={{ formHelperText: { role: 'alert' } }}
            error={erro} helperText={erro ? 'Endereço inválido. Use um caminho da loja (/catalogo) ou um endereço completo (https://site.com.br).' : undefined} />
          <Typography variant="caption" color="text.secondary">{padrao ? `Padrão: ${padrao}. Deixe vazio para voltar a ele.` : 'Deixe vazio para ficar sem link.'} Endereços de fora abrem em outra aba.</Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={aoFechar}>Cancelar</Button>
        <Button type="submit" variant="contained" sx={{ borderRadius: 2.5, px: 3 }}>Aplicar</Button>
      </DialogActions>
    </Dialog>
  );
}

/** Seção da página. No editor, com nome e botão de ocultar; oculta, fica apagada (e fora do site ao salvar). */
export function SecaoEditavel({ secao, rotulo, children }: { secao: Secao; rotulo: string; children: ReactNode }) {
  const e = useEdicao();
  if (!e) return <>{children}</>;
  const oculta = e.conteudo.ocultas.includes(secao);
  return (
    <Box id={`secao-${secao}`} data-secao={secao} sx={{ position: 'relative', minWidth: 0, borderRadius: 5, scrollMarginTop: 24, outline: '2px dashed transparent', outlineOffset: 10, transition: 'outline-color .2s',
      '&:hover, &:focus-within': { outlineColor: 'rgba(224,178,58,.7)' }, '&:hover .barra-secao, &:focus-within .barra-secao': { opacity: 1, transform: 'none' } }}>
      <Stack data-editor-ui className="barra-secao" direction="row" spacing={0.75} sx={{ position: 'absolute', top: -22, right: 8, zIndex: 20, alignItems: 'center', opacity: { xs: 1, lg: oculta ? 1 : 0 }, transform: { lg: oculta ? 'none' : 'translateY(4px)' }, transition: 'opacity .2s, transform .2s' }}>
        <Box sx={{ height: 32, px: 1.5, display: 'grid', placeItems: 'center', borderRadius: 999, bgcolor: 'marca.marrom-950', color: 'marca.creme', fontSize: 12, fontWeight: 700, letterSpacing: '.02em', boxShadow: 2 }}>{rotulo}</Box>
        <Button size="small" startIcon={oculta ? <VisibilityOutlined /> : <VisibilityOffOutlined />} onClick={() => e.alternarSecao(secao)}
          sx={{ ...flutuante, ...(oculta ? { bgcolor: AMARELO } : {}) }}>
          {oculta ? 'Mostrar seção' : 'Ocultar seção'}
        </Button>
      </Stack>
      {oculta && (
        <Box sx={{ position: 'absolute', inset: -6, zIndex: 10, display: 'grid', placeItems: 'center', borderRadius: 5, pointerEvents: 'none',
          background: 'repeating-linear-gradient(135deg, rgba(255,253,249,.72) 0 12px, rgba(239,232,223,.72) 12px 24px)' }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', px: 2, py: 1, borderRadius: 999, bgcolor: 'marca.marrom-950', color: 'marca.creme', fontSize: 14, fontWeight: 600, boxShadow: 3 }}>
            <VisibilityOffOutlined sx={{ fontSize: 18 }} /><span>Oculta no site</span>
          </Stack>
        </Box>
      )}
      <Box sx={{ opacity: oculta ? 0.45 : 1, filter: oculta ? 'grayscale(.6)' : 'none', transition: 'opacity .25s, filter .25s' }}>{children}</Box>
    </Box>
  );
}

/** Reduz a foto no navegador (até 2000 px, JPEG) para caber no limite de envio. */
export async function reduzirFoto(arquivo: File): Promise<Blob> {
  const bitmap = await createImageBitmap(arquivo).catch(() => null);
  if (!bitmap) return arquivo;
  const escala = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  if (escala === 1 && arquivo.size < 1.5 * 1024 * 1024) return arquivo;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise(r => canvas.toBlob(b => r(b ?? arquivo), 'image/jpeg', 0.88));
}
