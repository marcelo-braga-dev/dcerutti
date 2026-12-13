import { useEffect, useState, type ReactNode } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { Accordion, AccordionDetails, AccordionSummary, Badge, Box, Button, Chip, Drawer, IconButton, LinearProgress, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { Close, ExpandMore, GridView, Tune, ViewModule, ViewStream, WhatsApp, Window } from '@mui/icons-material';
import LojaLayout from '@/Layouts/LojaLayout';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { estiloTitulo, GradeProdutos, type Cartao } from '@/Components/loja/Vitrine';
import { contarFiltros, FAIXAS_PRECO, FILTROS_VAZIOS, GRUPOS_CATEGORIA, grupoTamanho, ORDENS, urlCatalogo, type Contagem, type Filtros, type ResultadoCatalogo } from '@/lib/catalogo';
import { linkWhatsApp } from '@/lib/whatsapp';

type Contagens = ResultadoCatalogo['contagens'];
const CHAVE_COLUNAS = 'dcerutti:colunas';
type Props = { filtros: Filtros; produtos: Cartao[]; total: number; temMais: boolean; contagens: Contagens; sugestoes: (Contagem & { grupo: string })[] };

/** Catálogo com filtros, ordem e "Carregar mais" (porta de src/app/(loja)/catalogo/page.tsx). */
export default function Catalogo({ filtros: f, produtos, total, temMais, contagens: c, sugestoes }: Props) {
  const { loja } = usePage().props;
  const [gaveta, setGaveta] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [colunas, setColunas] = useState<number>(() => { try { return Number(localStorage.getItem(CHAVE_COLUNAS)) || 0; } catch { return 0; } });
  const mudarColunas = (n: number) => { setColunas(n); try { localStorage.setItem(CHAVE_COLUNAS, String(n)); } catch { /* sem armazenamento */ } };
  // Filtro trocado (visita que preserva o estado): a grade esmaece até chegar a resposta.
  useEffect(() => {
    const inicio = router.on('start', e => { if (new URL(String(e.detail.visit.url), location.href).pathname === '/catalogo') setCarregando(true); });
    const fim = router.on('finish', () => setCarregando(false));
    return () => { inicio(); fim(); };
  }, []);
  const nome = (l: Contagem[], v: string | null) => (v ? l.find(x => x.valor === v)?.rotulo ?? null : null);
  const titulo = f.imperdivel ? 'Imperdível' : f.promo ? 'Promoções' : f.ofertas ? 'Ofertas' : f.q ? `Busca: “${f.q}”`
    : nome(c.categorias, f.categoria) ?? nome(c.generos, f.genero) ?? nome(c.marcas, f.marca) ?? 'Todas as peças';
  const nomeGenero = nome(c.generos, f.genero) ?? '';
  const rapidas = [...c.categorias].sort((a, b) => b.n - a.n).slice(0, 10);
  const nFiltros = contarFiltros(f);
  const parcelas = loja?.parcelas ?? 0;
  const ordem = (
    <TextField slotProps={{ select: { native: true }, inputLabel: { shrink: true } }} name="ordem" select size="small" label="Ordenar por" value={f.ordem} onChange={e => router.visit(urlCatalogo(f, { ordem: e.target.value as Filtros['ordem'] }), { preserveScroll: true })} sx={{ minWidth: 200 }}>
      {ORDENS.map(o => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
    </TextField>
  );

  return (
    <LojaLayout>
      <Head title="Catálogo" />
      <Box sx={{ pt: { xs: 2, sm: 4 }, pb: 4 }}>
        <Stack component="nav" direction="row" spacing={0.75} aria-label="Caminho" sx={{ fontSize: 14, color: 'text.secondary', flexWrap: 'wrap' }}>
          <LinkSimples href="/">Início</LinkSimples><span aria-hidden>/</span>
          {f.genero && titulo !== nomeGenero && <><LinkSimples href={urlCatalogo({ ...FILTROS_VAZIOS, genero: f.genero })}>{nomeGenero}</LinkSimples><span aria-hidden>/</span></>}
          <Box component="span" sx={{ color: 'marca.marrom-950' }}>{titulo}</Box>
        </Stack>
        <Stack direction="row" sx={{ mt: 1.5, flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2 }}>
          <Box>
            <Typography component="h1" sx={{ ...estiloTitulo, fontSize: 'clamp(2.25rem, 1.6rem + 2.4vw, 3.75rem)', lineHeight: 1, letterSpacing: '-0.02em' }}>{titulo}</Typography>
            <Typography color="text.secondary" sx={{ mt: 1.25 }}><span>{`${total.toLocaleString('pt-BR')} ${total === 1 ? 'peça' : 'peças'}`}</span>{parcelas > 1 ? ` · em até ${parcelas}x` : ''}</Typography>
          </Box>
        </Stack>

        {rapidas.length > 1 && (
          <Stack direction="row" spacing={1} aria-label="Categorias" sx={{ mt: 3, mx: { xs: 'calc(var(--loja-margem) * -1)', lg: 0 }, px: { xs: 'var(--loja-margem)', lg: 0 }, overflowX: 'auto', scrollbarWidth: 'none' }}>
            {rapidas.map(x => {
              const ativa = f.categoria === x.valor;
              return (
                <Chip key={x.valor} clickable onClick={() => router.visit(urlCatalogo(f, { categoria: ativa ? null : x.valor }), { preserveScroll: true })} aria-current={ativa ? 'true' : undefined}
                  label={<>{x.rotulo} <Box component="span" sx={{ fontSize: 12, opacity: 0.7, ml: 0.5 }}>{x.n}</Box></>}
                  sx={{ height: 40, px: 1, flexShrink: 0, borderRadius: 2.5, fontWeight: 500, border: 1, transition: 'all .2s', borderColor: ativa ? 'marca.marrom-950' : 'marca.borda-forte', bgcolor: ativa ? 'marca.marrom-950' : 'background.paper', color: ativa ? 'marca.creme' : 'marca.marrom-950', '&:hover': { borderColor: 'marca.marrom-950', bgcolor: ativa ? 'marca.marrom-950' : 'background.paper' } }} />
              );
            })}
          </Stack>
        )}

        {/* Barra fixa ao rolar: filtrar (celular), ordem e densidade da grade. */}
        <Box sx={{ position: 'sticky', top: { xs: 60, lg: 64 }, zIndex: 10, mt: 3, mx: { xs: 'calc(var(--loja-margem) * -1)', lg: 0 }, px: { xs: 'var(--loja-margem)', lg: 0 }, py: 1.25, bgcolor: 'rgba(255,253,249,.9)', backdropFilter: 'blur(14px)', borderBottom: 1, borderColor: 'divider' }}>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
            <Button onClick={() => setGaveta(true)} variant="outlined" startIcon={<Tune />} sx={{ display: { lg: 'none' }, height: 42, borderRadius: 2.5, borderColor: 'marca.borda-forte', color: 'marca.marrom-950', flexShrink: 0 }}>
              Filtrar e ordenar{nFiltros > 0 && <Badge badgeContent={nFiltros} color="primary" sx={{ ml: 2, mr: 0.5 }} />}
            </Button>
            <Typography sx={{ display: { xs: 'none', lg: 'block' }, fontSize: 14, color: 'text.secondary' }}>{nFiltros > 0 ? `${nFiltros} ${nFiltros === 1 ? 'filtro' : 'filtros'} · ` : ''}{total.toLocaleString('pt-BR')} {total === 1 ? 'peça' : 'peças'}</Typography>
            <Box sx={{ flex: 1 }} />
            <ToggleButtonGroup exclusive size="small" value={colunas || null} onChange={(_, v) => v != null && mudarColunas(v)} aria-label="Peças por linha" sx={{ '& .MuiToggleButton-root': { border: 0, borderRadius: '8px !important', px: 1, color: 'text.secondary', '&.Mui-selected': { bgcolor: 'marca.bege', color: 'marca.marrom-950' } } }}>
              <Tooltip title="Uma por linha"><ToggleButton value={1} aria-label="Uma peça por linha" sx={{ display: { md: 'none' } }}><ViewStream fontSize="small" /></ToggleButton></Tooltip>
              <Tooltip title="Duas por linha"><ToggleButton value={2} aria-label="Duas peças por linha" sx={{ display: { md: 'none' } }}><GridView fontSize="small" /></ToggleButton></Tooltip>
              <Tooltip title="Três por linha"><ToggleButton value={3} aria-label="Três peças por linha" sx={{ display: { xs: 'none', md: 'inline-flex' } }}><ViewModule fontSize="small" /></ToggleButton></Tooltip>
              <Tooltip title="Quatro por linha"><ToggleButton value={4} aria-label="Quatro peças por linha" sx={{ display: { xs: 'none', xl: 'inline-flex' } }}><Window fontSize="small" /></ToggleButton></Tooltip>
            </ToggleButtonGroup>
            <Box sx={{ display: { xs: 'none', lg: 'block' } }}>{ordem}</Box>
          </Stack>
          {carregando && <LinearProgress sx={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 2 }} />}
        </Box>

        <Box sx={{ mt: 3, display: 'grid', gridTemplateColumns: { lg: '272px 1fr' }, gap: { xs: 4, xl: 6 } }}>
          <Box component="aside" aria-label="Filtros" sx={{ display: { xs: 'none', lg: 'block' }, position: 'sticky', top: 150, alignSelf: 'start', maxHeight: 'calc(100dvh - 11rem)', overflowY: 'auto', pr: 1.5, scrollbarWidth: 'thin' }}>
            <PainelFiltros f={f} c={c} cabecalho />
          </Box>
          <Box sx={{ minWidth: 0, opacity: carregando ? 0.45 : 1, transition: 'opacity .25s', pointerEvents: carregando ? 'none' : undefined }} aria-busy={carregando}>
            <FiltrosAtivos f={f} c={c} />
            {produtos.length === 0 ? <SemResultado f={f} sugestoes={sugestoes} whatsapp={loja?.whatsapp ?? ''} /> : <GradeProdutos produtos={produtos} parcelas={parcelas} colunas={colunas || undefined} />}
            {produtos.length > 0 && (
              <Stack spacing={1.5} sx={{ mt: 8, alignItems: 'center', textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">Você viu {produtos.length.toLocaleString('pt-BR')} de {total.toLocaleString('pt-BR')} peças</Typography>
                <LinearProgress variant="determinate" value={(produtos.length / total) * 100} sx={{ width: 240, height: 3, borderRadius: 2, bgcolor: 'marca.bege' }} />
                {temMais && <Button href={urlCatalogo(f, { pagina: f.pagina + 1 })} variant="outlined" size="large" sx={{ mt: 1.5, px: 5, height: 52, borderRadius: 2.5, borderColor: 'marca.borda-forte', color: 'marca.marrom-950', '&:hover': { bgcolor: 'marca.marrom-950', color: 'marca.creme' } }} {...{ preserveScroll: true }}>Carregar mais peças</Button>}
              </Stack>
            )}
          </Box>
        </Box>
      </Box>

      {/* Celular: a gaveta de filtros; cada filtro é um link e a gaveta fica aberta até "Ver N peças". */}
      <Drawer anchor="bottom" open={gaveta} onClose={() => setGaveta(false)} slotProps={{ paper: { sx: { borderTopLeftRadius: 16, borderTopRightRadius: 16, maxHeight: '88dvh' } } }}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', px: 2.5, pt: 2 }}>
          <Typography sx={{ ...estiloTitulo, fontSize: 24 }}>Filtrar e ordenar</Typography>
          <IconButton onClick={() => setGaveta(false)} aria-label="Fechar"><Close /></IconButton>
        </Stack>
        <Box sx={{ px: 2.5, py: 2, overflowY: 'auto', display: 'grid', gap: 3 }}>
          {ordem}
          <PainelFiltros f={f} c={c} />
        </Box>
        <Box sx={{ p: 2, borderTop: 1, borderColor: 'divider' }}>
          <Button fullWidth variant="contained" size="large" onClick={() => setGaveta(false)} sx={{ borderRadius: 2.5, height: 52 }}>Ver {total.toLocaleString('pt-BR')} {total === 1 ? 'peça' : 'peças'}</Button>
        </Box>
      </Drawer>
    </LojaLayout>
  );
}

function Opcao({ href, ativo, n, children }: { href: string; ativo: boolean; n?: number; children: ReactNode }) {
  return (
    <LinkSimples href={href} preserveScroll preserveState aria-current={ativo ? 'true' : undefined}
      sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, py: 0.75, px: 1, borderRadius: 2, fontSize: 14, fontWeight: ativo ? 700 : 400, color: 'marca.marrom-950', bgcolor: ativo ? 'marca.bege' : 'transparent', '&:hover': { bgcolor: 'marca.creme' } }}>
      <span>{children}</span>{n != null && <Box component="span" sx={{ fontSize: 12, color: 'text.secondary' }}>{n}</Box>}
    </LinkSimples>
  );
}

function Secao({ titulo, valor, aberta = true, children }: { titulo: string; valor?: string | null; aberta?: boolean; children: ReactNode }) {
  return (
    <Accordion defaultExpanded={aberta || !!valor} disableGutters elevation={0} sx={{ bgcolor: 'transparent', borderBottom: 1, borderColor: 'divider', '&:before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandMore />} sx={{ px: 0 }}>
        <Typography sx={{ fontWeight: 700, color: 'marca.marrom-950', fontSize: 15 }}>{titulo}{valor && <Box component="span" sx={{ fontWeight: 400, color: 'text.secondary' }}> · {valor}</Box>}</Typography>
      </AccordionSummary>
      <AccordionDetails sx={{ px: 0, pt: 0 }}>{children}</AccordionDetails>
    </Accordion>
  );
}

function PainelFiltros({ f, c, cabecalho = false }: { f: Filtros; c: Contagens; cabecalho?: boolean }) {
  const ativos = contarFiltros(f) - (f.q ? 1 : 0);
  const nome = (l: Contagem[], v: string | null) => (v ? l.find(x => x.valor === v)?.rotulo ?? v : null);
  const grupos = [...GRUPOS_CATEGORIA.map(g => g.rotulo), 'Outros'].map(rotulo => ({ rotulo, itens: c.categorias.filter(x => x.grupo === rotulo) })).filter(g => g.itens.length);
  const letras = c.tamanhos.filter(t => grupoTamanho(t.valor) === 'letras');
  const numeros = c.tamanhos.filter(t => grupoTamanho(t.valor) === 'numeracao');
  const ofertas = [f.ofertas && 'Todas', f.promo && 'Em promoção', f.imperdivel && 'Imperdível'].filter(Boolean).join(', ') || null;
  const tamanhos = (rotulo: string, itens: Contagem[]) => itens.length > 0 && (
    <Box>
      <Typography variant="caption" color="text.secondary">{rotulo}</Typography>
      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.75, mt: 0.5 }}>
        {itens.map(t => {
          const ativo = f.tamanho === t.valor;
          return (
            <LinkSimples key={t.valor} href={urlCatalogo(f, { tamanho: ativo ? null : t.valor })} preserveScroll preserveState aria-current={ativo ? 'true' : undefined} title={`${t.n} peças`}
              sx={{ minWidth: 44, height: 40, px: 1, display: 'grid', placeItems: 'center', borderRadius: 2.5, border: 1, fontSize: 14, fontWeight: 700, borderColor: ativo ? 'marca.marrom-950' : 'marca.borda-forte', bgcolor: ativo ? 'marca.marrom-950' : 'background.paper', color: ativo ? 'marca.creme' : 'marca.marrom-950', opacity: t.n ? 1 : 0.5 }}>
              {t.valor}
            </LinkSimples>
          );
        })}
      </Stack>
    </Box>
  );
  return (
    <Box>
      {cabecalho && (
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', mb: 1 }}>
          <Typography sx={{ ...estiloTitulo, fontSize: 22 }}>Filtros</Typography>
          {ativos > 0 && <LinkSimples href={urlCatalogo({ ...FILTROS_VAZIOS, q: f.q, ordem: f.ordem })} sx={{ fontSize: 14, fontWeight: 600, color: 'text.secondary', textDecoration: 'underline' }}>Limpar</LinkSimples>}
        </Stack>
      )}
      {c.generos.length > 0 && (
        <Secao titulo="Gênero" valor={nome(c.generos, f.genero)}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 0.75 }}>
            {c.generos.map(g => {
              const ativo = f.genero === g.valor;
              return (
                <LinkSimples key={g.valor} href={urlCatalogo(f, { genero: ativo ? null : g.valor as Filtros['genero'] })} preserveScroll preserveState aria-current={ativo ? 'true' : undefined}
                  sx={{ textAlign: 'center', py: 1, borderRadius: 3, border: 1, fontSize: 14, fontWeight: 600, borderColor: ativo ? 'marca.marrom-950' : 'marca.borda-forte', bgcolor: ativo ? 'marca.marrom-950' : 'background.paper', color: ativo ? 'marca.creme' : 'marca.marrom-950' }}>
                  {g.rotulo}<Box sx={{ fontSize: '0.68rem', opacity: 0.7 }}>{g.n}</Box>
                </LinkSimples>
              );
            })}
          </Box>
        </Secao>
      )}
      {grupos.length > 0 && (
        <Secao titulo="Categoria" valor={nome(c.categorias, f.categoria)}>
          {grupos.map(g => (
            <Box key={g.rotulo} sx={{ mb: 1 }}>
              {grupos.length > 1 && <Typography sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', px: 1, mt: 1 }}>{g.rotulo}</Typography>}
              {g.itens.map(x => <Opcao key={x.valor} href={urlCatalogo(f, { categoria: f.categoria === x.valor ? null : x.valor })} ativo={f.categoria === x.valor} n={x.n}>{x.rotulo}</Opcao>)}
            </Box>
          ))}
        </Secao>
      )}
      {c.tamanhos.length > 0 && <Secao titulo="Tamanho" valor={f.tamanho}><Stack spacing={1.5}>{tamanhos('Roupas', letras)}{tamanhos('Numeração', numeros)}</Stack></Secao>}
      {c.precos.length > 0 && (
        <Secao titulo="Preço" valor={f.preco ? FAIXAS_PRECO.find(x => x.valor === f.preco)?.rotulo ?? null : null}>
          {c.precos.map(x => <Opcao key={x.valor} href={urlCatalogo(f, { preco: f.preco === x.valor ? null : x.valor as Filtros['preco'] })} ativo={f.preco === x.valor} n={x.n}>{x.rotulo}</Opcao>)}
        </Secao>
      )}
      {(c.ofertas > 0 || f.ofertas || f.promo || f.imperdivel) && (
        <Secao titulo="Ofertas" valor={ofertas}>
          <Opcao href={urlCatalogo(f, { ofertas: !f.ofertas, promo: false, imperdivel: false })} ativo={f.ofertas} n={c.ofertas}>Todas as ofertas</Opcao>
          {(c.promo > 0 || f.promo) && <Opcao href={urlCatalogo(f, { promo: !f.promo, imperdivel: false, ofertas: false })} ativo={f.promo} n={c.promo}>Em promoção</Opcao>}
          {(c.imperdivel > 0 || f.imperdivel) && <Opcao href={urlCatalogo(f, { imperdivel: !f.imperdivel, promo: false, ofertas: false })} ativo={f.imperdivel} n={c.imperdivel}>Imperdível</Opcao>}
        </Secao>
      )}
      {c.marcas.length > 1 && <Secao titulo="Marca" valor={nome(c.marcas, f.marca)} aberta={!!f.marca}>{c.marcas.map(m => <Opcao key={m.valor} href={urlCatalogo(f, { marca: f.marca === m.valor ? null : m.valor })} ativo={f.marca === m.valor} n={m.n}>{m.rotulo}</Opcao>)}</Secao>}
      {c.estacoes.length > 0 && <Secao titulo="Estação" valor={nome(c.estacoes, f.estacao)} aberta={!!f.estacao}>{c.estacoes.map(e => <Opcao key={e.valor} href={urlCatalogo(f, { estacao: f.estacao === e.valor ? null : e.valor as Filtros['estacao'] })} ativo={f.estacao === e.valor} n={e.n}>{e.rotulo}</Opcao>)}</Secao>}
      <Secao titulo="Estoque" valor={f.estoque === 'disponiveis' ? 'Só disponíveis' : f.estoque === 'esgotados' ? 'Esgotados' : null} aberta={f.estoque !== 'todos'}>
        <Opcao href={urlCatalogo(f, { estoque: f.estoque === 'disponiveis' ? 'todos' : 'disponiveis' })} ativo={f.estoque === 'disponiveis'} n={c.disponiveis}>Só disponíveis</Opcao>
        {c.esgotados > 0 && <Opcao href={urlCatalogo(f, { estoque: f.estoque === 'esgotados' ? 'todos' : 'esgotados' })} ativo={f.estoque === 'esgotados'} n={c.esgotados}>Esgotados</Opcao>}
      </Secao>
    </Box>
  );
}

/** Filtros escolhidos, cada um com o "×" para tirar, e "Limpar tudo". */
function FiltrosAtivos({ f, c }: { f: Filtros; c: Contagens }) {
  const nome = (l: Contagem[], v: string | null) => l.find(x => x.valor === v)?.rotulo ?? v ?? '';
  const ativos = [
    f.q && { rotulo: `“${f.q}”`, href: urlCatalogo(f, { q: '' }) },
    f.genero && { rotulo: nome(c.generos, f.genero), href: urlCatalogo(f, { genero: null }) },
    f.categoria && { rotulo: nome(c.categorias, f.categoria), href: urlCatalogo(f, { categoria: null }) },
    f.tamanho && { rotulo: `Tam. ${f.tamanho}`, href: urlCatalogo(f, { tamanho: null }) },
    f.preco && { rotulo: FAIXAS_PRECO.find(x => x.valor === f.preco)?.rotulo ?? f.preco, href: urlCatalogo(f, { preco: null }) },
    f.ofertas && { rotulo: 'Ofertas', href: urlCatalogo(f, { ofertas: false }) },
    f.promo && { rotulo: 'Em promoção', href: urlCatalogo(f, { promo: false }) },
    f.imperdivel && { rotulo: 'Imperdível', href: urlCatalogo(f, { imperdivel: false }) },
    f.marca && { rotulo: nome(c.marcas, f.marca), href: urlCatalogo(f, { marca: null }) },
    f.estacao && { rotulo: nome(c.estacoes, f.estacao), href: urlCatalogo(f, { estacao: null }) },
    f.estoque !== 'todos' && { rotulo: f.estoque === 'disponiveis' ? 'Só disponíveis' : 'Esgotados', href: urlCatalogo(f, { estoque: 'todos' }) },
  ].filter((x): x is { rotulo: string; href: string } => !!x);
  if (!ativos.length) return null;
  return (
    <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, mb: 3, alignItems: 'center' }}>
      {ativos.map(a => <Chip key={a.href} onClick={() => router.visit(a.href, { preserveScroll: true })} clickable label={a.rotulo} onDelete={() => router.visit(a.href)} aria-label={`Tirar o filtro ${a.rotulo}`} sx={{ bgcolor: 'marca.marrom-950', color: 'marca.creme', '& .MuiChip-deleteIcon': { color: 'marca.areia' } }} />)}
      {ativos.length > 1 && <LinkSimples href={urlCatalogo({ ...FILTROS_VAZIOS, ordem: f.ordem })} sx={{ fontSize: 14, fontWeight: 600, color: 'text.secondary', textDecoration: 'underline', px: 1 }}>Limpar tudo</LinkSimples>}
    </Stack>
  );
}

