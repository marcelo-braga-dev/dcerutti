import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { router, usePage } from '@inertiajs/react';
import { motion } from 'motion/react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Divider, Drawer, IconButton, Stack, Typography } from '@mui/material';
import { ArrowForward, Close, ExpandMore, PersonOutlined, WhatsApp } from '@mui/icons-material';
import { LinkSimples } from './LinkSimples';
import { FotoCheia, estiloTitulo } from './Vitrine';
import { SUAVE } from './Movimento';
import { linkWhatsApp } from '@/lib/whatsapp';
import type { GeneroDoMenu, LinkDoMenu } from '@/types/inertia';

/** Largura máxima do conteúdo da loja. */
export const LARGURA = 1440;
export const mensagemLoja = (nome: string) => `Olá! Vim pelo catálogo da ${nome}.`;

type Genero = 'feminino' | 'masculino';
/** Itens do menu que abrem um painel. */
export type Painel = Genero | 'marcas';
const NOME: Record<Painel, string> = { feminino: 'Feminino', masculino: 'Masculino', marcas: 'Marcas' };

/** Menu da loja: poucos itens, cada um para um lugar diferente. "Marcas" não tem página própria: só abre o painel. */
const ITENS: { rotulo: string; href?: string; painel?: Painel; destaque?: boolean; institucional?: boolean; ativo: (p: URLSearchParams, url: string) => boolean }[] = [
  { rotulo: 'Feminino', href: '/catalogo?genero=feminino', painel: 'feminino', ativo: p => p.get('genero') === 'feminino' },
  { rotulo: 'Masculino', href: '/catalogo?genero=masculino', painel: 'masculino', ativo: p => p.get('genero') === 'masculino' },
  { rotulo: 'Marcas', painel: 'marcas', ativo: p => !!p.get('marca') },
  { rotulo: 'Novidades', href: '/catalogo?ordem=novidades', ativo: p => p.get('ordem') === 'novidades' },
  { rotulo: 'Ofertas', href: '/catalogo?ofertas=1', destaque: true, ativo: p => ['ofertas', 'promo', 'imperdivel'].some(k => p.get(k) === '1') },
  { rotulo: 'Quem somos', href: '/quem-somos', institucional: true, ativo: (_, url) => url.startsWith('/quem-somos') },
];
export const LINKS_RODAPE = [...ITENS.flatMap(i => (i.href && !i.institucional ? [{ href: i.href, rotulo: i.rotulo }] : [])), { href: '/catalogo', rotulo: 'Ver tudo' }];

/** Filtros do endereço aberto (vazio fora do catálogo) e o endereço, para marcar o item ativo. */
function useFiltrosAbertos() {
  const { url } = usePage();
  return { filtros: new URLSearchParams(url.startsWith('/catalogo') ? url.split('?')[1] ?? '' : ''), url };
}

/**
 * Barra do computador. Com o mouse, o painel abre ao passar por cima; no toque, o primeiro toque abre e o segundo vai para
 * a página; no teclado, seta para baixo abre e entra no painel e Esc fecha (LojaLayout).
 */
