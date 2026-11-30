import { useEffect, useRef, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import { AnimatePresence, motion } from 'motion/react';
import { Box, Button, Chip, Dialog, IconButton, InputBase, Skeleton, Stack, Typography, useMediaQuery, useTheme } from '@mui/material';
import { ArrowForward, Close, History, Search, TrendingUp } from '@mui/icons-material';
import { brl, descontoPct } from '@/lib/dinheiro';
import { getJson } from '@/lib/http';
import { plural } from '@/lib/pedido';
import { LinkSimples } from './LinkSimples';
import { SUAVE } from './Movimento';
import { estiloRotulo, FotoCheia } from './Vitrine';

type Peca = { referencia: string; nome: string; marca: string; cor: string | null; preco: number; precoCheio: number; imagem: string | null; disponivel: boolean };
type Resultado = { pecas: Peca[]; categorias: { rotulo: string; href: string }[]; total: number };

const CHAVE_RECENTES = 'dcerutti:buscas';
const lerRecentes = (): string[] => { try { const l = JSON.parse(localStorage.getItem(CHAVE_RECENTES) ?? '[]'); return Array.isArray(l) ? l.slice(0, 5) : []; } catch { return []; } };
const guardarRecente = (q: string) => { try { localStorage.setItem(CHAVE_RECENTES, JSON.stringify([q, ...lerRecentes().filter(x => x.toLowerCase() !== q.toLowerCase())].slice(0, 5))); } catch { /* sem armazenamento */ } };

/** Busca instantânea (docs/30): sugestões enquanto digita, buscas recentes e categorias populares; Enter abre o catálogo. */
export function BuscaInstantanea({ aberta, fechar, termoInicial = '' }: { aberta: boolean; fechar: () => void; termoInicial?: string }) {
  const { loja } = usePage().props;
  const tema = useTheme();
  const celular = useMediaQuery(tema.breakpoints.down('md'));
  const [termo, setTermo] = useState(termoInicial);
  const [r, setR] = useState<Resultado | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [recentes, setRecentes] = useState<string[]>([]);
  const ultima = useRef(0);
  useEffect(() => { if (aberta) { setTermo(termoInicial); setRecentes(lerRecentes()); } }, [aberta]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const q = termo.trim();
    if (q.length < 2) { setR(null); setCarregando(false); return; }
    setCarregando(true);
    const id = ++ultima.current;
    const t = setTimeout(() => {
      getJson<Resultado>(`/busca/sugestoes?q=${encodeURIComponent(q)}`)
        .then(d => { if (id === ultima.current) setR(d); })
        .catch(() => { if (id === ultima.current) setR({ pecas: [], categorias: [], total: 0 }); })
        .finally(() => { if (id === ultima.current) setCarregando(false); });
    }, 180);
    return () => clearTimeout(t);
  }, [termo]);

  const irPara = (q: string) => {
    const limpo = q.trim();
    if (limpo) guardarRecente(limpo);
    fechar();
    router.visit(limpo ? `/catalogo?q=${encodeURIComponent(limpo)}` : '/catalogo');
  };
  const q = termo.trim();

  return (
    <Dialog open={aberta} onClose={fechar} fullScreen={celular} fullWidth maxWidth="md" aria-label="Buscar no catálogo"
      slotProps={{ paper: { sx: { alignSelf: { md: 'flex-start' }, mt: { md: 3 }, borderRadius: { md: 5 }, bgcolor: 'background.paper', overflow: 'hidden' } }, backdrop: { sx: { bgcolor: 'rgba(46,37,32,.35)', backdropFilter: 'blur(4px)' } } }}>
      <Box component="form" role="search" onSubmit={e => { e.preventDefault(); irPara(termo); }}
        sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: { xs: 2, sm: 3 }, height: 72, borderBottom: 1, borderColor: 'divider', flexShrink: 0 }}>
        <Search sx={{ color: 'secondary.main', fontSize: 26 }} />
        <InputBase autoFocus value={termo} onChange={e => setTermo(e.target.value)} placeholder="Buscar peça, cor ou referência" inputProps={{ 'aria-label': 'Buscar no catálogo', maxLength: 80, enterKeyHint: 'search' }}
          sx={{ flex: 1, fontSize: { xs: 18, sm: 20 }, fontWeight: 500 }} />
        {termo && <Button onClick={() => setTermo('')} size="small" sx={{ color: 'text.secondary' }}>Limpar</Button>}
        <IconButton onClick={fechar} aria-label="Fechar a busca"><Close /></IconButton>
      </Box>

      <Box sx={{ p: { xs: 2, sm: 3 }, overflowY: 'auto', maxHeight: { md: '70vh' } }}>
        <AnimatePresence mode="wait" initial={false}>
          {q.length < 2 ? (
            <motion.div key="inicio" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              {recentes.length > 0 && (
                <Box sx={{ mb: 3 }}>
                  <Typography sx={{ ...estiloRotulo, mb: 1.5 }}>Buscas recentes</Typography>
                  <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
                    {recentes.map(t => <Chip key={t} icon={<History sx={{ fontSize: 16 }} />} label={t} onClick={() => irPara(t)} variant="outlined" sx={{ height: 36, borderRadius: 2.5, borderColor: 'divider' }} />)}
                  </Stack>
                </Box>
              )}
              {!!loja?.atalhos.length && (
                <Box>
                  <Typography sx={{ ...estiloRotulo, mb: 1.5 }}>Mais procuradas</Typography>
                  <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
                    {loja.atalhos.map(a => (
                      <Chip key={a.href} clickable icon={<TrendingUp sx={{ fontSize: 16 }} />} label={a.rotulo} onClick={() => { fechar(); router.visit(a.href); }}
                        sx={{ height: 36, borderRadius: 2.5, bgcolor: 'background.default', border: 1, borderColor: 'divider', '&:hover': { bgcolor: 'marca.bege' } }} />
                    ))}
                  </Stack>
                </Box>
              )}
            </motion.div>
          ) : carregando && !r ? (
            <motion.div key="carregando" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)' }, gap: 2 }}>
                {Array.from({ length: 6 }, (_, i) => <Box key={i}><Skeleton variant="rounded" sx={{ aspectRatio: '3 / 4', height: 'auto', borderRadius: 4 }} /><Skeleton width="80%" /><Skeleton width="40%" /></Box>)}
              </Box>
            </motion.div>
          ) : r && r.total === 0 && !r.categorias.length ? (
            <motion.div key="nada" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <Box sx={{ textAlign: 'center', py: 6 }}>
                <Typography sx={{ fontFamily: 'Fraunces, Georgia, serif', fontSize: 24, color: 'marca.marrom-950' }}>Nada com “{q}”</Typography>
                <Typography sx={{ color: 'text.secondary', mt: 1 }}>Tente uma palavra mais simples, a cor ou a referência da etiqueta.</Typography>
              </Box>
            </motion.div>
          ) : r ? (
            <motion.div key="resultado" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease: SUAVE }}>
              {r.categorias.length > 0 && (
                <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, mb: 3 }}>
                  {r.categorias.map(c => <Chip key={c.href} clickable label={`Categoria: ${c.rotulo}`} onClick={() => { fechar(); router.visit(c.href); }} sx={{ height: 36, borderRadius: 2.5, bgcolor: 'marca.bege', fontWeight: 600 }} />)}
                </Stack>
              )}
              {r.pecas.length > 0 && (
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)' }, gap: { xs: 1.5, sm: 2.5 } }}>
                  {r.pecas.map((p, i) => {
                    const desconto = descontoPct(p.preco, p.precoCheio);
                    return (
                      <motion.div key={p.referencia} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04, duration: 0.35, ease: SUAVE }}>
                        <LinkSimples href={`/produto/${encodeURIComponent(p.referencia)}`} onClick={() => { guardarRecente(q); fechar(); }}
                          sx={{ display: 'block', textDecoration: 'none', color: 'inherit', '&:hover img': { transform: 'scale(1.05)' } }}>
                          <Box sx={{ position: 'relative', aspectRatio: '3 / 4', borderRadius: 4, overflow: 'hidden', bgcolor: 'marca.bege', '& img': { transition: 'transform .6s cubic-bezier(.2,.8,.2,1)' } }}>
                            <FotoCheia src={p.imagem} sx={p.disponivel ? undefined : { filter: 'grayscale(60%)', opacity: 0.75 }} />
                            {desconto > 0 && <Box sx={{ position: 'absolute', left: 8, top: 8, px: 1, py: 0.25, borderRadius: 2.5, bgcolor: 'rgba(46,37,32,.88)', color: 'marca.creme', fontSize: 11, fontWeight: 700 }}>−{desconto}%</Box>}
                          </Box>
                          <Typography sx={{ mt: 1, fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'text.secondary' }}>{p.marca}</Typography>
                          <Typography sx={{ fontSize: 14, lineHeight: 1.3, color: 'marca.marrom-950', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.nome}</Typography>
                          <Typography sx={{ fontWeight: 800, mt: 0.25, color: desconto > 0 ? 'imperdivel.main' : 'marca.marrom-950' }}>{p.disponivel ? brl(p.preco) : 'Esgotado'}</Typography>
                        </LinkSimples>
                      </motion.div>
                    );
                  })}
                </Box>
              )}
              {r.total > 0 && (
                <Button onClick={() => irPara(termo)} fullWidth variant="contained" endIcon={<ArrowForward />} sx={{ mt: 3, height: 52, borderRadius: 2.5 }}>
                  Ver {r.total > r.pecas.length ? `os ${plural(r.total, 'resultado', 'resultados')}` : 'no catálogo'}
                </Button>
              )}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </Box>
    </Dialog>
  );
}
