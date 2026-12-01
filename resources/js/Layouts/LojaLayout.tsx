import { useEffect, useRef, useState, type ReactNode } from 'react';
import { router, usePage } from '@inertiajs/react';
import { AnimatePresence, motion } from 'motion/react';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { Badge, Box, Button, Divider, Drawer, Fab, IconButton, Stack, Typography } from '@mui/material';
import {
  ArrowForward, Check, ChatBubbleOutlined, Close, CreditCard, FavoriteBorder, HomeOutlined, Instagram, LocalShippingOutlined, Menu as IconeMenu,
  PersonOutlined, Search, ShoppingBagOutlined, WhatsApp,
} from '@mui/icons-material';
import { ComTema } from '@/tema/ComTema';
import { Rastreador } from '@/Components/loja/Rastreador';
import { FotoCheia, estiloRotulo, estiloTitulo } from '@/Components/loja/Vitrine';
import { useFavoritos } from '@/Components/loja/Favoritos';
import { MovimentoLoja, SUAVE } from '@/Components/loja/Movimento';
import { BuscaInstantanea } from '@/Components/loja/BuscaInstantanea';
import { BarraFreteGratis } from '@/Components/loja/BarraFreteGratis';
import { RodapeLegal } from '@/Components/loja/RodapeLegal';
import { brl } from '@/lib/dinheiro';
import { plural } from '@/lib/pedido';
import { useSacola } from '@/lib/sacola';
import { linkWhatsApp } from '@/lib/whatsapp';

type Genero = 'feminino' | 'masculino';
const LINKS: { href: string; rotulo: string; ativo: (p: URLSearchParams) => boolean; destaque?: boolean; genero?: Genero }[] = [
  { href: '/catalogo?ordem=novidades', rotulo: 'Novidades', ativo: p => p.get('ordem') === 'novidades' },
  { href: '/catalogo?genero=feminino', rotulo: 'Feminino', ativo: p => p.get('genero') === 'feminino', genero: 'feminino' },
  { href: '/catalogo?genero=masculino', rotulo: 'Masculino', ativo: p => p.get('genero') === 'masculino', genero: 'masculino' },
  { href: '/catalogo?promo=1', rotulo: 'Promoções', ativo: p => p.get('promo') === '1' },
  { href: '/catalogo?imperdivel=1', rotulo: 'Imperdível', ativo: p => p.get('imperdivel') === '1', destaque: true },
  { href: '/catalogo', rotulo: 'Ver tudo', ativo: p => p.size === 0 },
];
const LARGURA = 1440;
/** Margem lateral única da loja (conteúdo, cabeçalho, rodapé e o que sangra até a borda): ~20px no celular, 72px no computador. */
const MARGEM = 'clamp(20px, 5vw, 72px)';
const mensagemLoja = (nome: string) => `Olá! Vim pelo catálogo da ${nome}.`;

/**
 * Loja (docs/30): avisos, cabeçalho de vidro que encolhe ao rolar, menu grande por gênero, busca instantânea, rodapé,
 * WhatsApp flutuante e a mini sacola que aparece ao pôr uma peça. `estatico`: no editor, o topo não fica fixo.
 */
export default function LojaLayout({ children, estatico = false }: { children: ReactNode; estatico?: boolean }) {
  const { loja } = usePage().props;
  return (
    <ComTema area="loja">
      <MovimentoLoja>
        <Box sx={{ '--loja-margem': MARGEM, bgcolor: 'background.paper', minHeight: '100dvh', display: 'flex', flexDirection: 'column', overflowX: 'clip' }}>
          {loja?.rastrear && <Rastreador />}
          <Avisos />
          <Cabecalho estatico={estatico} />
          <Box component="main" sx={{ flex: 1, width: '100%', mx: 'auto', maxWidth: LARGURA, px: 'var(--loja-margem)' }}>{children}</Box>
          <Rodape />
          <WhatsAppFlutuante />
          <MiniSacola />
        </Box>
      </MovimentoLoja>
    </ComTema>
  );
}