export function BarraMenu({ aberto, abrir, mostrar }: { aberto: Painel | null; abrir: (p: Painel | null) => void; mostrar: (p: Painel | null) => void }) {
  const { filtros, url } = useFiltrosAbertos();
  const toque = useRef(false);
  const tecla = (e: KeyboardEvent, painel?: Painel) => {
    if (e.key !== 'ArrowDown' || !painel) return;
    e.preventDefault();
    mostrar(painel);
    setTimeout(() => document.querySelector<HTMLElement>('#menu-grande a')?.focus(), 60);
  };
  return (
    <Box component="nav" aria-label="Seções" sx={{ display: { xs: 'none', lg: 'flex' }, alignItems: 'center', gap: 0.25, height: '100%', flexShrink: 0 }}>
      {ITENS.map(i => {
        const ativo = i.ativo(filtros, url);
        const expandido = !!i.painel && aberto === i.painel;
        return (
          <Box key={i.rotulo} sx={{ height: '100%', display: 'flex', alignItems: 'center' }} onMouseEnter={() => abrir(i.painel ?? null)}>
            <Button {...(i.href ? { href: i.href } : {})} data-painel={i.painel} aria-current={ativo ? 'page' : undefined} aria-expanded={i.painel ? expandido : undefined} aria-controls={expandido ? 'menu-grande' : undefined}
              endIcon={i.painel ? <ExpandMore sx={{ transition: 'transform .2s', transform: expandido ? 'rotate(180deg)' : 'none' }} /> : undefined}
              onPointerDown={e => { toque.current = e.pointerType !== 'mouse'; }} onKeyDown={e => { toque.current = false; tecla(e, i.painel); }}
              onClick={e => { if (i.painel && !expandido && (!i.href || toque.current)) { e.preventDefault(); mostrar(i.painel); } }}
              sx={{ position: 'relative', height: 40, px: { lg: 1.25, xl: 1.75 }, whiteSpace: 'nowrap', borderRadius: 2.5, fontWeight: 600, fontSize: 14, color: i.destaque ? 'imperdivel.main' : 'marca.marrom-950', bgcolor: ativo || expandido ? 'marca.bege' : 'transparent', '& .MuiButton-endIcon': { ml: 0.25, mr: -0.5 }, '&:hover': { bgcolor: 'marca.bege' } }}>
              {i.rotulo}
            </Button>
          </Box>
        );
      })}
    </Box>
  );
}

/** Celular e tablet: os mesmos itens em fichas que deslizam. "Marcas" abre o menu lateral já nas marcas. */
export function FichasMenu({ escondido, abrirMarcas }: { escondido: boolean; abrirMarcas: () => void }) {
  const { filtros, url } = useFiltrosAbertos();
  return (
    <Box component="nav" aria-label="Seções" sx={{ display: { xs: escondido ? 'none' : 'flex', lg: 'none' }, maxWidth: LARGURA, mx: 'auto', px: 'var(--loja-margem)', gap: 1, overflowX: 'auto', scrollbarWidth: 'none', pb: 1.25 }}>
      {ITENS.map(i => {
        const ativo = i.ativo(filtros, url);
        return (
          <Button key={i.rotulo} {...(i.href ? { href: i.href } : { onClick: abrirMarcas })} size="small" aria-current={ativo ? 'page' : undefined}
            sx={{ flexShrink: 0, borderRadius: 2.5, px: 2, height: 34, fontWeight: 600, color: ativo ? 'marca.creme' : i.destaque ? 'imperdivel.main' : 'marca.marrom-950', bgcolor: ativo ? 'marca.marrom-950' : 'background.default', border: 1, borderColor: ativo ? 'marca.marrom-950' : 'divider', '&:hover': { bgcolor: ativo ? 'marca.marrom-950' : 'marca.bege' } }}>
            {i.rotulo}
          </Button>
        );
      })}
    </Box>
  );
}

function LinhaMenu({ item }: { item: LinkDoMenu }) {
  return (
    <LinkSimples href={item.href} sx={{ display: 'flex', alignItems: 'center', px: 1, minHeight: 44, borderRadius: 2, fontSize: 15, fontWeight: 500, color: 'marca.marrom-950', '&:hover, &:focus-visible': { bgcolor: 'marca.bege' } }}>
      {item.rotulo}
    </LinkSimples>
  );
}

const linkDoPainel = { width: 'fit-content', color: 'marca.marrom-900', fontSize: 15, lineHeight: 1.35, textDecoration: 'underline', textDecorationColor: 'transparent', textUnderlineOffset: 4, transition: 'color .2s, text-decoration-color .2s', '&:hover, &:focus-visible': { color: 'secondary.main', textDecorationColor: 'currentColor' } } as const;

type Grupo = GeneroDoMenu['grupos'][number];
/** Divide os grupos em colunas de altura parecida (do maior para o menor, sempre na coluna mais baixa), na ordem original. */
function emColunas(grupos: Grupo[], total = 4): Grupo[][] {
  const colunas = Array.from({ length: Math.min(total, grupos.length) }, () => ({ altura: 0, indices: [] as number[] }));
  const altura = (i: number) => grupos[i].itens.length + 2;
  for (const i of grupos.map((_, i) => i).sort((x, y) => altura(y) - altura(x))) {
    const menor = colunas.reduce((m, c) => (c.altura < m.altura ? c : m));
    menor.altura += altura(i);
    menor.indices.push(i);
  }
  return colunas.map(c => c.indices.sort((x, y) => x - y)).sort((x, y) => x[0] - y[0]).map(c => c.map(i => grupos[i]));
}

