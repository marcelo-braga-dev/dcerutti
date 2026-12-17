import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import {
  Alert, Badge, Box, Button, ButtonBase, Chip, Divider, Drawer, IconButton, ListItemIcon, ListItemText, Menu, MenuItem, Snackbar, Stack, Switch,
  ToggleButton, ToggleButtonGroup, Tooltip, Typography, useMediaQuery, type Theme,
} from '@mui/material';
import {
  ArrowBack, BrokenImageOutlined, CloseRounded, ContentCopyRounded, DesktopWindowsOutlined, KeyboardOutlined, MoreVert, OpenInNew, PhoneIphoneOutlined,
  PhotoCameraOutlined, RedoRounded, RestartAltRounded, TabletMacOutlined, UndoRounded, ViewSidebarOutlined, WebOutlined,
} from '@mui/icons-material';
import LojaLayout from '@/Layouts/LojaLayout';
import { ComTema } from '@/tema/ComTema';
import { DialogoLink, ProvedorEdicao, reduzirFoto, type GrupoDestinos } from '@/Components/loja/Editavel';
import { PaginaInicial, type DadosInicio } from '@/Components/loja/PaginaInicial';
import { PreviaDispositivo, type Dispositivo } from '@/Components/loja/PreviaDispositivo';
import { FotoCheia } from '@/Components/loja/Vitrine';
import { brl } from '@/lib/dinheiro';
import { CONTEUDO_INICIO_VAZIO, IMAGENS_INICIO, linkDe, normalizarConteudo, SECOES_INICIO, type CampoImagem, type ConteudoInicio, type Secao } from '@/lib/conteudo-inicio';
import { confirmar as pedirConfirmacao } from '@/lib/confirmar';

type Props = { dados: DadosInicio; conteudo: ConteudoInicio; destinos: GrupoDestinos[]; fotosPerdidas?: CampoImagem[] };
type Historico = { passado: ConteudoInicio[]; presente: ConteudoInicio; futuro: ConteudoInicio[] };
type Aviso = { ok: boolean; texto: string };

const ESCURO = '#1f1915';
const AMARELO = '#ffd86b';
const LIMITE_HISTORICO = 100;
/** Teclas seguidas no mesmo texto viram um passo só no Desfazer. */
const JUNTAR_MS = 1200;
const mac = typeof navigator !== 'undefined' && /Mac|iP(hone|ad)/.test(navigator.platform);
const tecla = (atalho: string) => atalho.replace('Mod', mac ? '⌘' : 'Ctrl');

const normalizado = (c: ConteudoInicio) => JSON.stringify(normalizarConteudo(c));

/** Quantas coisas mudaram entre dois conteúdos (cada texto, foto, link e seção conta uma). */
function contarMudancas(a: ConteudoInicio, b: ConteudoInicio): number {
  const x = normalizarConteudo(a);
  const y = normalizarConteudo(b);
  let n = 0;
  for (const k of ['textos', 'imagens', 'links'] as const) {
    for (const campo of new Set([...Object.keys(x[k]), ...Object.keys(y[k])])) if (x[k][campo] !== y[k][campo]) n++;
  }
  return n + (Object.keys(SECOES_INICIO) as Secao[]).filter(s => x.ocultas.includes(s) !== y.ocultas.includes(s)).length;
}

/**
 * Editor visual da página inicial. Barra escura com voltar, situação (salvo ou quantas alterações), prévia em
 * computador, tablet ou celular, desfazer e refazer (com atalhos) e Salvar; à esquerda, o painel com as seções (ir até
 * ela, mostrar ou ocultar), as fotos do banner e os códigos de texto; no centro, a página como na loja, num iframe na
 * largura escolhida. Os links não navegam durante a edição.
 */
export default function EditarInicio(props: Props) {
  // O tema vem antes do editor: ele usa os pontos de quebra do tema (useMediaQuery).
  return <ComTema area="loja"><Editor {...props} /></ComTema>;
}