/** Faixa de avisos: no computador, todos lado a lado; no celular, um de cada vez, trocando sozinho. */
function Avisos() {
  const { loja } = usePage().props;
  const [atual, setAtual] = useState(0);
  const cidade = loja?.cidadeCondicional.split('/')[0] ?? '';
  const itens = loja ? [
    { icone: <HomeOutlined sx={{ fontSize: 16 }} />, texto: `Prove em casa em ${cidade}: pague só o que ficar` },
    loja.frete?.gratisAcima ? { icone: <LocalShippingOutlined sx={{ fontSize: 16 }} />, texto: `Frete grátis acima de ${brl(loja.frete.gratisAcima)}` } : null,
    loja.parcelas > 1 ? { icone: <CreditCard sx={{ fontSize: 16 }} />, texto: `Parcele em até ${loja.parcelas}x` } : null,
    { icone: <ChatBubbleOutlined sx={{ fontSize: 16 }} />, texto: 'Atendimento de pessoa para pessoa no WhatsApp' },
  ].filter(a => a !== null) : [];
  useEffect(() => {
    if (itens.length < 2) return;
    const t = setInterval(() => setAtual(a => (a + 1) % itens.length), 4200);
    return () => clearInterval(t);
  }, [itens.length]);
  if (!itens.length) return null;
  const aviso = (i: (typeof itens)[number]) => <><Box component="span" sx={{ color: 'marca.areia', display: 'flex' }}>{i.icone}</Box>{i.texto}</>;
  return (
    <Box className="loja-grao" sx={{ bgcolor: 'marca.marrom-950', color: 'marca.creme', fontSize: '0.78rem', fontWeight: 500, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', letterSpacing: '0.01em' }}>
      <Stack component="ul" direction="row" sx={{ display: { xs: 'none', md: 'flex' }, m: 0, p: 0, listStyle: 'none', alignItems: 'center', gap: 5 }}>
        {itens.map(i => <Stack component="li" key={i.texto} direction="row" spacing={1} sx={{ alignItems: 'center', whiteSpace: 'nowrap' }}>{aviso(i)}</Stack>)}
      </Stack>
      <Box aria-live="off" sx={{ display: { xs: 'flex', md: 'none' }, position: 'relative', width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' }}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={atual} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} transition={{ duration: 0.35, ease: SUAVE }}
            style={{ display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap', padding: '0 16px' }}>
            {aviso(itens[atual % itens.length])}
          </motion.div>
        </AnimatePresence>
      </Box>
    </Box>
  );
}

function useRolou(limite = 24) {
  const [rolou, setRolou] = useState(false);
  useEffect(() => {
    const ver = () => setRolou(window.scrollY > limite);
    ver();
    window.addEventListener('scroll', ver, { passive: true });
    return () => window.removeEventListener('scroll', ver);
  }, [limite]);
  return rolou;
}

function Cabecalho({ estatico }: { estatico: boolean }) {
  const { usuario, identidade, url } = { ...usePage().props, url: usePage().url };
  const s = useSacola();
  const favoritos = useFavoritos().ids.size;
  const [menu, setMenu] = useState(false);
  const [busca, setBusca] = useState(false);
  const [grande, setGrande] = useState<Genero | null>(null);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const rolou = useRolou();
  const params = new URLSearchParams(url.split('?')[1] ?? '');
  const noCatalogo = url.startsWith('/catalogo');
  const cliente = usuario?.papel === 'cliente';
  const primeiroNome = usuario?.nome.split(' ')[0];
  const quantidade = s.pronta ? s.quantidade : 0;
  useEffect(() => { setMenu(false); setBusca(false); setGrande(null); }, [url]);
  useEffect(() => {
    // "/" abre a busca (como nas lojas grandes), fora de campos de texto.
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (e.key === '/' && !/input|textarea|select/i.test(alvo.tagName) && !alvo.isContentEditable) { e.preventDefault(); setBusca(true); }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, []);
  const abrirGrande = (g: Genero | null) => { clearTimeout(espera.current); espera.current = setTimeout(() => setGrande(g), g ? 120 : 160); };
  const icone = { width: 44, height: 44, color: 'marca.marrom-950', transition: 'background-color .2s', '&:hover': { bgcolor: 'marca.bege' } } as const;

  return (
    <Box component="header" className="loja-cabecalho" onMouseLeave={() => abrirGrande(null)}
      sx={{ position: estatico ? 'static' : 'sticky', top: 0, zIndex: 20, bgcolor: rolou ? 'rgba(255,253,249,.78)' : 'rgba(255,253,249,.96)', backdropFilter: 'blur(18px) saturate(1.5)', borderBottom: 1, borderColor: rolou ? 'transparent' : 'divider', boxShadow: rolou ? '0 10px 30px -18px rgba(46,37,32,.35)' : 'none', transition: 'background-color .3s, box-shadow .3s, border-color .3s' }}>
      <Box sx={{ maxWidth: LARGURA, mx: 'auto', px: { xs: 'calc(var(--loja-margem) - 8px)', lg: 'var(--loja-margem)' }, height: { xs: 60, lg: rolou ? 64 : 80 }, display: 'flex', alignItems: 'center', gap: { xs: 0.25, sm: 1.5 }, transition: 'height .3s cubic-bezier(.2,.8,.2,1)' }}>
        <IconButton sx={{ ...icone, display: { lg: 'none' } }} onClick={() => setMenu(true)} aria-label="Abrir menu"><IconeMenu /></IconButton>
        <LinkSimples href="/" sx={{ display: 'flex', alignItems: 'center', mr: { lg: 3 }, flexShrink: 0 }} aria-label={`${identidade.nome}, página inicial`}>
          <Box component="img" src={identidade.logo.url} alt={identidade.nome} sx={{ height: { xs: 32, lg: rolou ? 38 : 46 }, width: 'auto', transition: 'height .3s cubic-bezier(.2,.8,.2,1)' }} />
        </LinkSimples>

        <Box component="nav" aria-label="Seções" sx={{ display: { xs: 'none', lg: 'flex' }, alignItems: 'center', gap: 0.25, height: '100%' }}>
          {LINKS.map(l => {
            const ativo = noCatalogo && l.ativo(params);
            return (
              <Box key={l.href} sx={{ height: '100%', display: 'flex', alignItems: 'center' }} onMouseEnter={() => abrirGrande(l.genero ?? null)} onFocus={() => l.genero && setGrande(l.genero)}>
                <Button href={l.href} aria-current={ativo ? 'page' : undefined} aria-haspopup={l.genero ? 'true' : undefined} aria-expanded={l.genero ? grande === l.genero : undefined}
                  sx={{ position: 'relative', height: 40, px: 1.75, borderRadius: 2.5, fontWeight: 600, fontSize: 14, color: l.destaque ? 'imperdivel.main' : 'marca.marrom-950', bgcolor: ativo || grande === l.genero && l.genero ? 'marca.bege' : 'transparent',
                    '&::after': { content: '""', position: 'absolute', left: 16, right: 16, bottom: 6, height: 2, borderRadius: 2, bgcolor: 'currentColor', transform: ativo ? 'scaleX(1)' : 'scaleX(0)', transition: 'transform .3s', transformOrigin: 'left' }, '&:hover::after': { transform: 'scaleX(1)' }, '&:hover': { bgcolor: 'transparent' } }}>
                  {l.rotulo}
                </Button>
              </Box>
            );
          })}
        </Box>

        <Box sx={{ flex: 1 }} />
        <Box component="button" type="button" onClick={() => setBusca(true)} aria-label="Buscar" aria-keyshortcuts="/"
          sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center', gap: 1.25, height: 44, width: { md: 260, xl: 320 }, px: 2, borderRadius: 2.5, border: 1, borderColor: 'divider', bgcolor: 'background.default', color: 'text.secondary', fontFamily: 'inherit', fontSize: 14, cursor: 'text', transition: 'border-color .2s, box-shadow .2s', '&:hover': { borderColor: 'marca.borda-forte', boxShadow: '0 4px 14px -8px rgba(46,37,32,.3)' } }}>
          <Search sx={{ fontSize: 20 }} />
          <Box component="span" sx={{ flex: 1, minWidth: 0, textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Buscar peça, cor ou referência</Box>
          <Box component="kbd" sx={{ fontFamily: 'inherit', fontSize: 11, px: 0.75, py: 0.25, border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper' }}>/</Box>
        </Box>
        <IconButton sx={{ ...icone, display: { md: 'none' } }} onClick={() => setBusca(true)} aria-label="Buscar"><Search /></IconButton>
        {usuario && <IconButton href={cliente ? '/minha-conta/pedidos' : '/painel'} aria-label={cliente ? 'Minha conta' : 'Painel'} sx={{ ...icone, display: { sm: 'none' } }}><PersonOutlined /></IconButton>}
        {usuario ? (
          <Button href={cliente ? '/minha-conta/pedidos' : '/painel'} startIcon={<PersonOutlined />} sx={{ color: 'marca.marrom-950', borderRadius: 2.5, height: 44, px: 1.75, display: { xs: 'none', sm: 'inline-flex' }, '&:hover': { bgcolor: 'marca.bege' } }}>
            {cliente ? `Olá, ${primeiroNome}` : 'Painel'}
          </Button>
        ) : (
          <Button href={`/entrar?volta=${encodeURIComponent(url)}`} startIcon={<PersonOutlined />} sx={{ color: 'marca.marrom-950', borderRadius: 2.5, height: 44, display: { xs: 'none', sm: 'inline-flex' } }}>Entrar</Button>
        )}
        {cliente && (
          <IconButton href="/minha-conta/favoritos" aria-label={`Favoritos (${favoritos})`} sx={icone}>
            <Badge badgeContent={favoritos} color="imperdivel"><FavoriteBorder /></Badge>
          </IconButton>
        )}
        <IconButton href="/sacola" aria-label={`Sacola (${plural(quantidade, 'peça', 'peças')})`} sx={icone}>
          <Badge badgeContent={quantidade} color="primary">
            <motion.span key={quantidade} initial={{ scale: quantidade ? 0.6 : 1, rotate: quantidade ? -12 : 0 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 12 }} style={{ display: 'flex' }}>
              <ShoppingBagOutlined />
            </motion.span>
          </Badge>
        </IconButton>
      </Box>

      {/* Celular e tablet: seções em fichas que deslizam. */}
      <Box component="nav" aria-label="Seções" sx={{ display: { xs: rolou ? 'none' : 'flex', lg: 'none' }, maxWidth: LARGURA, mx: 'auto', px: 'var(--loja-margem)', gap: 1, overflowX: 'auto', scrollbarWidth: 'none', pb: 1.25 }}>
        {LINKS.map(l => {
          const ativo = noCatalogo && l.ativo(params);
          return (
            <Button key={l.href} href={l.href} size="small" aria-current={ativo ? 'page' : undefined}
              sx={{ flexShrink: 0, borderRadius: 2.5, px: 2, height: 34, fontWeight: 600, color: ativo ? 'marca.creme' : l.destaque ? 'imperdivel.main' : 'marca.marrom-950', bgcolor: ativo ? 'marca.marrom-950' : 'background.default', border: 1, borderColor: ativo ? 'marca.marrom-950' : 'divider' }}>
              {l.rotulo}
            </Button>
          );
        })}
      </Box>

      <AnimatePresence>{grande && <MenuGrande genero={grande} manter={() => clearTimeout(espera.current)} fechar={() => abrirGrande(null)} />}</AnimatePresence>
      <MenuCelular aberto={menu} fechar={() => setMenu(false)} />
      <BuscaInstantanea aberta={busca} fechar={() => setBusca(false)} termoInicial={noCatalogo ? params.get('q') ?? '' : ''} />
    </Box>
  );
}

/** Menu grande do computador: as categorias do gênero com foto, e um cartão com tudo do gênero. */
function MenuGrande({ genero, manter, fechar }: { genero: Genero; manter: () => void; fechar: () => void }) {
  const { loja } = usePage().props;
  const categorias = loja?.menu?.[genero] ?? [];
  const nome = genero === 'feminino' ? 'Feminino' : 'Masculino';
  const capa = categorias.find(c => c.foto)?.foto ?? null;
  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25, ease: SUAVE }}
      onMouseEnter={manter} onMouseLeave={fechar} style={{ position: 'absolute', left: 0, right: 0, top: '100%' }}>
      <Box sx={{ display: { xs: 'none', lg: 'block' }, bgcolor: 'rgba(255,253,249,.97)', backdropFilter: 'blur(18px)', borderTop: 1, borderBottom: 1, borderColor: 'divider', boxShadow: '0 30px 50px -30px rgba(46,37,32,.4)' }}>
        <Box sx={{ maxWidth: LARGURA, mx: 'auto', px: 'var(--loja-margem)', py: 4, display: 'grid', gridTemplateColumns: '1fr 300px', gap: 5 }}>
          <Box>
            <Typography sx={estiloRotulo}>{nome} · por categoria</Typography>
            <Box sx={{ mt: 2, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1.5 }}>
              {categorias.map(c => (
                <LinkSimples key={c.href} href={c.href} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 1, borderRadius: 4, textDecoration: 'none', color: 'marca.marrom-950', transition: 'background-color .2s', '&:hover': { bgcolor: 'marca.bege' }, '&:hover img': { transform: 'scale(1.08)' } }}>
                  <Box sx={{ position: 'relative', width: 56, height: 56, borderRadius: 3, overflow: 'hidden', flexShrink: 0, bgcolor: 'marca.bege', '& img': { transition: 'transform .5s' } }}><FotoCheia src={c.foto} /></Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography noWrap sx={{ fontWeight: 600, fontSize: 14 }}>{c.rotulo}</Typography>
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{plural(c.n, 'peça', 'peças')}</Typography>
                  </Box>
                </LinkSimples>
              ))}
            </Box>
          </Box>
          <LinkSimples href={`/catalogo?genero=${genero}`} className="loja-grao" sx={{ position: 'relative', borderRadius: 5, overflow: 'hidden', minHeight: 220, display: 'flex', alignItems: 'flex-end', p: 2.5, textDecoration: 'none', color: 'marca.creme', bgcolor: 'marca.marrom-950', '&:hover img': { transform: 'scale(1.06)' } }}>
            {capa && <FotoCheia src={capa} sx={{ transition: 'transform .8s cubic-bezier(.2,.8,.2,1)', opacity: 0.85 }} />}
            <Box aria-hidden sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(46,37,32,.85), rgba(46,37,32,0) 60%)' }} />
            <Box sx={{ position: 'relative' }}>
              <Typography sx={{ ...estiloTitulo, color: 'marca.creme', fontSize: 28, lineHeight: 1 }}>Tudo de {nome}</Typography>
              <Stack direction="row" spacing={0.75} sx={{ mt: 1, alignItems: 'center', fontSize: 14, fontWeight: 600 }}><span>Ver a coleção</span><ArrowForward sx={{ fontSize: 16 }} /></Stack>
            </Box>
          </LinkSimples>
        </Box>
      </Box>
    </motion.div>
  );
}

/** Menu do celular: seções grandes, categorias por gênero em cartões com foto, conta e WhatsApp. */
function MenuCelular({ aberto, fechar }: { aberto: boolean; fechar: () => void }) {
  const { usuario, identidade, loja } = usePage().props;
  const [genero, setGenero] = useState<Genero>('feminino');
  const cliente = usuario?.papel === 'cliente';
  const categorias = loja?.menu?.[genero] ?? [];
  return (
    <Drawer open={aberto} onClose={fechar} slotProps={{ paper: { sx: { width: 'min(92vw, 420px)', bgcolor: 'background.paper' } } }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', px: 2, height: 64 }}>
        <Box component="img" src={identidade.logo.url} alt={identidade.nome} sx={{ height: 32 }} />
        <IconButton onClick={fechar} aria-label="Fechar menu"><Close /></IconButton>
      </Stack>
      <Divider />
      <Stack sx={{ px: 1.5, py: 1.5 }}>
        {LINKS.map((l, i) => (
          <motion.div key={l.href} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 * i, duration: 0.35, ease: SUAVE }}>
            <Button href={l.href} fullWidth endIcon={<ArrowForward sx={{ opacity: 0.4 }} />} sx={{ justifyContent: 'space-between', height: 52, px: 1.5, borderRadius: 3, fontFamily: 'Fraunces, Georgia, serif', fontWeight: 500, fontSize: 22, color: l.destaque ? 'imperdivel.main' : 'marca.marrom-950' }}>{l.rotulo}</Button>
          </motion.div>
        ))}
      </Stack>
      {(loja?.menu?.feminino.length || loja?.menu?.masculino.length) ? (
        <Box sx={{ px: 2, pb: 2 }}>
          <Stack direction="row" spacing={1} role="tablist" aria-label="Categorias por gênero" sx={{ mb: 1.5 }}>
            {(['feminino', 'masculino'] as Genero[]).map(g => (
              <Button key={g} role="tab" aria-selected={genero === g} onClick={() => setGenero(g)} size="small"
                sx={{ borderRadius: 2.5, px: 2, height: 34, fontWeight: 600, color: genero === g ? 'marca.creme' : 'marca.marrom-950', bgcolor: genero === g ? 'marca.marrom-950' : 'background.default', border: 1, borderColor: genero === g ? 'marca.marrom-950' : 'divider', '&:hover': { bgcolor: genero === g ? 'marca.marrom-950' : 'marca.bege' } }}>
                {g === 'feminino' ? 'Feminino' : 'Masculino'}
              </Button>
            ))}
          </Stack>
          <Box role="tabpanel" sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 1 }}>
            {categorias.map(c => (
              <LinkSimples key={c.href} href={c.href} sx={{ position: 'relative', aspectRatio: '4 / 3', borderRadius: 4, overflow: 'hidden', bgcolor: 'marca.bege', textDecoration: 'none' }}>
                <FotoCheia src={c.foto} />
                <Box aria-hidden sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(46,37,32,.75), rgba(46,37,32,0) 65%)' }} />
                <Typography sx={{ position: 'absolute', left: 10, bottom: 8, right: 10, color: 'marca.creme', fontWeight: 600, fontSize: 14, lineHeight: 1.2 }}>{c.rotulo}</Typography>
              </LinkSimples>
            ))}
          </Box>
        </Box>
      ) : null}
      <Divider />
      <Stack sx={{ p: 2 }} spacing={1}>
        {usuario ? (
          <>
            <Button href={cliente ? '/minha-conta/pedidos' : '/painel'} startIcon={<PersonOutlined />} sx={{ justifyContent: 'flex-start' }}>{cliente ? 'Minha conta' : 'Painel'}</Button>
            <Button onClick={() => router.post('/sair')} sx={{ justifyContent: 'flex-start', color: 'text.secondary' }}>Sair</Button>
          </>
        ) : <Button href="/entrar" variant="contained" sx={{ borderRadius: 2.5, height: 48 }}>Entrar</Button>}
        {loja && <Button href={linkWhatsApp(loja.whatsapp, mensagemLoja(identidade.nome))} target="_blank" rel="noopener" startIcon={<WhatsApp />} color="whatsapp" variant="outlined" sx={{ borderRadius: 2.5, height: 48 }}>Falar com a loja</Button>}
      </Stack>
    </Drawer>
  );
}

/**
 * Rodapé compacto: marca (logo, slogan, frase e redes) e três colunas de links (Comprar, Ajuda, Atendimento); embaixo,
 * a barra legal fina (dados da empresa à esquerda, políticas à direita). No celular, os links ficam em duas colunas.
 */
function Rodape() {
  const { identidade, loja } = usePage().props;
  const cidade = loja?.cidadeCondicional.split('/')[0] ?? '';
  const zap = loja ? linkWhatsApp(loja.whatsapp, mensagemLoja(identidade.nome)) : null;
  const insta = loja?.instagram ? `https://instagram.com/${loja.instagram}` : null;
  const horario = identidade.empresa?.horario;
  const titulo = { fontSize: 11, fontWeight: 700, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'marca.creme', mb: 0.5 } as const;
  const link = { color: 'marca.areia', textDecoration: 'none', fontSize: 14, lineHeight: 1.4, width: 'fit-content', transition: 'color .2s', '&:hover': { color: 'marca.creme' } } as const;
  const rede = { width: 40, height: 40, borderRadius: '50%', display: 'grid', placeItems: 'center', color: 'marca.creme', border: '1px solid rgba(246,242,236,.2)', transition: 'all .25s', '&:hover': { bgcolor: 'marca.creme', color: 'marca.marrom-950', borderColor: 'marca.creme' } } as const;
  const coluna = (nome: string, itens: ReactNode) => (
    <Stack component="nav" aria-label={nome} spacing={1.25} sx={{ minWidth: 0 }}>
      <Typography sx={titulo}>{nome}</Typography>
      {itens}
    </Stack>
  );
  return (
    <Box component="footer" className="loja-grao" sx={{ mt: { xs: 10, sm: 14 }, bgcolor: 'marca.marrom-950', color: 'marca.areia', borderRadius: { sm: '24px 24px 0 0' } }}>
      <Box sx={{ maxWidth: LARGURA, mx: 'auto', px: 'var(--loja-margem)' }}>
        <Box sx={{ py: { xs: 5, sm: 6 }, display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: '1.5fr 1fr 1fr 1.2fr' }, columnGap: { xs: 3, md: 6 }, rowGap: { xs: 4, md: 0 } }}>
          <Box sx={{ gridColumn: { xs: '1 / -1', md: 'auto' }, minWidth: 0 }}>
            <Box component="img" src={identidade.logoClara.url} alt={identidade.nome} sx={{ height: 44, width: 'auto', display: 'block' }} />
            {identidade.slogan && <Typography sx={{ ...estiloTitulo, mt: 1.75, color: 'marca.creme', fontSize: 20, lineHeight: 1.15 }}>{identidade.slogan}</Typography>}
            <Typography sx={{ mt: 1, fontSize: 13.5, maxWidth: 320, lineHeight: 1.6 }}>Hering e John John originais, com estoque pronto em {cidade} (SC).</Typography>
            <Stack direction="row" spacing={1} sx={{ mt: 2.5 }}>
              {zap && <Box component="a" href={zap} target="_blank" rel="noopener" aria-label="WhatsApp da loja" sx={rede}><WhatsApp sx={{ fontSize: 19 }} /></Box>}
              {insta && <Box component="a" href={insta} target="_blank" rel="noopener" aria-label={`Instagram @${loja?.instagram}`} sx={rede}><Instagram sx={{ fontSize: 19 }} /></Box>}
            </Stack>
          </Box>
          {coluna('Comprar', LINKS.map(l => <LinkSimples key={l.href} href={l.href} sx={link}>{l.rotulo}</LinkSimples>))}
          {coluna('Ajuda', <>
            <LinkSimples href="/minha-conta" sx={link}>Minha conta</LinkSimples>
            <LinkSimples href="/minha-conta/favoritos" sx={link}>Favoritos</LinkSimples>
            <LinkSimples href="/sacola" sx={link}>Sacola</LinkSimples>
            <LinkSimples href="/trocas" sx={link}>Trocas e devoluções</LinkSimples>
          </>)}
          <Box sx={{ gridColumn: { xs: '1 / -1', md: 'auto' }, minWidth: 0 }}>
            {coluna('Atendimento', <>
              <Typography sx={{ fontSize: 14, lineHeight: 1.5 }}>De pessoa para pessoa, pelo WhatsApp.{horario ? <><br />{horario}</> : null}</Typography>
              {zap && (
                <Box component="a" href={zap} target="_blank" rel="noopener" sx={{ mt: 0.5, display: 'inline-flex', alignItems: 'center', gap: 1, width: 'fit-content', height: 42, px: 2, borderRadius: 999, bgcolor: 'whatsapp.main', color: '#fff', fontSize: 14, fontWeight: 600, textDecoration: 'none', transition: 'background-color .2s', '&:hover': { bgcolor: 'whatsapp.dark' } }}>
                  <WhatsApp sx={{ fontSize: 18 }} />Falar com a loja
                </Box>
              )}
              {insta && <Box component="a" href={insta} target="_blank" rel="noopener" sx={link}>@{loja?.instagram}</Box>}
            </>)}
          </Box>
        </Box>
        <RodapeLegal escuro linha copyright={`© ${new Date().getFullYear()} ${identidade.nome}`} />
      </Box>
    </Box>
  );
}

