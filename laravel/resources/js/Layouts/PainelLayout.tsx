import { useEffect, useRef, useState, type ReactNode } from 'react';
import { router, usePage } from '@inertiajs/react';
import { flushSync } from 'react-dom';
import {
  AppBar, Badge, Box, Button, Collapse, Divider, Drawer, IconButton, InputBase, List, ListItemButton, ListItemIcon, ListItemText, ListSubheader, Popover, Skeleton, Toolbar, Tooltip, Typography,
  useMediaQuery, useTheme,
} from '@mui/material';
import {
  AccountCircle, Campaign, ExpandMore, Groups, HelpOutlined, Home, Inventory2, Logout, Menu as MenuIcone, Notifications, OpenInNew, PointOfSale, ReceiptLong,
  Settings, Storefront, SupportAgent, ChevronLeft, ChevronRight, Search, Close, Badge as IconeEquipe,
} from '@mui/icons-material';
import { ComTema } from '@/tema/ComTema';
import { SinalEquipe } from '@/Components/painel/SinalEquipe';
import { menuDoPainel, paginaAtiva, type ItemMenu, type Pagina } from '@/lib/menu-painel';

const ICONES: Record<string, typeof Home> = {
  inicio: Home, caixa: PointOfSale, atendimento: SupportAgent, pedidos: ReceiptLong, clientes: Groups, divulgacao: Campaign,
  produtos: Inventory2, equipe: IconeEquipe, configuracoes: Settings, tutorial: HelpOutlined,
};
const CHAVE_GRUPOS = 'dcerutti:painel-grupos';
const lerGrupos = (): string[] => { try { const l = JSON.parse(localStorage.getItem(CHAVE_GRUPOS) ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
const LARGURA = 256;
const RECOLHIDA = 76;

/** Painel da equipe (D-35): menu lateral com grupos e submenus, recolhível no computador e em gaveta no celular. */
export default function PainelLayout({ titulo, acoes, children }: { titulo?: string; acoes?: ReactNode; children: ReactNode }) {
  return (
    <ComTema area="painel">
      <SinalEquipe />
      <Moldura titulo={titulo} acoes={acoes}>{children}</Moldura>
    </ComTema>
  );
}

function Moldura({ titulo, acoes, children }: { titulo?: string; acoes?: ReactNode; children: ReactNode }) {
  const { usuario, painel, identidade, menuRecolhido } = usePage().props as ReturnType<typeof usePage>['props'] & { menuRecolhido?: boolean };
  const caminho = usePage().url.split('?')[0];
  const tema = useTheme();
  const computador = useMediaQuery(tema.breakpoints.up('md'), { noSsr: true });
  const [aberta, setAberta] = useState(false);
  const botaoMenu = useRef<HTMLButtonElement>(null);
  const [perfil, setPerfil] = useState<HTMLElement | null>(null);
  const [recolhida, setRecolhida] = useState(!!menuRecolhido);
  const gestor = usuario?.papel === 'gestor';
  const menu = menuDoPainel(gestor, painel?.pendentes ?? 0, { atendimento: painel?.atendimento ? { fila: painel.fila ?? 0 } : null, vitrines: painel?.vitrines, pagamentos: painel?.pagamentos });
  const ativo = paginaAtiva(menu, caminho);
  // Grupos abertos: o da página aberta sempre abre ao chegar; os outros ficam como a pessoa deixou (no navegador).
  const [abertos, setAbertos] = useState<Set<string>>(() => new Set([...lerGrupos(), ...(ativo?.item.filhos ? [ativo.item.chave] : [])]));
  useEffect(() => { if (ativo?.item.filhos) setAbertos(a => (a.has(ativo.item.chave) ? a : new Set([...a, ativo.item.chave]))); }, [caminho]); // eslint-disable-line react-hooks/exhaustive-deps
  const alternarGrupo = (chave: string) => setAbertos(a => {
    const novo = new Set(a);
    if (novo.has(chave)) novo.delete(chave); else novo.add(chave);
    try { localStorage.setItem(CHAVE_GRUPOS, JSON.stringify([...novo])); } catch { /* sem armazenamento */ }
    return novo;
  });
  const [flutuante, setFlutuante] = useState<{ item: ItemMenu; ancora: HTMLElement } | null>(null);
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
        <Badge color="secondary" badgeContent={i.contador} invisible={!mostrarContador || !i.contador} max={99}><Icone fontSize="small" /></Badge>
      </ListItemIcon>
    );
  };
  const contador = (n?: number) => (n ? <Box component="span" sx={{ ml: 1, minWidth: 22, height: 20, px: 0.75, borderRadius: 99, bgcolor: 'secondary.main', color: 'secondary.contrastText', fontSize: 11, fontWeight: 700, display: 'inline-grid', placeItems: 'center' }}>{n > 99 ? '99+' : n}</Box> : null);
  const linkPagina = (p: Pagina, filho: boolean) => {
    const atual = ativo?.pagina.href === p.href;
    return (
      <ListItemButton key={p.href} href={p.href} selected={atual} aria-current={atual ? 'page' : undefined}
        sx={{ ...corItem, ...(filho ? { pl: 6.25, py: 0.6, minHeight: 36, color: atual ? 'primary.contrastText' : 'rgba(246,242,236,.78)', '&.Mui-selected': { bgcolor: 'rgba(255,255,255,.12)', fontWeight: 600 }, position: 'relative', '&::before': { content: '""', position: 'absolute', left: 30, top: 0, bottom: 0, width: '1px', bgcolor: 'rgba(255,255,255,.14)' }, ...(atual ? { '&::after': { content: '""', position: 'absolute', left: 29, top: 8, bottom: 8, width: 3, borderRadius: 2, bgcolor: 'secondary.light' } } : {}) } : {}) }}>
        <ListItemText primary={p.rotulo} slotProps={{ primary: { sx: { fontSize: filho ? 13.5 : 14, fontWeight: atual ? 600 : 400 } } }} />
        {contador(p.contador)}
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
          {!aberto && contador(i.contador)}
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
              {ativo?.item.filhos && <Typography noWrap sx={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.8, textTransform: 'uppercase', color: 'text.secondary', lineHeight: 1.2, display: { xs: 'none', sm: 'flex' }, alignItems: 'center', gap: 0.25 }}>{ativo.item.rotulo}<ChevronRight sx={{ fontSize: 14 }} />{ativo.pagina.rotulo}</Typography>}
              <Typography variant="h6" component="div" sx={{ fontSize: 18, lineHeight: 1.25 }} noWrap>{titulo ?? ativo?.pagina.rotulo ?? 'Painel'}</Typography>
            </Box>
            <Box component="form" role="search" onSubmit={e => { e.preventDefault(); const q = new FormData(e.currentTarget).get('q'); router.get('/painel/busca', { q: String(q ?? '') }); }} sx={{ display: { xs: 'none', md: 'block' } }}>
              <InputBase name="q" placeholder="Buscar cliente, pedido ou peça…" inputProps={{ 'aria-label': 'Buscar' }} startAdornment={<Search fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} />}
                sx={{ width: 300, px: 1.5, py: 0.5, borderRadius: 99, bgcolor: 'background.default', border: 1, borderColor: 'divider', fontSize: 14 }} />
            </Box>
            {!computador && <IconButton href="/painel/busca" aria-label="Buscar"><Search /></IconButton>}
            {acoes}
            <IconButton href="/painel/notificacoes" aria-label="Notificações">
              <Badge color="secondary" badgeContent={painel?.notificacoes} max={99}><Notifications /></Badge>
            </IconButton>
            {/* D-28: o perfil leva à loja e ao Sair (no celular é o único Sair à vista). */}
            <IconButton onClick={e => setPerfil(e.currentTarget)} aria-label="Perfil" aria-haspopup="dialog" aria-expanded={!!perfil}><AccountCircle /></IconButton>
            <Popover open={!!perfil} anchorEl={perfil} onClose={() => setPerfil(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              slotProps={{ paper: { role: 'dialog', 'aria-label': 'Perfil', sx: { p: 1, minWidth: 220, display: 'grid', gap: 0.5 } } as object }}>
              <Box sx={{ px: 1.5, py: 1 }}>
                <Typography sx={{ fontWeight: 600 }}>{usuario?.nome}</Typography>
                <Typography variant="caption" color="text.secondary">{usuario?.email}</Typography>
              </Box>
              <Divider />
              <Button href="/" startIcon={<Storefront />} sx={{ justifyContent: 'flex-start' }}>Ver a loja</Button>
              <Button onClick={() => router.post('/sair')} startIcon={<Logout />} color="error" sx={{ justifyContent: 'flex-start' }}>Sair</Button>
            </Popover>
          </Toolbar>
        </AppBar>
        <Box component="main" aria-busy={trocando} sx={{ p: { xs: 2, md: 3 }, maxWidth: 1400, mx: 'auto' }}>
          {!trocando && children}
          {trocando && (
            <Box role="status" aria-label="Carregando" sx={{ display: 'grid', gap: 2 }}>
              <Skeleton variant="text" width={160} /><Skeleton variant="text" width="45%" height={44} />
              <Skeleton variant="rounded" height={140} /><Skeleton variant="rounded" height={220} />
            </Box>
          )}
        </Box>
      </Box>
    </Box>
  );
}