function Editor({ dados, conteudo: inicial, destinos, fotosPerdidas = [] }: Props) {
  const [salvo, setSalvo] = useState(inicial);
  const [hist, setHist] = useState<Historico>({ passado: [], presente: inicial, futuro: [] });
  const conteudo = hist.presente;
  const [versao, setVersao] = useState(0);
  const [enviando, setEnviando] = useState<CampoImagem | null>(null);
  const [link, setLink] = useState<{ campo: string; rotulo: string } | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [dispositivo, setDispositivo] = useState<Dispositivo>('computador');
  const [painel, setPainel] = useState(true);
  const [gaveta, setGaveta] = useState(false);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [atalhos, setAtalhos] = useState(false);
  const [doc, setDoc] = useState<Document | null>(null);
  const grande = useMediaQuery((t: Theme) => t.breakpoints.up('lg'), { noSsr: true });
  const medio = useMediaQuery((t: Theme) => t.breakpoints.up('md'), { noSsr: true });
  const arquivo = useRef<HTMLInputElement>(null);
  const alvo = useRef<CampoImagem | null>(null);
  const ultimo = useRef<{ grupo: string | null; quando: number }>({ grupo: null, quando: 0 });

  const mudancas = contarMudancas(conteudo, salvo);
  const mudou = mudancas > 0;
  const perdidas = fotosPerdidas.filter(c => conteudo.imagens[c] && conteudo.imagens[c] === inicial.imagens[c]);

  useEffect(() => {
    if (!mudou) return;
    const segurar = (ev: BeforeUnloadEvent) => ev.preventDefault();
    window.addEventListener('beforeunload', segurar);
    return () => window.removeEventListener('beforeunload', segurar);
  }, [mudou]);

  /** Aplica uma mudança e guarda o passo no histórico. `grupo`: mudanças seguidas do mesmo grupo viram um passo só. */
  const mudar = useCallback((f: (c: ConteudoInicio) => ConteudoInicio, grupo: string | null = null) => {
    const agora = Date.now();
    const juntar = grupo !== null && ultimo.current.grupo === grupo && agora - ultimo.current.quando < JUNTAR_MS;
    ultimo.current = { grupo, quando: agora };
    setHist(h => {
      const novo = f(h.presente);
      if (normalizado(novo) === normalizado(h.presente) && !juntar) return { ...h, presente: novo };
      return { passado: juntar ? h.passado : [...h.passado, h.presente].slice(-LIMITE_HISTORICO), presente: novo, futuro: [] };
    });
  }, []);
  /** Troca o conteúdo inteiro (desfazer, refazer, descartar, padrão) e reescreve os textos na página. */
  const reescrever = () => { ultimo.current = { grupo: null, quando: 0 }; setVersao(v => v + 1); };
  const desfazer = () => { if (!hist.passado.length) return; setHist(h => h.passado.length ? { passado: h.passado.slice(0, -1), presente: h.passado.at(-1)!, futuro: [h.presente, ...h.futuro] } : h); reescrever(); };
  const refazer = () => { if (!hist.futuro.length) return; setHist(h => h.futuro.length ? { passado: [...h.passado, h.presente], presente: h.futuro[0], futuro: h.futuro.slice(1) } : h); reescrever(); };
  const trocarTudo = (c: ConteudoInicio) => { mudar(() => c); reescrever(); };

  const enviarFoto = async (campo: CampoImagem, f: File) => {
    setEnviando(campo);
    try {
      const fd = new FormData();
      fd.set('arquivo', await reduzirFoto(f), 'foto.jpg');
      const xsrf = decodeURIComponent(document.cookie.split('; ').find(c => c.startsWith('XSRF-TOKEN='))?.split('=')[1] ?? '');
      const r = await fetch('/editar/inicio/imagem', { method: 'POST', body: fd, credentials: 'same-origin', headers: { 'X-XSRF-TOKEN': xsrf, Accept: 'application/json' } }).then(x => x.json());
      if (r.ok) mudar(c => ({ ...c, imagens: { ...c.imagens, [campo]: r.url } }));
      else setAviso({ ok: false, texto: r.erro });
    } catch {
      setAviso({ ok: false, texto: 'Não foi possível enviar a foto. Tente de novo.' });
    } finally {
      setEnviando(null);
    }
  };
  const escolherFoto = (campo: CampoImagem) => { alvo.current = campo; arquivo.current?.click(); };
  const usarAutomatica = (campo: CampoImagem) => mudar(c => { const imagens = { ...c.imagens }; delete imagens[campo]; return { ...c, imagens }; });
  const alternarSecao = (s: Secao) => mudar(c => ({ ...c, ocultas: c.ocultas.includes(s) ? c.ocultas.filter(x => x !== s) : [...c.ocultas, s] }));

  const edicao = {
    conteudo, versao, enviando, perdidas,
    mudarTexto: (campo: string, valor: string) => mudar(c => ({ ...c, textos: { ...c.textos, [campo]: valor } }), `texto:${campo}`),
    trocarImagem: escolherFoto,
    soltarImagem: (campo: CampoImagem, f: File) => { void enviarFoto(campo, f); },
    usarAutomatica,
    abrirLink: (campo: string, rotulo: string) => setLink({ campo, rotulo }),
    alternarSecao,
  };
  const escolherLink = (campo: string, destino: string) => {
    mudar(c => { const links = { ...c.links }; if (destino) links[campo] = destino; else delete links[campo]; return { ...c, links }; });
    setLink(null);
  };

  const salvar = () => {
    if (!mudou || salvando || enviando) return;
    const novo = normalizarConteudo(conteudo);
    setSalvando(true);
    router.put('/editar/inicio', novo as never, {
      preserveScroll: true, preserveState: true,
      onSuccess: () => { setSalvo(novo); setHist(h => ({ ...h, presente: novo })); reescrever(); setAviso({ ok: true, texto: 'Página salva. Já está no ar.' }); },
      onError: e => setAviso({ ok: false, texto: e.erro ?? 'Não foi possível salvar. Tente de novo.' }),
      onFinish: () => setSalvando(false),
    });
  };
  const voltarAoPadrao = async () => {
    setMenu(null);
    if (await pedirConfirmacao({ titulo: 'Voltar a página ao padrão?', texto: 'Textos, fotos, links e seções voltam ao padrão. Dá para desfazer, e só vale quando você salvar.', acao: 'Voltar ao padrão' })) trocarTudo(CONTEUDO_INICIO_VAZIO);
  };
  const descartar = () => { setMenu(null); trocarTudo(salvo); };

  // Atalhos: valem no editor e dentro da prévia (o iframe tem a própria janela).
  const teclas = useRef<(ev: KeyboardEvent) => void>(() => {});
  teclas.current = ev => {
    if (!(ev.metaKey || ev.ctrlKey) || ev.altKey) return;
    const k = ev.key.toLowerCase();
    if (k === 's') { ev.preventDefault(); salvar(); }
    else if (k === 'z' && !ev.shiftKey) { ev.preventDefault(); desfazer(); }
    else if ((k === 'z' && ev.shiftKey) || k === 'y') { ev.preventDefault(); refazer(); }
  };
  useEffect(() => {
    const ouvir = (ev: KeyboardEvent) => teclas.current(ev);
    const janelas = [window, doc?.defaultView].filter((j): j is Window & typeof globalThis => !!j);
    janelas.forEach(j => j.addEventListener('keydown', ouvir));
    return () => janelas.forEach(j => j.removeEventListener('keydown', ouvir));
  }, [doc]);

  // Seções que existem na página agora (algumas só aparecem com peças) e a que está na tela.
  const [presentes, setPresentes] = useState<Secao[]>([]);
  const [ativa, setAtiva] = useState<Secao | 'banner'>('banner');
  useEffect(() => {
    if (!doc) return;
    const ler = () => setPresentes([...doc.querySelectorAll<HTMLElement>('[data-secao]')].map(el => el.dataset.secao as Secao));
    ler();
    const t = setTimeout(ler, 400);
    return () => clearTimeout(t);
  }, [doc, conteudo.ocultas]);
  useEffect(() => {
    const janela = doc?.defaultView;
    if (!doc || !janela) return;
    let quadro = 0;
    const ver = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        let atual: Secao | 'banner' = 'banner';
        doc.querySelectorAll<HTMLElement>('[data-secao]').forEach(el => { if (el.getBoundingClientRect().top < janela.innerHeight * 0.4) atual = el.dataset.secao as Secao; });
        setAtiva(atual);
      });
    };
    janela.addEventListener('scroll', ver, { passive: true });
    return () => { janela.removeEventListener('scroll', ver); cancelAnimationFrame(quadro); };
  }, [doc]);
  const irPara = (s: Secao | 'banner') => {
    setGaveta(false);
    if (s === 'banner') doc?.defaultView?.scrollTo({ top: 0, behavior: 'smooth' });
    else doc?.getElementById(`secao-${s}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const painelAberto = grande ? painel : gaveta;
  const alternarPainel = () => (grande ? setPainel(p => !p) : setGaveta(g => !g));
  const lateral = (
    <PainelLateral
      conteudo={conteudo} dados={dados} presentes={presentes} ativa={ativa} perdidas={perdidas} enviando={enviando}
      irPara={irPara} alternarSecao={alternarSecao} trocarFoto={escolherFoto} usarAutomatica={usarAutomatica}
      fechar={grande ? undefined : () => setGaveta(false)} />
  );

  return (
    <>
      <Head title="Editar página inicial" />
      <ProvedorEdicao value={edicao}>
        <Box sx={{ height: '100dvh', display: 'flex', flexDirection: 'column', bgcolor: '#ebe5dd', overflow: 'hidden' }}>
          {/* Barra do editor */}
          <Box data-editor-ui component="header" sx={{ flexShrink: 0, zIndex: 3, bgcolor: ESCURO, color: 'marca.creme', borderBottom: '1px solid rgba(246,242,236,.08)' }}>
            <Stack direction="row" sx={{ height: 60, px: { xs: 1, sm: 1.5 }, alignItems: 'center', gap: { xs: 0.5, sm: 1 } }}>
              <Tooltip title="Voltar para Identidade visual">
                <IconButton href="/painel/identidade" aria-label="Voltar para Identidade visual" sx={claro}><ArrowBack /></IconButton>
              </Tooltip>
              <Tooltip title={painelAberto ? 'Esconder painel' : 'Mostrar painel'}>
                <IconButton onClick={alternarPainel} aria-label="Painel de seções" aria-pressed={painelAberto} sx={{ ...claro, ...(painelAberto ? { bgcolor: 'rgba(246,242,236,.12)' } : {}) }}>
                  <Badge color="error" variant="dot" invisible={!perdidas.length}><ViewSidebarOutlined /></Badge>
                </IconButton>
              </Tooltip>
              <Divider orientation="vertical" flexItem sx={{ borderColor: 'rgba(246,242,236,.12)', my: 1.5, mx: 0.5, display: { xs: 'none', sm: 'block' } }} />
              <Box sx={{ minWidth: 0, flex: { xs: 1, md: '0 1 auto' } }}>
                <Typography noWrap sx={{ fontSize: 15, fontWeight: 600, lineHeight: 1.2 }}>Página inicial</Typography>
                <Situacao salvando={salvando} mudancas={mudancas} />
              </Box>

              <Box sx={{ flex: 1, display: { xs: 'none', md: 'flex' }, justifyContent: 'center' }}>
                <ToggleButtonGroup exclusive size="small" value={dispositivo} onChange={(_, d: Dispositivo | null) => d && setDispositivo(d)} aria-label="Ver a página como"
                  sx={{ bgcolor: 'rgba(246,242,236,.07)', borderRadius: 999, p: 0.5, gap: 0.5, '& .MuiToggleButton-root': { border: 0, borderRadius: '999px !important', color: 'marca.areia', px: 1.5, height: 32, textTransform: 'none', gap: 0.75, fontSize: 13, '&.Mui-selected': { bgcolor: 'marca.creme', color: ESCURO, '&:hover': { bgcolor: 'marca.creme' } } } }}>
                  <ToggleButton value="computador" aria-label="Computador"><DesktopWindowsOutlined sx={{ fontSize: 18 }} /><Box component="span" sx={{ display: { xs: 'none', xl: 'inline' } }}>Computador</Box></ToggleButton>
                  <ToggleButton value="tablet" aria-label="Tablet"><TabletMacOutlined sx={{ fontSize: 18 }} /><Box component="span" sx={{ display: { xs: 'none', xl: 'inline' } }}>Tablet</Box></ToggleButton>
                  <ToggleButton value="celular" aria-label="Celular"><PhoneIphoneOutlined sx={{ fontSize: 18 }} /><Box component="span" sx={{ display: { xs: 'none', xl: 'inline' } }}>Celular</Box></ToggleButton>
                </ToggleButtonGroup>
              </Box>

              <Stack direction="row" sx={{ alignItems: 'center', gap: { xs: 0, sm: 0.5 } }}>
                <Tooltip title={`Desfazer (${tecla('Mod+Z')})`}><span><IconButton onClick={desfazer} disabled={!hist.passado.length || salvando} aria-label="Desfazer" sx={claro}><UndoRounded /></IconButton></span></Tooltip>
                <Tooltip title={`Refazer (${tecla('Mod+Shift+Z')})`}><span><IconButton onClick={refazer} disabled={!hist.futuro.length || salvando} aria-label="Refazer" sx={claro}><RedoRounded /></IconButton></span></Tooltip>
                <Tooltip title="Ver no site (nova aba)">
                  <IconButton component="a" href="/" target="_blank" rel="noopener" aria-label="Ver no site" sx={{ ...claro, display: { xs: 'none', sm: 'inline-flex' } }}><OpenInNew fontSize="small" /></IconButton>
                </Tooltip>
                <Tooltip title="Mais opções"><IconButton onClick={e => setMenu(e.currentTarget)} aria-label="Mais opções" aria-haspopup="menu" sx={claro}><MoreVert /></IconButton></Tooltip>
                <Tooltip title={`Salvar (${tecla('Mod+S')})`}>
                  <span>
                    <Button onClick={salvar} disabled={!mudou || salvando || !!enviando} variant="contained" disableElevation
                      sx={{ ml: { xs: 0.5, sm: 1 }, height: 38, borderRadius: 999, px: { xs: 2, sm: 2.75 }, bgcolor: AMARELO, color: ESCURO, fontWeight: 700, textTransform: 'none', fontSize: 14,
                        '&:hover': { bgcolor: '#ffe28f' }, '&.Mui-disabled': { bgcolor: 'rgba(246,242,236,.1)', color: 'rgba(246,242,236,.4)' } }}>
                      {salvando ? 'Salvando…' : 'Salvar'}
                    </Button>
                  </span>
                </Tooltip>
              </Stack>
            </Stack>
          </Box>

          <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { mt: 1, borderRadius: 3, minWidth: 260 } } }}>
            <MenuItem onClick={descartar} disabled={!mudou}><ListItemIcon><CloseRounded fontSize="small" /></ListItemIcon><ListItemText primary="Descartar alterações" secondary="Volta ao que está no site" /></MenuItem>
            <MenuItem onClick={voltarAoPadrao}><ListItemIcon><RestartAltRounded fontSize="small" /></ListItemIcon><ListItemText primary="Voltar ao padrão" secondary="Textos, fotos, links e seções" /></MenuItem>
            <Divider />
            <MenuItem component="a" href="/" target="_blank" rel="noopener" onClick={() => setMenu(null)} sx={{ display: { sm: 'none' } }}><ListItemIcon><OpenInNew fontSize="small" /></ListItemIcon><ListItemText primary="Ver no site" /></MenuItem>
            <MenuItem onClick={() => { setMenu(null); setAtalhos(true); }}><ListItemIcon><KeyboardOutlined fontSize="small" /></ListItemIcon><ListItemText primary="Atalhos e dicas" /></MenuItem>
          </Menu>

          {/* Painel + prévia */}
          <Box sx={{ flex: 1, minHeight: 0, display: 'flex' }}>
            {grande ? (
              <Box component="aside" aria-label="Painel do editor" sx={{ width: painel ? 320 : 0, flexShrink: 0, overflow: 'hidden', transition: 'width .3s cubic-bezier(.2,.8,.2,1)', bgcolor: 'background.paper', borderRight: painel ? 1 : 0, borderColor: 'divider' }}>
                <Box sx={{ width: 320, height: '100%' }}>{lateral}</Box>
              </Box>
            ) : (
              <Drawer open={gaveta} onClose={() => setGaveta(false)} slotProps={{ paper: { sx: { width: 'min(340px, 88vw)' } } }}>{lateral}</Drawer>
            )}
            <Box component="main" sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', p: dispositivo === 'computador' || !medio ? 0 : { md: 3 } }}>
              {perdidas.length > 0 && (
                <Alert severity="warning" icon={<BrokenImageOutlined />} sx={{ borderRadius: 0, flexShrink: 0, ...(dispositivo !== 'computador' && medio ? { borderRadius: 3, mb: 2 } : {}) }}>
                  {perdidas.length === 1 ? 'Uma foto salva no banner não foi encontrada no servidor' : `${perdidas.length} fotos salvas no banner não foram encontradas no servidor`}: a loja está mostrando a foto automática no lugar. Envie de novo e salve.
                </Alert>
              )}
              <Box sx={{ flex: 1, minHeight: 0 }}>
                <PreviaDispositivo dispositivo={medio ? dispositivo : 'computador'} aoCarregar={setDoc}>
                  <Box onClickCapture={e => { const el = e.target as HTMLElement; if (el.closest('a') && !el.closest('[data-editor-ui]')) { e.preventDefault(); e.stopPropagation(); } }} onSubmitCapture={e => e.preventDefault()}>
                    <LojaLayout estatico>
                      <PaginaInicial dados={dados} conteudo={conteudo} />
                    </LojaLayout>
                  </Box>
                </PreviaDispositivo>
              </Box>
            </Box>
          </Box>
        </Box>

        <input ref={arquivo} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden
          onChange={e => { const f = e.target.files?.[0]; const campo = alvo.current; e.target.value = ''; if (f && campo) void enviarFoto(campo, f); }} />
        {link && <DialogoLink key={link.campo} {...link} atual={linkDe(conteudo, link.campo)} destinos={destinos} aoEscolher={d => escolherLink(link.campo, d)} aoFechar={() => setLink(null)} />}
        <Atalhos aberto={atalhos} fechar={() => setAtalhos(false)} />
        <Snackbar open={!!aviso} onClose={(_, motivo) => { if (motivo !== 'clickaway') setAviso(null); }} autoHideDuration={aviso?.ok ? 4000 : null} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
          <Alert role={aviso?.ok ? 'status' : 'alert'} severity={aviso?.ok ? 'success' : 'error'} variant="filled" onClose={() => setAviso(null)} sx={{ borderRadius: 999, px: 2.5, boxShadow: 6, alignItems: 'center' }}>{aviso?.texto}</Alert>
        </Snackbar>
      </ProvedorEdicao>
    </>
  );
}

const claro = { color: 'marca.creme', '&:hover': { bgcolor: 'rgba(246,242,236,.1)' }, '&.Mui-disabled': { color: 'rgba(246,242,236,.3)' } } as const;

/** "Tudo salvo", "3 alterações não salvas" ou "Salvando…", com a bolinha de cor. */
function Situacao({ salvando, mudancas }: { salvando: boolean; mudancas: number }) {
  const [cor, texto] = salvando ? ['#93c5fd', 'Salvando…'] : mudancas ? [AMARELO, mudancas === 1 ? '1 alteração não salva' : `${mudancas} alterações não salvas`] : ['#86efac', 'Tudo salvo, já no ar'];
  return (
    <Stack direction="row" role="status" sx={{ alignItems: 'center', gap: 0.75, fontSize: 12, color: 'marca.areia', whiteSpace: 'nowrap' }}>
      <Box component="span" sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: cor, boxShadow: `0 0 0 3px ${cor}33`, ...(mudancas && !salvando ? { animation: 'pulsar 1.8s ease-in-out infinite', '@keyframes pulsar': { '50%': { boxShadow: `0 0 0 5px ${cor}22` } } } : {}) }} />
      <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{texto}</Box>
    </Stack>
  );
}

function Titulo({ children, extra }: { children: ReactNode; extra?: ReactNode }) {
  return (
    <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', px: 2.5, pt: 2.5, pb: 1 }}>
      <Typography sx={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'text.secondary' }}>{children}</Typography>
      {extra && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{extra}</Typography>}
    </Stack>
  );
}

/** Painel do editor: seções (ir até ela, mostrar ou ocultar), fotos do banner e os códigos que viram dados da loja. */
function PainelLateral({ conteudo, dados, presentes, ativa, perdidas, enviando, irPara, alternarSecao, trocarFoto, usarAutomatica, fechar }: {
  conteudo: ConteudoInicio; dados: DadosInicio; presentes: Secao[]; ativa: Secao | 'banner'; perdidas: CampoImagem[]; enviando: CampoImagem | null;
  irPara: (s: Secao | 'banner') => void; alternarSecao: (s: Secao) => void; trocarFoto: (c: CampoImagem) => void; usarAutomatica: (c: CampoImagem) => void; fechar?: () => void;
}) {
  const secoes = (Object.keys(SECOES_INICIO) as Secao[]).filter(s => presentes.includes(s));
  const visiveis = secoes.filter(s => !conteudo.ocultas.includes(s)).length;
  const item = (id: Secao | 'banner', rotulo: string, fim?: ReactNode, oculta = false) => (
    <Stack key={id} direction="row" sx={{ alignItems: 'center', mx: 1, borderRadius: 2, bgcolor: ativa === id ? 'marca.bege' : 'transparent', transition: 'background-color .2s', '&:hover': { bgcolor: ativa === id ? 'marca.bege' : 'action.hover' } }}>
      <ButtonBase onClick={() => irPara(id)} aria-current={ativa === id ? 'location' : undefined} sx={{ flex: 1, minWidth: 0, justifyContent: 'flex-start', gap: 1.25, px: 1.5, height: 40, borderRadius: 2, fontSize: 14, fontWeight: ativa === id ? 600 : 500, color: oculta ? 'text.disabled' : 'text.primary', textDecoration: oculta ? 'line-through' : 'none' }}>
        <Box component="span" sx={{ width: 6, height: 6, flexShrink: 0, borderRadius: '50%', bgcolor: ativa === id ? 'secondary.main' : oculta ? 'transparent' : 'marca.borda-forte', border: oculta ? 1 : 0, borderColor: 'text.disabled' }} />
        <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{rotulo}</Box>
      </ButtonBase>
      {fim}
    </Stack>
  );
  return (
    <Box sx={{ height: '100%', overflowY: 'auto', pb: 3 }}>
      {fechar && (
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', px: 2.5, pt: 2 }}>
          <Typography sx={{ fontWeight: 700 }}>Editor da página</Typography>
          <IconButton onClick={fechar} aria-label="Fechar painel"><CloseRounded /></IconButton>
        </Stack>
      )}
      <Titulo extra={secoes.length ? `${visiveis} de ${secoes.length} visíveis` : undefined}>Seções</Titulo>
      <Stack spacing={0.25}>
        {item('banner', 'Banner', <Chip label="Fixo" size="small" sx={{ mr: 1, height: 22, fontSize: 11 }} />)}
        {secoes.map(s => {
          const oculta = conteudo.ocultas.includes(s);
          return item(s, SECOES_INICIO[s], (
            <Tooltip title={oculta ? 'Mostrar no site' : 'Ocultar do site'} placement="right">
              <Switch size="small" checked={!oculta} onChange={() => alternarSecao(s)} slotProps={{ input: { 'aria-label': `Mostrar ${SECOES_INICIO[s]}` } }} sx={{ mr: 0.5 }} />
            </Tooltip>
          ), oculta);
        })}
      </Stack>
      <Typography sx={{ px: 2.5, pt: 1, fontSize: 12, color: 'text.secondary' }}>Seções sem peças no momento não aparecem na loja nem aqui.</Typography>

      <Divider sx={{ mt: 2.5 }} />
      <Titulo>Fotos do banner</Titulo>
      <Stack spacing={1} sx={{ px: 2 }}>
        {(Object.keys(IMAGENS_INICIO) as CampoImagem[]).map(campo => {
          const escolhida = conteudo.imagens[campo];
          const perdida = perdidas.includes(campo);
          return (
            <Stack key={campo} direction="row" spacing={1.5} sx={{ alignItems: 'center', p: 1, borderRadius: 3, border: 1, borderColor: perdida ? 'error.light' : 'divider', bgcolor: perdida ? 'rgba(184,70,47,.05)' : 'transparent' }}>
              <Box sx={{ position: 'relative', width: 48, height: 60, flexShrink: 0, borderRadius: 2, overflow: 'hidden', bgcolor: 'marca.bege' }}>
                <FotoCheia src={escolhida || dados.fotos[campo]} reserva={dados.fotos[campo]} sizes="48px" />
              </Box>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography noWrap sx={{ fontSize: 14, fontWeight: 600 }}>{IMAGENS_INICIO[campo].replace('Foto de ', '')}</Typography>
                <Typography noWrap sx={{ fontSize: 12, color: perdida ? 'error.main' : 'text.secondary' }}>
                  {perdida ? 'Não encontrada' : escolhida ? 'Foto escolhida' : 'Automática (do catálogo)'}
                </Typography>
                {escolhida && !perdida && <ButtonBase onClick={() => usarAutomatica(campo)} sx={{ fontSize: 12, color: 'secondary.main', fontWeight: 600, '&:hover': { textDecoration: 'underline' } }}>Usar automática</ButtonBase>}
              </Box>
              <Tooltip title="Trocar foto">
                <span>
                  <IconButton onClick={() => trocarFoto(campo)} disabled={enviando === campo} aria-label={`Trocar ${IMAGENS_INICIO[campo]}`} sx={{ border: 1, borderColor: 'divider' }}><PhotoCameraOutlined fontSize="small" /></IconButton>
                </span>
              </Tooltip>
            </Stack>
          );
        })}
      </Stack>
      <Typography sx={{ px: 2.5, pt: 1, fontSize: 12, color: 'text.secondary' }}>Dica: arraste uma foto do computador direto para cima do banner.</Typography>

      <Divider sx={{ mt: 2.5 }} />
      <Codigos modelos={dados.modelos} />
    </Box>
  );
}

/** Códigos que, dentro de um texto, viram os dados da loja. Um clique copia. */
function Codigos({ modelos }: { modelos: number }) {
  const { loja } = usePage().props;
  const [copiado, setCopiado] = useState<string | null>(null);
  const codigos = [
    { codigo: '{cidade}', exemplo: (loja?.cidadeCondicional ?? '').split('/')[0] || 'cidade do condicional' },
    { codigo: '{frete}', exemplo: loja?.frete?.gratisAcima ? `Frete grátis acima de ${brl(loja.frete.gratisAcima)}.` : 'Entrega combinada com você.' },
    { codigo: '{parcelas}', exemplo: String(loja?.parcelas ?? 0) },
    { codigo: '{modelos}', exemplo: String(modelos) },
  ];
  const copiar = (c: string) => { void navigator.clipboard?.writeText(c); setCopiado(c); setTimeout(() => setCopiado(x => (x === c ? null : x)), 1500); };
  return (
    <>
      <Titulo>Dados da loja nos textos</Titulo>
      <Stack spacing={0.5} sx={{ px: 1 }}>
        {codigos.map(c => (
          <ButtonBase key={c.codigo} onClick={() => copiar(c.codigo)} aria-label={`Copiar ${c.codigo}`} sx={{ justifyContent: 'space-between', gap: 1, px: 1.5, py: 1, borderRadius: 2, textAlign: 'left', '&:hover': { bgcolor: 'action.hover' }, '&:hover .copiar': { opacity: 1 } }}>
            <Box sx={{ minWidth: 0 }}>
              <Box component="code" sx={{ fontSize: 13, fontWeight: 600, color: 'secondary.main' }}>{c.codigo}</Box>
              <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>vira “{c.exemplo}”</Typography>
            </Box>
            <Typography className="copiar" sx={{ fontSize: 12, fontWeight: 600, color: copiado === c.codigo ? 'success.main' : 'text.secondary', opacity: copiado === c.codigo ? 1 : 0, transition: 'opacity .15s', display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
              {copiado === c.codigo ? 'Copiado' : <><ContentCopyRounded sx={{ fontSize: 14 }} />Copiar</>}
            </Typography>
          </ButtonBase>
        ))}
      </Stack>
    </>
  );
}

/** Janela com os atalhos de teclado e como editar. */
function Atalhos({ aberto, fechar }: { aberto: boolean; fechar: () => void }) {
  const linhas: [string, string][] = [
    ['Salvar', tecla('Mod+S')], ['Desfazer', tecla('Mod+Z')], ['Refazer', tecla('Mod+Shift+Z')], ['Terminar de editar um texto', 'Enter'],
  ];
  return (
    <Drawer anchor="right" open={aberto} onClose={fechar} slotProps={{ paper: { sx: { width: 'min(380px, 92vw)', p: 3 } } }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 700 }}>Atalhos e dicas</Typography>
        <IconButton onClick={fechar} aria-label="Fechar"><CloseRounded /></IconButton>
      </Stack>
      <Stack divider={<Divider />} sx={{ border: 1, borderColor: 'divider', borderRadius: 3 }}>
        {linhas.map(([o, k]) => (
          <Stack key={o} direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', px: 2, py: 1.25 }}>
            <Typography sx={{ fontSize: 14 }}>{o}</Typography>
            <Box component="kbd" sx={{ px: 1, py: 0.25, borderRadius: 1.5, border: 1, borderColor: 'divider', bgcolor: 'marca.bege', fontSize: 12, fontFamily: 'inherit', fontWeight: 600 }}>{k}</Box>
          </Stack>
        ))}
      </Stack>
      <Stack spacing={1.5} sx={{ mt: 3, color: 'text.secondary', fontSize: 14, '& b': { color: 'text.primary' } }}>
        <Stack direction="row" spacing={1.5}><WebOutlined fontSize="small" /><span><b>Textos</b> com contorno tracejado: clique e escreva. Vazio volta ao texto padrão.</span></Stack>
        <Stack direction="row" spacing={1.5}><PhotoCameraOutlined fontSize="small" /><span><b>Fotos</b>: “Trocar foto” ou arraste uma imagem para cima dela. A foto é reduzida antes de enviar.</span></Stack>
        <Stack direction="row" spacing={1.5}><OpenInNew fontSize="small" /><span><b>Link</b>: muda para onde o botão ou card leva. Endereços de fora abrem em outra aba.</span></Stack>
        <Stack direction="row" spacing={1.5}><ViewSidebarOutlined fontSize="small" /><span><b>Seções</b>: oculte pelo painel ou passando o mouse sobre ela na página.</span></Stack>
      </Stack>
    </Drawer>
  );
}
