import { useEffect, useRef, useState, type ReactNode } from 'react';
import { router, usePage } from '@inertiajs/react';
import { flushSync } from 'react-dom';
import {
  AppBar, Badge, Box, Button, Divider, Drawer, IconButton, InputBase, List, ListItemButton, ListItemIcon, ListItemText, ListSubheader, Popover, Skeleton, Toolbar, Tooltip, Typography,
  useMediaQuery, useTheme,
} from '@mui/material';
import {
  AccountCircle, Campaign, ConfirmationNumber, Groups, HelpOutlined, Home, Inventory2, Logout, Menu as MenuIcone, Notifications, PointOfSale, Insights, ReceiptLong,
  Settings, ShoppingBag, Storefront, SupportAgent, ChevronLeft, Search, Close,
} from '@mui/icons-material';
import { ComTema } from '@/tema/ComTema';
import { SinalEquipe } from '@/Components/painel/SinalEquipe';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { abasDaPagina, areaAtiva, menuDoPainel, type ItemMenu } from '@/lib/menu-painel';

const ICONES: Record<string, typeof Home> = {
  inicio: Home, caixa: PointOfSale, atendimento: SupportAgent, pedidos: ReceiptLong, sugestoes: ShoppingBag, vitrines: Storefront,
  clientes: Groups, cupons: ConfirmationNumber, produtos: Inventory2, resultados: Insights, equipe: Campaign, configuracoes: Settings, tutorial: HelpOutlined,
};
const LARGURA = 256;
const RECOLHIDA = 76;

/** Painel da equipe (D-35): menu lateral por seções, recolhível no computador e em gaveta no celular; abas no topo. */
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
  const ativa = areaAtiva(menu, caminho);
  const abas = abasDaPagina(menu, caminho);
  const estreita = computador && recolhida;
  const largura = estreita ? RECOLHIDA : LARGURA;
  // Recolher lembra pelo cookie: a próxima página já vem do servidor do jeito certo, sem piscar.
  const alternar = () => {
    const novo = !recolhida;
    setRecolhida(novo);
    document.cookie = `menu-recolhido=${novo ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`;
  };
  const fechar = () => { setAberta(false); setTimeout(() => botaoMenu.current?.focus(), 0); };
  useEffect(() => router.on('navigate', () => setAberta(false)), []);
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

  const item = (i: ItemMenu, compacto: boolean) => {
    const Icone = ICONES[i.icone] ?? Home;
    const selecionado = ativa?.href === i.href;
    const botao = (
      <ListItemButton key={i.href} href={i.href} selected={selecionado} aria-current={selecionado ? 'page' : undefined} aria-label={compacto ? i.rotulo : undefined}
        sx={{ borderRadius: 2, mx: 1, mb: 0.25, color: 'primary.contrastText', justifyContent: compacto ? 'center' : 'flex-start', '&.Mui-selected': { bgcolor: 'rgba(255,255,255,.12)' }, '&:hover': { bgcolor: 'rgba(255,255,255,.08)' } }}>
        <ListItemIcon sx={{ minWidth: compacto ? 0 : 40, color: 'inherit' }}>
          <Badge color="secondary" badgeContent={i.contador} invisible={!i.contador}><Icone fontSize="small" /></Badge>
        </ListItemIcon>
        {!compacto && <ListItemText primary={i.rotulo} slotProps={{ primary: { sx: { fontSize: 14 } } }} />}
      </ListItemButton>
    );
    return compacto ? <Tooltip key={i.href} title={i.rotulo} placement="right">{botao}</Tooltip> : botao;
  };
  const navegacao = (compacto: boolean) => (
    <Box component="nav" aria-label="Painel" sx={{ flex: 1, minHeight: 0, overflowY: 'auto', pb: 2 }}>
      {menu.map((s, k) => (
        <List key={k} dense subheader={s.titulo && !compacto ? <ListSubheader disableSticky sx={{ bgcolor: 'transparent', color: 'marca.areia', lineHeight: '32px', fontSize: 11, textTransform: 'uppercase', letterSpacing: 1 }}>{s.titulo}</ListSubheader> : undefined}>
          {s.itens.map(i => item(i, compacto))}
        </List>
      ))}
    </Box>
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
            <Typography variant="h6" component="div" sx={{ flex: 1, fontSize: 18 }} noWrap>{titulo ?? ativa?.rotulo ?? 'Painel'}</Typography>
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
          {abas && (
            <Box component="nav" aria-label={`Páginas de ${abas.area.rotulo}`} sx={{ px: { xs: 1, md: 2 }, display: 'flex', overflowX: 'auto', scrollbarWidth: 'none' }}>
              {abas.abas.map(a => {
                const atual = a.href === abas.ativa;
                return (
                  <LinkSimples key={a.href} href={a.href} aria-current={atual ? 'page' : undefined}
                    sx={{ flexShrink: 0, px: 2, py: 1.5, fontSize: 14, fontWeight: atual ? 600 : 500, color: atual ? 'text.primary' : 'text.secondary', borderBottom: 2, borderColor: atual ? 'primary.main' : 'transparent', '&:hover': { color: 'text.primary' } }}>
                    {a.contador ? `${a.rotulo} (${a.contador})` : a.rotulo}
                  </LinkSimples>
                );
              })}
            </Box>
          )}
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
