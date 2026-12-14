import { useEffect, useRef, useState, type ReactNode } from 'react';
import { router, usePage } from '@inertiajs/react';
import { flushSync } from 'react-dom';
import {
  AppBar, Avatar, Badge, Box, CircularProgress, Button, Collapse, Divider, Drawer, IconButton, InputBase, List, ListItemButton, ListItemIcon, ListItemText, ListSubheader, Popover, Stack, Toolbar, Tooltip, Typography,
  useMediaQuery, useTheme,
} from '@mui/material';
import {
  AccountCircle, Campaign, ExpandMore, Groups, HelpOutlined, Home, Inventory2, Logout, Menu as MenuIcone, Notifications, OpenInNew, PointOfSale, ReceiptLong,
  Settings, Storefront, SupportAgent, ChevronLeft, ChevronRight, Search, Close, Badge as IconeEquipe, Person } from '@mui/icons-material';
import { ComTema } from '@/tema/ComTema';
import { BotaoWhatsApp, JanelaWhatsApp, useEsperandoWhatsApp } from '@/Components/painel/JanelaWhatsApp';
import { SinalEquipe } from '@/Components/painel/SinalEquipe';
import { menuDoPainel, paginaAtiva, type ItemMenu, type Pagina } from '@/lib/menu-painel';
import { BuscaPainel } from '@/Components/painel/BuscaPainel';
import { ETAPAS } from '@/lib/etapa-pedido';

const ICONES: Record<string, typeof Home> = {
  inicio: Home, caixa: PointOfSale, atendimento: SupportAgent, pedidos: ReceiptLong, clientes: Groups, divulgacao: Campaign,
  produtos: Inventory2, equipe: IconeEquipe, configuracoes: Settings, tutorial: HelpOutlined,
};
const LARGURA = 256;
const RECOLHIDA = 76;

/** Painel da equipe (D-35): menu lateral com grupos e submenus, recolhível no computador e em gaveta no celular. */
/** Contador de pedidos novos (docs/31): na cor do "Novo" dos pedidos, com um anel que pulsa para chamar a atenção. */
const estiloUrgente = {
  bgcolor: ETAPAS.novo.cor.forte, color: '#fff', boxShadow: `0 0 0 0 ${ETAPAS.novo.cor.forte}`,
  animation: 'contadorUrgente 1.8s ease-out infinite',
  '@keyframes contadorUrgente': { '0%': { boxShadow: '0 0 0 0 rgba(47,111,196,.75)' }, '70%': { boxShadow: '0 0 0 7px rgba(47,111,196,0)' }, '100%': { boxShadow: '0 0 0 0 rgba(47,111,196,0)' } },
  '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
} as const;

/** `cheia`: a página ocupa toda a área, sem margens (Conversas). */
export default function PainelLayout({ titulo, acoes, cheia, children }: { titulo?: string; acoes?: ReactNode; cheia?: boolean; children: ReactNode }) {
  return (
    <ComTema area="painel">
      <SinalEquipe />
      <JanelaWhatsApp />
      <Moldura titulo={titulo} acoes={acoes} cheia={cheia}>{children}</Moldura>
    </ComTema>
  );
}