/** Nenhuma peça: sugere afrouxar os filtros, mostra categorias e oferece ajuda da loja pelo WhatsApp. */
function SemResultado({ f, sugestoes, whatsapp }: { f: Filtros; sugestoes: Contagem[]; whatsapp: string }) {
  const pedido = f.q ? `Olá! Procurei “${f.q}” no catálogo e não encontrei. Vocês têm?` : 'Olá! Não encontrei no catálogo o que procuro. Pode me ajudar?';
  return (
    <Stack spacing={3} sx={{ borderRadius: 5, bgcolor: 'marca.creme', p: { xs: 4, sm: 7 }, alignItems: 'center', textAlign: 'center' }}>
      <Box>
        <Typography component="h2" sx={{ ...estiloTitulo, fontSize: 30 }}>Nenhuma peça encontrada</Typography>
        <Typography color="text.secondary" sx={{ maxWidth: 440, mt: 1 }}>{f.q ? 'Confira a grafia ou use uma palavra mais simples (ex.: “camiseta”, “bermuda”, a cor ou a referência).' : 'Tire algum filtro para ver mais peças.'}</Typography>
      </Box>
      {sugestoes.length > 0 && (
        <Stack spacing={1.5} sx={{ alignItems: 'center' }}>
          <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.secondary' }}>Veja também</Typography>
          <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'center', gap: 1 }}>
            {sugestoes.map(x => <Chip key={x.valor} clickable onClick={() => router.visit(urlCatalogo({ ...FILTROS_VAZIOS, genero: f.genero }, { categoria: x.valor }))} label={x.rotulo} variant="outlined" sx={{ height: 40, borderRadius: 2.5, bgcolor: 'background.paper' }} />)}
          </Stack>
        </Stack>
      )}
      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'center', gap: 1.5 }}>
        <Button href={urlCatalogo(FILTROS_VAZIOS)} variant="outlined" sx={{ borderRadius: 2.5 }}>Ver todas as peças</Button>
        <Button component="a" href={linkWhatsApp(whatsapp, pedido)} target="_blank" rel="noopener" variant="contained" color="whatsapp" startIcon={<WhatsApp />} sx={{ borderRadius: 2.5 }}>Pedir para a loja procurar</Button>
      </Stack>
    </Stack>
  );
}