/** Painel do computador: o gênero ocupa a largura da loja; as marcas, um cartão pequeno embaixo do botão. */
export function MenuGrande({ painel, manter, fechar }: { painel: Painel; manter: () => void; fechar: () => void }) {
  const menu = usePage().props.loja?.menu;
  if (!menu) return null;
  const marcas = painel === 'marcas';
  const esquerda = marcas ? document.querySelector('[data-painel="marcas"]')?.getBoundingClientRect().left ?? 0 : 0;
  return (
    <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25, ease: SUAVE }}
      onMouseEnter={manter} onMouseLeave={fechar} style={{ position: 'absolute', left: esquerda, right: marcas ? 'auto' : 0, top: '100%' }}>
      <Box id="menu-grande" role="region" aria-label={NOME[painel]} sx={{ display: { xs: 'none', lg: 'block' }, maxHeight: 'calc(100dvh - 130px)', overflowY: 'auto', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', borderTop: 0, boxShadow: '0 28px 48px -28px rgba(46,37,32,.45)', ...(marcas ? { borderRadius: '0 0 20px 20px' } : { borderInline: 0 }) }}>
        {marcas ? <Marcas marcas={menu.marcas} /> : <Categorias painel={painel} genero={menu[painel]} unissex={menu.unissex} />}
      </Box>
    </motion.div>
  );
}

function Marcas({ marcas }: { marcas: LinkDoMenu[] }) {
  return (
    <Box sx={{ p: 3, display: 'grid', gridTemplateColumns: `repeat(${marcas.length > 6 ? 3 : 2}, max-content)`, columnGap: 5, rowGap: 1.5 }}>
      {marcas.map(m => <LinkSimples key={m.href} href={m.href} sx={linkDoPainel}>{m.rotulo}</LinkSimples>)}
    </Box>
  );
}