function Moldura({ titulo, acoes, cheia, children }: { titulo?: string; acoes?: ReactNode; cheia?: boolean; children: ReactNode }) {
  const { usuario, painel, identidade, menuRecolhido } = usePage().props as ReturnType<typeof usePage>['props'] & { menuRecolhido?: boolean };
  const caminho = usePage().url.split('?')[0];
  const tema = useTheme();
  const computador = useMediaQuery(tema.breakpoints.up('md'), { noSsr: true });
  const [aberta, setAberta] = useState(false);
  const botaoMenu = useRef<HTMLButtonElement>(null);
  const [perfil, setPerfil] = useState<HTMLElement | null>(null);
  const [recolhida, setRecolhida] = useState(!!menuRecolhido);
  const gestor = !!usuario?.permissoes.verTudo;
  const esperando = useEsperandoWhatsApp();
  const menu = menuDoPainel(gestor, painel?.pendentes ?? 0, { atendimento: painel?.atendimento ? { fila: painel.fila ?? 0 } : null, vitrines: painel?.vitrines, pagamentos: painel?.pagamentos, avisos: painel?.avisos ?? 0, conversas: esperando, catalogo: usuario?.permissoes.catalogo, cupons: usuario?.permissoes.cupons });
  const ativo = paginaAtiva(menu, caminho);
  // Grupos abertos: o da página aberta sempre abre ao chegar; os outros ficam como a pessoa deixou (no navegador).
  // Menu em sanfona: abre só o grupo da página atual; abrir outro grupo fecha o anterior (nada fica guardado).
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set(ativo?.item.filhos ? [ativo.item.chave] : []));
  useEffect(() => { setAbertos(new Set(ativo?.item.filhos ? [ativo.item.chave] : [])); }, [caminho]); // eslint-disable-line react-hooks/exhaustive-deps
  const alternarGrupo = (chave: string) => setAbertos(a => (a.has(chave) ? new Set() : new Set([chave])));
  const [flutuante, setFlutuante] = useState<{ item: ItemMenu; ancora: HTMLElement } | null>(null);
  const [busca, setBusca] = useState(false);
  // Atalhos (docs/31, P9), fora de campos de texto: "/" busca, "n" novo pedido.
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || /input|textarea|select/i.test(alvo.tagName) || alvo.isContentEditable || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      if (e.key === '/') { e.preventDefault(); setBusca(true); }
      else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); router.visit('/painel/pedidos/novo'); }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);
  const estreita = computador && recolhida;
  const largura = estreita ? RECOLHIDA : LARGURA;
  // Recolher lembra pelo cookie: a próxima página já vem do servidor do jeito certo, sem piscar.
  const alternar = () => {
    const novo = !recolhida;
    setRecolhida(novo);
    document.cookie = `menu-recolhido=${novo ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`;
  };
  const fechar = () => { setAberta(false); setTimeout(() => botaoMenu.current?.focus(), 0); };
  useEffect(() => router.on('navigate', () => { setAberta(false); setFlutuante(null); }), []);
  // Como o loading.tsx do original: ao abrir outra página, a atual sai da tela na hora (nada de clicar em algo que
  // já está de saída). Recarga parcial, filtro que preserva o estado e envio de formulário não contam.
  const [trocando, setTrocando] = useState(false);
  useEffect(() => {
    const tiraInicio = router.on('start', e => {
      const v = e.detail.visit;
      if (v.method !== 'get' || v.only.length > 0 || v.preserveState === true || v.prefetch) return;
      if (new URL(String(v.url), location.href).pathname === location.pathname) return;
      flushSync(() => setTrocando(true));
    });
    const tiraFim = router.on('finish', () => setTrocando(false));
    return () => { tiraInicio(); tiraFim(); };
  }, []);

  const corItem = { borderRadius: 2, mx: 1, mb: 0.25, color: 'primary.contrastText', '&.Mui-selected': { bgcolor: 'rgba(255,255,255,.14)', '&:hover': { bgcolor: 'rgba(255,255,255,.18)' } }, '&:hover': { bgcolor: 'rgba(255,255,255,.08)' } } as const;
  const icone = (i: ItemMenu, compacto: boolean, mostrarContador: boolean) => {
    const Icone = ICONES[i.icone] ?? Home;
    return (
      <ListItemIcon sx={{ minWidth: compacto ? 0 : 38, color: 'inherit' }}>
        <Badge color="secondary" badgeContent={i.contador} invisible={!mostrarContador || !i.contador} max={99} sx={i.urgente ? { '& .MuiBadge-badge': { ...estiloUrgente, fontWeight: 800 } } : undefined}><Icone fontSize="small" /></Badge>
      </ListItemIcon>
    );
  };
  const contador = (n?: number, urgente = false) => (n ? <Box component="span" title={urgente ? `${n} ${n === 1 ? 'pedido novo' : 'pedidos novos'}` : undefined} sx={{ ml: 1, minWidth: 22, height: 20, px: 0.75, borderRadius: 99, bgcolor: 'secondary.main', color: 'secondary.contrastText', fontSize: 11, fontWeight: 700, display: 'inline-grid', placeItems: 'center', ...(urgente ? { ...estiloUrgente, fontWeight: 800 } : {}) }}>{n > 99 ? '99+' : n}</Box> : null);
  const linkPagina = (p: Pagina, filho: boolean) => {
    const atual = ativo?.pagina.href === p.href;
    return (
      <ListItemButton key={p.href} href={p.href} selected={atual} aria-current={atual ? 'page' : undefined}
        sx={{ ...corItem, ...(filho ? { pl: 6.25, py: 0.6, minHeight: 36, color: atual ? 'primary.contrastText' : 'rgba(246,242,236,.78)', '&.Mui-selected': { bgcolor: 'rgba(255,255,255,.12)', fontWeight: 600 }, position: 'relative', '&::before': { content: '""', position: 'absolute', left: 30, top: 0, bottom: 0, width: '1px', bgcolor: 'rgba(255,255,255,.14)' }, ...(atual ? { '&::after': { content: '""', position: 'absolute', left: 29, top: 8, bottom: 8, width: 3, borderRadius: 2, bgcolor: 'secondary.light' } } : {}) } : {}) }}>
        <ListItemText primary={p.rotulo} slotProps={{ primary: { sx: { fontSize: filho ? 13.5 : 14, fontWeight: atual ? 600 : 400 } } }} />
        {contador(p.contador, p.urgente)}
      </ListItemButton>
    );
  };
  const item = (i: ItemMenu, compacto: boolean) => {
    // Item direto.
    if (!i.filhos) {
      const atual = ativo?.item.chave === i.chave;
      const botao = (
        <ListItemButton key={i.chave} href={i.href ?? "/painel"} selected={atual} aria-current={atual ? 'page' : undefined} aria-label={compacto ? i.rotulo : undefined} sx={{ ...corItem, justifyContent: compacto ? 'center' : 'flex-start' }}>
          {icone(i, compacto, true)}
          {!compacto && <ListItemText primary={i.rotulo} slotProps={{ primary: { sx: { fontSize: 14 } } }} />}
          {!compacto && i.telaPropria && <OpenInNew sx={{ fontSize: 15, opacity: 0.6 }} />}
        </ListItemButton>
      );
      return compacto ? <Tooltip key={i.chave} title={i.rotulo} placement="right">{botao}</Tooltip> : botao;
    }
    const temAtivo = ativo?.item.chave === i.chave;
    // Faixa recolhida: o ícone abre o submenu flutuante ao lado.
    if (compacto)
      return (
        <Tooltip key={i.chave} title={i.rotulo} placement="right">
          <ListItemButton selected={temAtivo} onClick={e => setFlutuante({ item: i, ancora: e.currentTarget })} aria-label={i.rotulo} aria-haspopup="true" aria-expanded={flutuante?.item.chave === i.chave}
            sx={{ ...corItem, justifyContent: 'center' }}>
            {icone(i, true, true)}
          </ListItemButton>
        </Tooltip>
      );
    const aberto = abertos.has(i.chave);
    const id = `submenu-${i.chave}`;
    return (
      <Box key={i.chave}>
        <ListItemButton onClick={() => alternarGrupo(i.chave)} aria-expanded={aberto} aria-controls={id}
          sx={{ ...corItem, ...(temAtivo && !aberto ? { bgcolor: 'rgba(255,255,255,.08)' } : {}) }}>
          {icone(i, false, false)}
          <ListItemText primary={i.rotulo} slotProps={{ primary: { sx: { fontSize: 14, fontWeight: temAtivo ? 600 : 400 } } }} />
          {!aberto && contador(i.contador, i.urgente)}
          <ExpandMore sx={{ fontSize: 18, ml: 0.5, opacity: 0.7, transition: 'transform .25s', transform: aberto ? 'rotate(180deg)' : 'none' }} />
        </ListItemButton>
        <Collapse in={aberto} timeout="auto" unmountOnExit>
          <List id={id} dense disablePadding sx={{ pb: 0.75 }}>{i.filhos.map(p => linkPagina(p, true))}</List>
        </Collapse>
      </Box>
    );
  };
  const navegacao = (compacto: boolean) => (
    <Box component="nav" aria-label="Painel" sx={{ flex: 1, minHeight: 0, overflowY: 'auto', pb: 2, scrollbarWidth: 'thin', scrollbarColor: 'rgba(255,255,255,.2) transparent' }}>
      {menu.map((s, k) => (
        <List key={k} dense subheader={s.titulo && !compacto ? <ListSubheader disableSticky sx={{ bgcolor: 'transparent', color: 'marca.areia', lineHeight: '32px', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, mt: 0.5 }}>{s.titulo}</ListSubheader> : undefined}
          sx={compacto && k > 0 ? { borderTop: '1px solid rgba(255,255,255,.1)', mx: 1.5 } : undefined}>
          {s.itens.map(i => item(i, compacto))}
        </List>
      ))}
    </Box>
  );
  const submenuFlutuante = (
    <Popover open={!!flutuante} anchorEl={flutuante?.ancora} onClose={() => setFlutuante(null)} anchorOrigin={{ vertical: 'top', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      slotProps={{ paper: { sx: { ml: 1, minWidth: 220, py: 1, bgcolor: 'primary.main', color: 'primary.contrastText', borderRadius: 2.5, boxShadow: '0 18px 40px -16px rgba(0,0,0,.5)' } } }}>
      {flutuante && (
        <Box component="nav" aria-label={`Submenu de ${flutuante.item.rotulo}`}>
          <Typography sx={{ px: 2, pt: 0.5, pb: 1, fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, color: 'marca.areia' }}>{flutuante.item.rotulo}</Typography>
          <List dense disablePadding onClick={() => setFlutuante(null)}>
            {flutuante.item.filhos?.map(p => linkPagina(p, false))}
          </List>
        </Box>
      )}
    </Popover>
  );
  const rodape = (compacto: boolean) => (
    <>
      <Divider sx={{ borderColor: 'rgba(255,255,255,.12)' }} />
      <List dense>
        <ListItemButton component="button" onClick={() => router.post('/sair')} aria-label="Sair" sx={{ mx: 1, borderRadius: 2, color: 'inherit', width: 'calc(100% - 16px)', justifyContent: compacto ? 'center' : 'flex-start' }}>
          <ListItemIcon sx={{ minWidth: compacto ? 0 : 40, color: 'inherit' }}><Logout fontSize="small" /></ListItemIcon>
          {!compacto && <ListItemText primary="Sair" secondary={usuario?.nome} slotProps={{ secondary: { sx: { color: 'marca.areia' } } }} />}
        </ListItemButton>
      </List>
    </>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100dvh', bgcolor: 'background.default' }}>
      {computador && (
        <Box component="aside" sx={{ width: largura, flexShrink: 0, position: 'sticky', top: 0, height: '100dvh', display: 'flex', flexDirection: 'column', bgcolor: 'primary.main', color: 'primary.contrastText', transition: 'width .2s', overflow: 'hidden' }}>
          <Toolbar sx={{ justifyContent: estreita ? 'center' : 'space-between', px: 2, flexShrink: 0 }}>
            {!estreita && <Box component="img" src={identidade.logoClara.url} alt={identidade.nome} sx={{ height: 34 }} />}
            <IconButton onClick={alternar} sx={{ color: 'inherit' }} aria-label={recolhida ? 'Expandir o menu' : 'Recolher o menu'}>{recolhida ? <MenuIcone /> : <ChevronLeft />}</IconButton>
          </Toolbar>
          {navegacao(estreita)}
          {rodape(estreita)}
          {submenuFlutuante}
        </Box>
      )}
      {!computador && (
        <Drawer open={aberta} onClose={fechar} sx={{ '& .MuiDrawer-paper': { width: LARGURA, border: 0, bgcolor: 'primary.main', color: 'primary.contrastText' } }}
          slotProps={{ paper: { role: 'dialog', 'aria-modal': true, 'aria-label': 'Menu do painel' } as object }}>
          <Toolbar sx={{ justifyContent: 'space-between', px: 2 }}>
            <Box component="img" src={identidade.logoClara.url} alt={identidade.nome} sx={{ height: 34 }} />
            <IconButton autoFocus onClick={fechar} sx={{ color: 'inherit' }} aria-label="Fechar"><Close /></IconButton>
          </Toolbar>
          {navegacao(false)}
          {rodape(false)}
        </Drawer>
      )}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <AppBar position="sticky" color="inherit" sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Toolbar sx={{ gap: 1 }}>
            {!computador && <IconButton ref={botaoMenu} edge="start" onClick={() => setAberta(true)} aria-label="Menu"><MenuIcone /></IconButton>}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              {/* Cabeçalho único (docs/31, P1): aqui só o caminho; o título grande fica na página. */}
              <Box component="nav" aria-label="Caminho" sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minWidth: 0, fontSize: 14, color: 'text.secondary' }}>
                {ativo?.item.filhos && <><Box component="span" sx={{ whiteSpace: 'nowrap', display: { xs: 'none', sm: 'inline' } }}>{ativo.item.rotulo}</Box><ChevronRight sx={{ fontSize: 16, display: { xs: 'none', sm: 'inline' } }} /></>}
                <Box component="span" sx={{ color: 'text.primary', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{titulo ?? ativo?.pagina.rotulo ?? 'Painel'}</Box>
              </Box>
            </Box>
            <Box component="button" type="button" onClick={() => setBusca(true)} aria-label="Buscar no painel" aria-keyshortcuts="/"
              sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center', gap: 1, width: 300, height: 38, px: 1.5, borderRadius: 99, border: 1, borderColor: 'divider', bgcolor: 'background.default', color: 'text.secondary', fontFamily: 'inherit', fontSize: 14, cursor: 'text', '&:hover': { borderColor: 'text.secondary' } }}>
              <Search fontSize="small" /><Box component="span" sx={{ flex: 1, textAlign: 'left' }}>Buscar cliente, pedido ou peça…</Box>
              <Box component="kbd" sx={{ fontFamily: 'inherit', fontSize: 11, px: 0.75, border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper' }}>/</Box>
            </Box>
            {!computador && <IconButton onClick={() => setBusca(true)} aria-label="Buscar no painel"><Search /></IconButton>}
            {/* Pedidos novos sempre à vista na barra (fora da própria lista de pedidos). */}
            {!!painel?.pendentes && caminho !== '/painel/pedidos/quadro' && (
              <Button href="/painel/pedidos/quadro" variant="contained" aria-label={`${painel.pendentes} ${painel.pendentes === 1 ? 'pedido novo' : 'pedidos novos'} para confirmar`}
                sx={{ flexShrink: 0, height: 36, px: { xs: 1.25, sm: 1.75 }, borderRadius: 99, gap: 1, bgcolor: ETAPAS.novo.cor.forte, color: '#fff', fontWeight: 700, whiteSpace: 'nowrap', boxShadow: 'none', '&:hover': { bgcolor: ETAPAS.novo.cor.texto, boxShadow: 'none' } }}>
                <Box component="span" aria-hidden sx={{ position: 'relative', width: 9, height: 9, borderRadius: '50%', bgcolor: '#fff', '&::after': { content: '""', position: 'absolute', inset: 0, borderRadius: '50%', bgcolor: '#fff', animation: 'pedidoNovo 1.6s ease-out infinite' }, '@keyframes pedidoNovo': { '0%': { transform: 'scale(1)', opacity: 0.8 }, '100%': { transform: 'scale(2.8)', opacity: 0 } }, '@media (prefers-reduced-motion: reduce)': { '&::after': { animation: 'none' } } }} />
                {painel.pendentes > 99 ? '99+' : painel.pendentes}<Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>{painel.pendentes === 1 ? ' pedido novo' : ' pedidos novos'}</Box>
              </Button>
            )}
            {acoes}
            {caminho !== '/painel/conversas' && <BotaoWhatsApp />}
            <IconButton href="/painel/notificacoes" aria-label="Notificações">
              <Badge color="secondary" badgeContent={painel?.notificacoes} max={99}><Notifications /></Badge>
            </IconButton>
            {/* D-28: o perfil leva à loja e ao Sair (no celular é o único Sair à vista). */}
            <IconButton onClick={e => setPerfil(e.currentTarget)} aria-label="Perfil" aria-haspopup="dialog" aria-expanded={!!perfil} sx={{ p: 0.5 }}>
              <Avatar src={usuario?.foto ?? undefined} alt="" sx={{ width: 34, height: 34, fontSize: 14, fontWeight: 700, bgcolor: 'secondary.main' }}>{usuario?.nome?.trim()[0]?.toUpperCase() ?? <AccountCircle />}</Avatar>
            </IconButton>
            <Popover open={!!perfil} anchorEl={perfil} onClose={() => setPerfil(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              slotProps={{ paper: { role: 'dialog', 'aria-label': 'Perfil', sx: { p: 1, minWidth: 220, display: 'grid', gap: 0.5 } } as object }}>
              <Stack direction="row" spacing={1.25} sx={{ px: 1.5, py: 1, alignItems: 'center' }}>
                <Avatar src={usuario?.foto ?? undefined} alt="" sx={{ width: 40, height: 40, fontWeight: 700, bgcolor: 'secondary.main' }}>{usuario?.nome?.trim()[0]?.toUpperCase()}</Avatar>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 600 }}>{usuario?.nome}</Typography>
                  <Typography variant="caption" color="text.secondary">{usuario?.email}</Typography>
                </Box>
              </Stack>
              <Divider />
              <Button href="/painel/perfil" startIcon={<Person />} sx={{ justifyContent: 'flex-start' }}>Meu perfil</Button>
              <Button href="/" startIcon={<Storefront />} sx={{ justifyContent: 'flex-start' }}>Ver a loja</Button>
              <Button onClick={() => router.post('/sair')} startIcon={<Logout />} color="error" sx={{ justifyContent: 'flex-start' }}>Sair</Button>
            </Popover>
          </Toolbar>
        </AppBar>
        <BuscaPainel aberta={busca} fechar={() => setBusca(false)} gestor={gestor} catalogo={!!usuario?.permissoes.catalogo} />
        <Box component="main" aria-busy={trocando} sx={cheia && !trocando ? undefined : { p: { xs: 2, md: 3 }, maxWidth: 1400, mx: 'auto' }}>
          {!trocando && children}
          {trocando && (
            // Spinner no meio da área (aparece depois de 150 ms, para não piscar nas trocas rápidas).
            <Box role="status" aria-label="Carregando" sx={{ minHeight: '50vh', display: 'grid', placeItems: 'center', opacity: 0, animation: 'aparecer .2s ease .15s forwards', '@keyframes aparecer': { to: { opacity: 1 } } }}>
              <Stack spacing={1.5} sx={{ alignItems: 'center', color: 'text.secondary' }}>
                <CircularProgress size={36} thickness={4} color="secondary" />
                <Typography variant="body2">Carregando…</Typography>
              </Stack>
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
}