/** Botão do WhatsApp da loja no canto. Some na sacola, na peça e na conta, que já têm os botões de WhatsApp. */
function WhatsAppFlutuante() {
  const { loja, identidade } = usePage().props;
  const url = usePage().url;
  if (!loja || /^\/(sacola|produto\/|minha-conta)/.test(url)) return null;
  return (
    <motion.div initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.8, type: 'spring', stiffness: 260, damping: 18 }}
      style={{ position: 'fixed', right: 16, bottom: 24, zIndex: 30 }}>
      <Fab color="whatsapp" href={linkWhatsApp(loja.whatsapp, mensagemLoja(identidade.nome))} target="_blank" rel="noopener" aria-label="Falar com a loja no WhatsApp"
        sx={{ boxShadow: '0 12px 28px -10px rgba(24,122,72,.65)', mb: url.startsWith('/catalogo') ? { xs: 7, lg: 0 } : 0,
          '&::before': { content: '""', position: 'absolute', inset: 0, borderRadius: '50%', border: '2px solid', borderColor: 'whatsapp.main', animation: 'pulso-zap 2.6s ease-out infinite', '@media (prefers-reduced-motion: reduce)': { animation: 'none' } },
          '@keyframes pulso-zap': { '0%': { transform: 'scale(1)', opacity: 0.7 }, '100%': { transform: 'scale(1.6)', opacity: 0 } } }}>
        <WhatsApp sx={{ fontSize: 30 }} />
      </Fab>
    </motion.div>
  );
}