function Categorias({ painel, genero, unissex }: { painel: Genero; genero: GeneroDoMenu; unissex: boolean }) {
  const tudo = `/catalogo?genero=${painel}`;
  return (
    <Box sx={{ maxWidth: LARGURA, mx: 'auto', px: 'var(--loja-margem)', pt: 4.5, pb: 5, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 250px', gap: { lg: 5, xl: 8 } }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4, alignContent: 'start' }}>
        {emColunas(genero.grupos).map(coluna => (
          <Stack key={coluna[0].rotulo} spacing={4}>
            {coluna.map(g => (
              <Stack key={g.rotulo} spacing={1.25}>
                <Typography sx={{ ...estiloTitulo, fontSize: 18, lineHeight: 1.2, pb: 0.25 }}>{g.rotulo}</Typography>
                {g.itens.map(i => <LinkSimples key={i.href} href={i.href} sx={linkDoPainel}>{i.rotulo}</LinkSimples>)}
              </Stack>
            ))}
          </Stack>
        ))}
      </Box>
      <Stack spacing={1.5}>
        <LinkSimples href={tudo} sx={{ '&:hover img': { transform: 'scale(1.1)' }, '&:hover .seta': { transform: 'translateX(4px)' } }}>
          <Box sx={{ position: 'relative', height: 300, borderRadius: 5, overflow: 'hidden', bgcolor: 'marca.bege' }}>
            {genero.foto && <FotoCheia src={genero.foto} sizes="250px" sx={{ transform: 'scale(1.05)', transition: 'transform .8s cubic-bezier(.2,.8,.2,1)' }} />}
          </Box>
          <Stack direction="row" sx={{ mt: 1.75, alignItems: 'center', justifyContent: 'space-between' }}>
            <Typography sx={{ ...estiloTitulo, fontSize: 20, lineHeight: 1.2 }}>Ver tudo de {NOME[painel]}</Typography>
            <ArrowForward className="seta" sx={{ fontSize: 20, color: 'marca.marrom-950', transition: 'transform .3s' }} />
          </Stack>
        </LinkSimples>
        <Stack direction="row" spacing={2.5}>
          {unissex && <LinkSimples href="/catalogo?genero=unissex" sx={linkDoPainel}>Unissex</LinkSimples>}
          <LinkSimples href="/catalogo" sx={linkDoPainel}>Catálogo inteiro</LinkSimples>
        </Stack>
      </Stack>
    </Box>
  );
}

const TITULO_LATERAL = { fontFamily: 'Fraunces, Georgia, serif', fontWeight: 500, fontSize: 21, color: 'marca.marrom-950' } as const;

function Dobra({ titulo, aberta, alternar, interna = false, children }: { titulo: string; aberta?: boolean; alternar?: (x: boolean) => void; interna?: boolean; children: ReactNode }) {
  return (
    <Accordion {...(alternar ? { expanded: !!aberta, onChange: (_: unknown, x: boolean) => alternar(x) } : {})} disableGutters elevation={0} sx={{ bgcolor: 'transparent', '&:before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandMore />} sx={{ px: 1.5, minHeight: interna ? 44 : 52, '& .MuiAccordionSummary-content': { my: 0 } }}>
        <Typography component="span" sx={interna ? { fontWeight: 600, fontSize: 15, color: 'marca.marrom-950' } : TITULO_LATERAL}>{titulo}</Typography>
      </AccordionSummary>
      <AccordionDetails sx={{ pt: 0, pb: 1, pl: interna ? 1.5 : 1, pr: 1 }}>{children}</AccordionDetails>
    </Accordion>
  );
}

/** Menu lateral do celular: os itens da barra, com os grupos de categorias e as marcas que abrem e fecham. */
export function MenuCelular({ aberto, fechar }: { aberto: 'tudo' | 'marcas' | null; fechar: () => void }) {
  const { usuario, identidade, loja } = usePage().props;
  const [dobra, setDobra] = useState<Painel | null>(null);
  useEffect(() => { if (aberto) setDobra(aberto === 'marcas' ? 'marcas' : null); }, [aberto]);
  const cliente = usuario?.papel === 'cliente';
  const menu = loja?.menu;
  const tudo = { justifyContent: 'space-between', height: 44, px: 1, fontSize: 15, fontWeight: 700, color: 'marca.marrom-950' } as const;
  return (
    <Drawer open={!!aberto} onClose={fechar} slotProps={{ paper: { sx: { width: 'min(92vw, 420px)', bgcolor: 'background.paper' } } }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', px: 2, height: 64, flexShrink: 0 }}>
        <Box component="img" src={identidade.logo.url} alt={identidade.nome} sx={{ height: 32 }} />
        <IconButton onClick={fechar} aria-label="Fechar menu"><Close /></IconButton>
      </Stack>
      <Divider />
      <Box component="nav" aria-label="Menu da loja" sx={{ px: 1, py: 1 }}>
        {ITENS.map(i => {
          if (!i.painel || !menu)
            return i.href ? <Button key={i.rotulo} href={i.href} fullWidth sx={{ ...TITULO_LATERAL, justifyContent: 'flex-start', height: 52, px: 1.5, color: i.destaque ? 'imperdivel.main' : 'marca.marrom-950' }}>{i.rotulo}</Button> : null;
          const p = i.painel;
          return (
            <Dobra key={p} titulo={i.rotulo} aberta={dobra === p} alternar={x => setDobra(x ? p : null)}>
              {p === 'marcas' ? menu.marcas.map(m => <LinhaMenu key={m.href} item={m} />) : <>
                <Button href={i.href} fullWidth endIcon={<ArrowForward />} sx={{ ...tudo, px: 1.5 }}>Ver tudo de {i.rotulo}</Button>
                {menu[p].grupos.map(g => <Dobra key={g.rotulo} titulo={g.rotulo} interna>{g.itens.map(x => <LinhaMenu key={x.href} item={x} />)}</Dobra>)}
              </>}
            </Dobra>
          );
        })}
        <Divider sx={{ my: 1 }} />
        {menu?.unissex && <Button href="/catalogo?genero=unissex" fullWidth sx={{ ...tudo, px: 1.5, justifyContent: 'flex-start' }}>Unissex</Button>}
        <Button href="/catalogo" fullWidth sx={{ ...tudo, px: 1.5, justifyContent: 'flex-start' }}>Ver o catálogo inteiro</Button>
      </Box>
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
