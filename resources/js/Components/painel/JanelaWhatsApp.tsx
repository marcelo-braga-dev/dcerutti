import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { usePage } from '@inertiajs/react';
import { Alert, Badge, Box, Button, CircularProgress, Dialog, IconButton, Stack, Tooltip, Typography, useMediaQuery, useTheme } from '@mui/material';
import { Close, OpenInFull, WhatsApp } from '@mui/icons-material';
import { getJson, postJson } from '@/lib/http';
import type { DadosDoChat } from './conversas/Chat';
import { COR, tomDoNumero } from '@/lib/cor-numero';
import { buscaDe, semQueda, SEM_FILTRO, type Filtros, type Pronto, type Resultado } from './conversas/tipos';

const Chat = lazy(() => import('./conversas/Chat'));
const PAGINA = '/painel/conversas';
const ABRIR = 'abrir-whatsapp';

/** O que abrir: uma conversa, um telefone (acha ou começa a conversa) ou só o chat. `url` é o mesmo no WhatsApp de fora. */
type Pedido = { conversa?: number; telefone?: string; pronto?: Pronto | null; url?: string };

/** Abre o chat por cima da página. */
export const abrirWhatsApp = (p: Pedido = {}) => window.dispatchEvent(new CustomEvent<Pedido>(ABRIR, { detail: p }));

let guardado: Pedido | null = null;
/** Pedido e condicional novos: o chat abre na página seguinte, já com o texto e a imagem. */
export const abrirWhatsAppNaProximaPagina = (p: Pedido) => { guardado = p; };

/** O que um link do WhatsApp pede; `null` se o link não é do WhatsApp. */
function doLink(a: HTMLAnchorElement): Pedido | null {
  const p = new URL(a.href).searchParams;
  if (a.getAttribute('href')!.startsWith(`${PAGINA}?`)) return p.get('c') ? { conversa: Number(p.get('c')) } : null;
  const texto = p.get('text') ?? '';
  return { telefone: p.get('phone') ?? undefined, url: a.href, pronto: texto ? { texto, saudacao: a.dataset.saudacao !== undefined } : null };
}

// Quem espera resposta: um valor só para o ícone e o menu, renovado sem trocar de página.
let esperando: number | null = null;
const interessados = new Set<() => void>();
const contar = (n: number | null) => { if (n !== esperando) { esperando = n; interessados.forEach(f => f()); } };
const assinar = (f: () => void) => { interessados.add(f); return () => { interessados.delete(f); }; };

/** Quantas pessoas esperam resposta agora; null = a pessoa não atende por nenhum número conectado. */
export function useEsperandoWhatsApp() {
  const daPagina = usePage().props.esperandoWhatsApp;
  const agora = useSyncExternalStore(assinar, () => esperando, () => daPagina);
  return daPagina === null ? null : agora ?? daPagina;
}

/** O ícone do WhatsApp no alto do painel e do caixa, com quem espera resposta. */
export function BotaoWhatsApp({ cor = 'whatsapp.main' }: { cor?: string }) {
  const n = useEsperandoWhatsApp();
  if (n === null) return null;
  return (
    <Tooltip title="WhatsApp da loja" arrow>
      <IconButton onClick={() => abrirWhatsApp()} aria-haspopup="dialog" aria-label={n ? `WhatsApp: ${n} ${n === 1 ? 'pessoa espera' : 'pessoas esperam'} resposta` : 'WhatsApp'}>
        <Badge badgeContent={n} max={99} color="error"><WhatsApp sx={{ color: cor }} /></Badge>
      </IconButton>
    </Tooltip>
  );
}

// A janela reabre onde a pessoa parou, mesmo em outra página.
let ultimos: { de: string; filtros: Filtros } | null = null;

/**
 * Montada no painel e no caixa. Com um número ligado ao painel, **todo** link do WhatsApp destas telas abre aqui: o texto
 * vai para o campo de escrever e nada sai sem conferir. Só um link com `data-fora` abre o WhatsApp de fora.
 */