/**
 * Mini sacola: aparece ao pôr uma peça (sem bloquear a tela) com a peça, a barra do frete grátis e o total. Fecha sozinha
 * em 6 s (menos com o mouse em cima).
 */
function MiniSacola() {
  const s = useSacola();
  const url = usePage().url;
  const pausada = useRef(false);
  const [desde, setDesde] = useState(0);
  const ultimo = s.ultimo;
  useEffect(() => { if (ultimo) setDesde(ultimo.em); }, [ultimo]);
  useEffect(() => { s.fecharUltimo(); }, [url]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ultimo) return;
    const t = setInterval(() => { if (!pausada.current && Date.now() - desde > 6000) s.fecharUltimo(); }, 500);
    return () => clearInterval(t);
  }, [ultimo, desde]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <AnimatePresence>
      {ultimo && (
        <motion.div key="mini-sacola" initial={{ opacity: 0, y: -16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12, scale: 0.98 }} transition={{ duration: 0.35, ease: SUAVE }}
          style={{ position: 'fixed', zIndex: 40, top: 12, right: 12 }} className="mini-sacola">
          <Box role="status" aria-live="polite" onMouseEnter={() => { pausada.current = true; }} onMouseLeave={() => { pausada.current = false; setDesde(Date.now()); }}
            sx={{ width: { xs: 'calc(100vw - 24px)', sm: 400 }, borderRadius: 5, overflow: 'hidden', border: 1, borderColor: 'divider', bgcolor: 'rgba(255,253,249,.94)', backdropFilter: 'blur(18px) saturate(1.4)', boxShadow: '0 30px 60px -24px rgba(46,37,32,.45)' }}>
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', pl: 2.5, pr: 1, height: 56 }}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', color: 'success.main', fontWeight: 600, fontSize: 14 }}>
                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 15, delay: 0.1 }} style={{ display: 'flex' }}>
                  <Box sx={{ width: 24, height: 24, borderRadius: '50%', bgcolor: 'success.main', color: 'marca.creme', display: 'grid', placeItems: 'center' }}><Check sx={{ fontSize: 15 }} /></Box>
                </motion.span>
                <span>Peça na sacola</span>
              </Stack>
              <IconButton onClick={() => s.fecharUltimo()} aria-label="Fechar"><Close /></IconButton>
            </Stack>
            <Stack direction="row" spacing={2} sx={{ px: 2.5, pb: 2 }}>
              <Box sx={{ position: 'relative', width: 68, flexShrink: 0, aspectRatio: '3 / 4', borderRadius: 3, overflow: 'hidden', bgcolor: 'marca.bege' }}><FotoCheia src={ultimo.item.imagem} /></Box>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontSize: 14, fontWeight: 600, color: 'marca.marrom-950', lineHeight: 1.3 }}>{ultimo.item.nome}</Typography>
                <Typography sx={{ fontSize: 13, color: 'text.secondary', mt: 0.5 }}>Tam. {ultimo.item.tamanho}{ultimo.item.cor ? ` · ${ultimo.item.cor}` : ''}</Typography>
                <Typography sx={{ fontSize: 15, fontWeight: 800, mt: 0.5 }}>{brl(ultimo.item.preco)}</Typography>
              </Box>
            </Stack>
            <Box sx={{ px: 2.5, pb: 2.5, display: 'grid', gap: 1.5 }}>
              <BarraFreteGratis subtotal={s.subtotal} compacta />
              <Stack direction="row" sx={{ justifyContent: 'space-between', fontSize: 14, borderRadius: 3, bgcolor: 'background.default', px: 2, py: 1.25 }}>
                <Box component="span" sx={{ color: 'text.secondary' }}>Sua sacola · {plural(s.quantidade, 'peça', 'peças')}</Box>
                <strong>{brl(s.subtotal)}</strong>
              </Stack>
              <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
                <Button variant="outlined" onClick={() => s.fecharUltimo()} sx={{ height: 48, borderRadius: 2.5, borderColor: 'marca.borda-forte' }}>Continuar</Button>
                <Button variant="contained" href="/sacola" endIcon={<ShoppingBagOutlined />} sx={{ height: 48, borderRadius: 2.5 }}>Ver sacola</Button>
              </Box>
            </Box>
          </Box>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