export function JanelaWhatsApp() {
  const { esperandoWhatsApp, enviaWhatsApp, usuario } = usePage().props;
  const caminho = usePage().url.split('?')[0];
  const ligado = esperandoWhatsApp !== null && caminho !== PAGINA;
  const eu = usuario?.id ?? '';
  const [aberto, setAberto] = useState<(Pedido & { n: number }) | null>(null);

  useEffect(() => { contar(esperandoWhatsApp); }, [esperandoWhatsApp]);
  useEffect(() => {
    if (!ligado) return;
    const conferir = () => { if (!document.hidden) getJson<{ ok: boolean; esperando?: number }>('/api/whatsapp/contador').then(r => { if (r.ok) contar(r.esperando ?? 0); }).catch(() => {}); };
    const t = setInterval(conferir, 20_000);
    document.addEventListener('visibilitychange', conferir);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', conferir); };
  }, [ligado]);
  useEffect(() => {
    if (!ligado) return;
    const abrir = (e: Event) => setAberto(a => ({ ...(e as CustomEvent<Pedido>).detail, n: (a?.n ?? 0) + 1 }));
    window.addEventListener(ABRIR, abrir);
    if (guardado) { abrirWhatsApp(guardado); guardado = null; }
    const aoClicar = (ev: MouseEvent) => {
      if (!enviaWhatsApp || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
      const a = ev.target instanceof Element ? ev.target.closest<HTMLAnchorElement>(`a[href^="https://api.whatsapp.com/send"], a[href^="${PAGINA}?"]`) : null;
      const p = a && a.dataset.fora === undefined ? doLink(a) : null;
      if (!p) return;
      ev.preventDefault();
      // O link de uma conversa não pode navegar; nos outros, o clique segue para quem registra o contato.
      if (p.conversa) ev.stopPropagation();
      abrirWhatsApp(p);
    };
    document.addEventListener('click', aoClicar, true);
    return () => { window.removeEventListener(ABRIR, abrir); document.removeEventListener('click', aoClicar, true); };
  }, [ligado, enviaWhatsApp]);

  return aberto && ligado ? <Janela key={aberto.n} pedido={aberto} anterior={ultimos?.de === eu ? ultimos.filtros : null} guardar={f => { ultimos = { de: eu, filtros: f }; }} fechar={() => setAberto(null)} /> : null;
}

function Janela({ pedido, anterior, guardar, fechar }: { pedido: Pedido; anterior: Filtros | null; guardar: (f: Filtros) => void; fechar: () => void }) {
  const celular = useMediaQuery(useTheme().breakpoints.down('md'), { noSsr: true });
  const [dados, setDados] = useState<DadosDoChat | null>(null);
  const [erro, setErro] = useState<{ texto: string; recusado: boolean } | null>(null);
  const [onde, setOnde] = useState<Filtros>(SEM_FILTRO);
  const carregar = async (sem = false) => {
    setErro(null);
    let c = pedido.conversa ?? null;
    if (pedido.telefone && !sem) {
      const r = await semQueda(postJson<Resultado & { id?: number }>(`${PAGINA}/do-telefone`, { telefone: pedido.telefone }));
      if (!r.ok) { setErro({ texto: r.erro ?? 'Não foi possível abrir a conversa.', recusado: true }); return; }
      c = r.id!;
    }
    // Com um texto sem destino, a pessoa escolhe na lista; sem nada, volta para onde parou.
    const f = c ? { ...SEM_FILTRO, c } : sem || pedido.pronto ? { ...SEM_FILTRO, n: anterior?.n ?? null } : anterior ?? SEM_FILTRO;
    const r = await getJson<DadosDoChat & { ok?: boolean }>(`${PAGINA}/janela?${buscaDe(f)}`).catch(() => null);
    if (!r?.ok) { setErro({ texto: 'Não foi possível abrir as conversas. Confira a internet.', recusado: false }); return; }
    // Conversa que passou para outra pessoa: o servidor já abre a lista.
    const { filtros } = r;
    guardar(filtros);
    setOnde(filtros);
    setDados(r);
  };
  useEffect(() => { void carregar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const numero = dados?.tela.conexoes.find(x => x.numeroId === onde.n);
  const botao = { color: 'inherit', '&:hover': { bgcolor: 'rgba(255,255,255,.14)' } } as const;
  return (
    // Clicar fora não fecha: um áudio gravado ou uma foto escolhida se perderiam. O caixa escuta o teclado na página.
    <Dialog open fullScreen={celular} onClose={(_, motivo) => { if (motivo === 'escapeKeyDown') fechar(); }} onKeyDown={e => e.stopPropagation()} aria-labelledby="titulo-whatsapp" maxWidth={false}
      slotProps={{ paper: { style: tomDoNumero(numero?.cor), sx: celular ? {} : { width: 'min(1320px, 95vw)', height: 'min(880px, 93dvh)', maxHeight: 'none', m: 0, borderRadius: 2, boxShadow: '0 30px 80px -20px rgba(30,20,14,.55)' } } }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, pl: 2, pr: 1, height: 52, flexShrink: 0, background: COR.gradiente, color: '#fff' }}>
        <WhatsApp />
        <Typography id="titulo-whatsapp" component="h2" sx={{ flex: 1, fontSize: 17, fontWeight: 700 }}>WhatsApp{numero && ` · ${numero.apelido}`}</Typography>
        <Tooltip title="Abrir em página inteira" arrow><IconButton href={onde.c ? `${PAGINA}?c=${onde.c}` : onde.n ? `${PAGINA}?n=${onde.n}` : PAGINA} data-fora aria-label="Abrir em página inteira" sx={botao}><OpenInFull sx={{ fontSize: 20 }} /></IconButton></Tooltip>
        <Tooltip title="Fechar" arrow><IconButton onClick={fechar} aria-label="Fechar o WhatsApp" sx={botao}><Close /></IconButton></Tooltip>
      </Stack>
      <Box sx={{ flex: 1, minHeight: 0 }}>
        {erro ? (
          <Stack sx={{ p: 3, gap: 2, alignItems: 'flex-start' }}>
            <Alert severity={erro.recusado ? 'warning' : 'error'} sx={{ width: '100%' }}>{erro.texto}</Alert>
            <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap' }}>
              <Button variant="contained" onClick={() => void carregar()}>Tentar de novo</Button>
              {erro.recusado && <Button variant="outlined" onClick={() => void carregar(true)}>Ver as conversas</Button>}
              {erro.recusado && pedido.url && <Button component="a" href={pedido.url} target="_blank" rel="noopener" data-fora data-acao="nenhuma">Abrir no WhatsApp do aparelho</Button>}
            </Stack>
          </Stack>
        ) : (
          <Suspense fallback={<Carregando />}>{dados ? <Chat {...dados} janela pronto={pedido.pronto} linkFora={pedido.url} contar={contar} mudou={f => { guardar(f); setOnde(f); }} /> : <Carregando />}</Suspense>
        )}
      </Box>
    </Dialog>
  );
}

const Carregando = () => <Box role="status" aria-label="Carregando as conversas" sx={{ height: '100%', display: 'grid', placeItems: 'center' }}><CircularProgress color="secondary" /></Box>;
