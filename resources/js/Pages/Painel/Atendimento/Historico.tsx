import { useState, type ReactNode } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { Avatar, Box, Button, ButtonBase, Chip, IconButton, InputAdornment, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { Close, ForumOutlined, Instagram, PercentOutlined, ReceiptLongOutlined, Search, ThumbDownOutlined, ThumbUpOutlined, TimerOutlined, ViewKanban, WhatsApp } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { BotaoNovo, CabecalhoPagina, Pessoa } from '@/Components/ui/Basicos';
import { SeletorFiltro } from '@/Components/ui/Filtros';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { CANAIS, MOTIVOS_PERDA, linkDirect, type Canal, type LinhaAtendimento } from '@/lib/atendimento';
import { formatarData } from '@/lib/datas';
import { brl } from '@/lib/dinheiro';
import { linkWhatsApp } from '@/lib/whatsapp';

type F = { q: string; situacao: string | null; canal: string | null; vitrine: string | null; vendedor: string | null; periodo: string | null; motivo: string | null; ordem: string | null; pagina: number };
type Linha = LinhaAtendimento & { pedido: { codigo: string; total: number } | null };
type Numeros = {
  total: number; abertos: number; novos: number; retorno: number; pedido: number; vendidos: number; perdidos: number; conversao: number | null; valorVendido: number;
  primeiroContatoMin: number | null; motivos: { motivo: string; n: number }[];
};
type Props = { filtros: F; total: number; lista: Linha[]; numeros: Numeros; vendedores: { id: string; name: string }[]; vitrines: { id: string; titulo: string }[] };

/** Situação de cada atendimento com as cores do quadro (docs/31). */
const SITUACAO: Record<string, { rotulo: string; cor: string }> = {
  novo: { rotulo: 'Novo', cor: '#2f6fc4' }, em_conversa: { rotulo: 'Retorno', cor: '#8250c4' }, proposta: { rotulo: 'Retorno', cor: '#8250c4' },
  aguardando_pagamento: { rotulo: 'Pedido feito', cor: '#1f86a8' }, ganho: { rotulo: 'Vendido', cor: '#5e8a35' }, perdido: { rotulo: 'Perdido', cor: '#c4432c' },
};
const tempo = (min: number) => (min < 60 ? `${min} min` : min < 1440 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} d`);
const iniciais = (n: string) => n.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase()).join('') || '?';
const COLUNAS = 'minmax(0,2.4fr) 8rem 7rem 6.5rem 6.5rem minmax(0,1.4fr) 3.5rem';
const rotulo = { fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'text.secondary' } as const;

/**
 * Histórico de atendimento (docs/31): todos os atendimentos, de qualquer data. O quadro mostra o dia a dia (encerrados só
 * de 7 dias); aqui ficam a busca no banco inteiro, os filtros, a ordenação e os números do recorte.
 */
export default function Historico({ filtros: f, total, lista, numeros: n, vendedores, vitrines }: Props) {
  const gestor = !!usePage().props.usuario?.permissoes.verTudo;
  const [busca, setBusca] = useState(f.q);
  const url = (m: Partial<Record<keyof F, string | null>>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: f.q, situacao: f.situacao, canal: f.canal, vitrine: f.vitrine, vendedor: f.vendedor, periodo: f.periodo, motivo: f.motivo, ordem: f.ordem, ...m })) if (v) p.set(k, String(v));
    const t = p.toString();
    return `/painel/atendimento/historico${t ? `?${t}` : ''}`;
  };
  const ir = (m: Partial<Record<keyof F, string | null>>) => router.get(url({ ...m, pagina: null }), {}, { preserveScroll: true });
  const algum = !!(f.q || f.situacao || f.canal || f.vitrine || f.vendedor || f.periodo || f.motivo);
  const opcoes = (campo: keyof F, todos: string, itens: [string, string][]) => [
    { rotulo: todos, href: url({ [campo]: null, pagina: null }), ativo: !f[campo] },
    ...itens.map(([v, r]) => ({ rotulo: r, href: url({ [campo]: v, pagina: null }), ativo: f[campo] === v })),
  ];
  const abas: [string | null, string, number | null, string][] = [
    [null, 'Todos', n.total, '#2e2520'], ['aberto', 'Em aberto', n.abertos, '#6d402a'], ['novo', 'Novos', n.novos, SITUACAO.novo.cor], ['retorno', 'Retorno', n.retorno, SITUACAO.em_conversa.cor],
    ['pedido', 'Pedido feito', n.pedido, SITUACAO.aguardando_pagamento.cor], ['ganho', 'Vendidos', n.vendidos, SITUACAO.ganho.cor], ['perdido', 'Perdidos', n.perdidos, SITUACAO.perdido.cor],
  ];

  return (
    <PainelLayout>
      <Head title="Histórico de atendimento" />
      <CabecalhoPagina sobre="Atendimento" titulo="Histórico de atendimento" acoes={<>
        <Button variant="outlined" href="/painel/atendimento" startIcon={<ViewKanban />} sx={{ height: 44, borderRadius: 99, px: 2.25, bgcolor: 'background.paper' }}>Quadro</Button>
        <BotaoNovo href="/painel/atendimento/novo">Novo atendimento</BotaoNovo>
      </>} />

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(5, 1fr)' }, gap: 1.5, mb: 2.5 }}>
        <Indicador icone={<ForumOutlined />} cor="#6d402a" rotulo="Atendimentos" valor={String(n.total)} extra={`${n.abertos} em aberto`} />
        <Indicador icone={<ThumbUpOutlined />} cor="#5e8a35" rotulo="Vendidos" valor={String(n.vendidos)} extra={n.valorVendido ? brl(n.valorVendido) : 'nenhum valor ainda'} />
        <Indicador icone={<ThumbDownOutlined />} cor="#c4432c" rotulo="Perdidos" valor={String(n.perdidos)} extra={n.motivos[0] ? `mais por ${(MOTIVOS_PERDA[n.motivos[0].motivo] ?? n.motivos[0].motivo).toLowerCase()}` : undefined} />
        <Indicador icone={<PercentOutlined />} cor="#1f86a8" rotulo="Conversão" valor={n.conversao == null ? '—' : `${Math.round(n.conversao * 100)}%`} extra="vendidos ÷ encerrados" barra={n.conversao} />
        <Indicador icone={<TimerOutlined />} cor="#d98a0b" rotulo="1º contato" valor={n.primeiroContatoMin == null ? '—' : tempo(n.primeiroContatoMin)} extra="tempo típico de resposta" />
      </Box>

      <Paper variant="outlined" sx={{ borderRadius: 3, mb: 2, overflow: 'hidden' }}>
        <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1.25, alignItems: 'center', px: 2, pt: 1.75, pb: 1.25 }}>
          <Box component="form" onSubmit={e => { e.preventDefault(); ir({ q: busca.trim() || null }); }} sx={{ flex: '1 1 280px', maxWidth: 420 }}>
            <TextField size="small" fullWidth value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por nome, WhatsApp, @ ou código"
              slotProps={{
                htmlInput: { 'aria-label': 'Buscar no histórico' },
                input: {
                  startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment>,
                  endAdornment: f.q ? <InputAdornment position="end"><IconButton size="small" onClick={() => { setBusca(''); ir({ q: null }); }} aria-label="Limpar a busca"><Close fontSize="small" /></IconButton></InputAdornment> : undefined,
                  sx: { height: 38, fontSize: 14, borderRadius: 2, bgcolor: 'background.paper' },
                },
              }} />
          </Box>
          <SeletorFiltro compacto rotulo="Canal" largura={150} opcoes={opcoes('canal', 'Todos', (Object.keys(CANAIS) as Canal[]).map(c => [c, CANAIS[c]]))} />
          {vitrines.length > 0 && <SeletorFiltro compacto rotulo="Vitrine" largura={170} opcoes={opcoes('vitrine', 'Todas', vitrines.map(v => [v.id, v.titulo]))} />}
          {gestor && <SeletorFiltro compacto rotulo="Responsável" largura={160} opcoes={opcoes('vendedor', 'Toda a equipe', [['nenhum', 'Sem responsável'], ...vendedores.map(v => [v.id, v.name.split(' ')[0]] as [string, string])])} />}
          <SeletorFiltro compacto rotulo="Período" largura={150} opcoes={opcoes('periodo', 'Desde o início', [['7', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'], ['90', 'Últimos 90 dias'], ['365', 'Último ano']])} />
          <SeletorFiltro compacto rotulo="Ordenar" largura={170} opcoes={opcoes('ordem', 'Mais recentes', [['retorno', 'Próximo retorno'], ['fechados', 'Encerrados recentes'], ['nome', 'Nome']])} />
          {algum && <Button href="/painel/atendimento/historico" size="small" startIcon={<Close fontSize="small" />} sx={{ ml: 'auto', color: 'text.secondary' }}>Limpar</Button>}
        </Stack>
        <Stack direction="row" role="tablist" aria-label="Situação" sx={{ gap: 0.5, px: 1.5, overflowX: 'auto', borderTop: 1, borderColor: 'divider', bgcolor: 'rgba(46,37,32,.02)', scrollbarWidth: 'thin' }}>
          {abas.map(([v, r, q, cor]) => {
            const ativa = (f.situacao ?? null) === v;
            return (
              <ButtonBase key={r} role="tab" aria-selected={ativa} onClick={() => ir({ situacao: v, motivo: null })}
                sx={{ flexShrink: 0, gap: 0.75, px: 1.25, height: 42, fontSize: 13.5, fontWeight: ativa ? 700 : 500, color: ativa ? cor : 'text.secondary', borderBottom: 3, borderColor: ativa ? cor : 'transparent', transition: 'color .15s, border-color .15s', '&:hover': { color: cor } }}>
                {r}
                {q != null && <Box component="span" sx={{ minWidth: 22, height: 20, px: 0.6, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 700, bgcolor: ativa ? `${cor}1f` : 'rgba(46,37,32,.06)', color: ativa ? cor : 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>{q}</Box>}
              </ButtonBase>
            );
          })}
        </Stack>
        {n.motivos.length > 0 && (f.situacao === 'perdido' || !f.situacao) && (
          <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.75, alignItems: 'center', px: 2, py: 1.25, borderTop: 1, borderColor: 'divider' }}>
            <Typography sx={{ ...rotulo, mr: 0.5 }}>Por que não fechou</Typography>
            {n.motivos.slice(0, 7).map(m => {
              const ativo = f.motivo === m.motivo;
              return <Chip key={m.motivo} size="small" clickable onClick={() => ir({ situacao: 'perdido', motivo: ativo ? null : m.motivo })} label={`${MOTIVOS_PERDA[m.motivo] ?? m.motivo} · ${m.n}`}
                sx={{ fontWeight: 600, ...(ativo ? { bgcolor: SITUACAO.perdido.cor, color: '#fff', '&:hover': { bgcolor: '#a83824' } } : { bgcolor: `${SITUACAO.perdido.cor}12`, color: SITUACAO.perdido.cor }) }} />;
            })}
          </Stack>
        )}
      </Paper>

      {!lista.length ? (
        <Paper variant="outlined" sx={{ borderRadius: 3, py: 7, px: 3, textAlign: 'center' }}>
          <ForumOutlined sx={{ fontSize: 40, color: 'marca.borda-forte' }} />
          <Typography sx={{ mt: 1, fontWeight: 700 }}>{algum ? 'Nenhum atendimento com esses filtros' : 'Nenhum atendimento ainda'}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{algum ? 'Tire algum filtro ou busque por outro nome.' : 'Os atendimentos aparecem aqui assim que chegam pelo WhatsApp, Instagram, links ou loja.'}</Typography>
          {algum && <Button href="/painel/atendimento/historico" sx={{ mt: 2 }} variant="outlined">Limpar os filtros</Button>}
        </Paper>
      ) : (
        <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
          <Box sx={{ display: { xs: 'none', md: 'grid' }, gridTemplateColumns: COLUNAS, gap: 2, px: 2, py: 1.1, bgcolor: 'marca.creme', borderBottom: 1, borderColor: 'divider' }}>
            {['Contato', 'Situação', 'Canal', 'Chegou', 'Últ. contato', 'Retorno ou fim', ''].map(t => <Typography key={t} sx={rotulo}>{t}</Typography>)}
          </Box>
          {lista.map(a => <LinhaHistorico key={a.id} a={a} gestor={gestor} />)}
        </Paper>
      )}
      {lista.length > 0 && (
        <Stack sx={{ mt: 2, alignItems: 'center', gap: 1 }}>
          <Typography variant="body2" color="text.secondary">Mostrando {lista.length} de {total}</Typography>
          {lista.length < total && <Button variant="outlined" onClick={() => router.get(url({ pagina: String(f.pagina + 1) }), {}, { preserveScroll: true, preserveState: true })} sx={{ borderRadius: 99, px: 3, bgcolor: 'background.paper' }}>Carregar mais</Button>}
        </Stack>
      )}
    </PainelLayout>
  );
}

function LinhaHistorico({ a, gestor }: { a: Linha; gestor: boolean }) {
  const s = SITUACAO[a.etapa] ?? { rotulo: a.etapa, cor: '#76685d' };
  const fim = a.fechadoEm
    ? <>{a.etapa === 'perdido' ? (a.motivoPerda ? MOTIVOS_PERDA[a.motivoPerda] ?? a.motivoPerda : 'Perdido') : 'Vendido'} · {formatarData(a.fechadoEm)}</>
    : a.proximoContatoEm ? <>Retorno {formatarData(a.proximoContatoEm)}</> : <Box component="span" sx={{ color: 'text.disabled' }}>Sem data</Box>;
  const selo = <Chip size="small" label={s.rotulo} sx={{ height: 22, fontSize: 11, fontWeight: 700, color: s.cor, bgcolor: `${s.cor}17`, border: `1px solid ${s.cor}33` }} />;
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr) auto', md: COLUNAS }, gap: { xs: 1, md: 2 }, alignItems: 'center', px: 2, py: 1.25, borderBottom: 1, borderColor: 'divider', transition: 'background-color .15s', '&:last-of-type': { borderBottom: 0 }, '&:hover': { bgcolor: 'rgba(46,37,32,.025)' }, opacity: a.fechadoEm ? 0.88 : 1 }}>
      <Stack direction="row" sx={{ gap: 1.25, alignItems: 'center', minWidth: 0 }}>
        <Avatar sx={{ width: 36, height: 36, fontSize: 13, fontWeight: 700, bgcolor: `${s.cor}1f`, color: s.cor }}>{iniciais(a.nome)}</Avatar>
        <Box sx={{ minWidth: 0 }}>
          <LinkSimples href={`/painel/atendimento/${a.id}`} sx={{ fontWeight: 700, fontSize: 14.5, color: 'text.primary', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.nome}</LinkSimples>
          <Typography variant="caption" color="text.secondary" noWrap component="div">
            {a.codigo}{a.instagram ? ` · @${a.instagram}` : ''}{a.vitrine ? ` · ${a.vitrine.titulo}` : ''}
            {gestor && <> · {a.responsavel ? <Pessoa nome={a.responsavel} curto tamanho={16} /> : <Box component="span" sx={{ color: 'warning.dark' }}>Sem responsável</Box>}</>}
          </Typography>
          <Typography variant="caption" color="text.secondary" component="div" sx={{ display: { md: 'none' } }}>{CANAIS[a.canal]} · {formatarData(a.criadoEm)} · {fim}</Typography>
        </Box>
      </Stack>
      <Box sx={{ display: { xs: 'none', md: 'block' } }}>
        {selo}
        {a.pedido && <Tooltip title={`Pedido ${a.pedido.codigo}`}><Box component="a" href={`/painel/pedidos/${a.pedidoId}`} sx={{ display: 'flex', alignItems: 'center', gap: 0.25, mt: 0.4, fontSize: 11.5, color: 'text.secondary', textDecoration: 'none', '&:hover': { color: 'text.primary' } }}><ReceiptLongOutlined sx={{ fontSize: 13 }} />{brl(a.pedido.total)}</Box></Tooltip>}
      </Box>
      <Typography variant="body2" sx={{ display: { xs: 'none', md: 'block' } }}>{CANAIS[a.canal]}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ display: { xs: 'none', md: 'block' }, fontVariantNumeric: 'tabular-nums' }}>{formatarData(a.criadoEm)}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ display: { xs: 'none', md: 'block' }, fontVariantNumeric: 'tabular-nums' }}>{a.ultimoContatoEm ? formatarData(a.ultimoContatoEm) : '—'}</Typography>
      <Typography variant="body2" noWrap sx={{ display: { xs: 'none', md: 'block' } }}>{fim}</Typography>
      <Stack direction="row" sx={{ gap: 0.5, justifyContent: 'flex-end', alignItems: 'center' }}>
        <Box sx={{ display: { md: 'none' } }}>{selo}</Box>
        {a.telefone && <Tooltip title="WhatsApp"><IconButton size="small" href={linkWhatsApp(a.telefone, '')} target="_blank" rel="noopener" aria-label={`WhatsApp de ${a.nome}`} sx={{ width: 30, height: 30, color: 'whatsapp.main', border: 1, borderColor: 'divider', '& svg': { fontSize: 16 } }}><WhatsApp /></IconButton></Tooltip>}
        {!a.telefone && a.instagram && <Tooltip title="Direct"><IconButton size="small" href={linkDirect(a.instagram)} target="_blank" rel="noopener" aria-label={`Direct de ${a.nome}`} sx={{ width: 30, height: 30, border: 1, borderColor: 'divider', '& svg': { fontSize: 16 } }}><Instagram /></IconButton></Tooltip>}
      </Stack>
    </Box>
  );
}

function Indicador({ icone, cor, rotulo: r, valor, extra, barra }: { icone: ReactNode; cor: string; rotulo: string; valor: string; extra?: ReactNode; barra?: number | null }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 3, position: 'relative', overflow: 'hidden' }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
        <Box sx={{ width: 30, height: 30, borderRadius: 2, display: 'grid', placeItems: 'center', bgcolor: `${cor}17`, color: cor, '& svg': { fontSize: 17 } }}>{icone}</Box>
        <Typography sx={rotulo}>{r}</Typography>
      </Stack>
      <Typography sx={{ fontWeight: 800, fontSize: 26, lineHeight: 1.15, mt: 1, color: 'marca.marrom-950', fontVariantNumeric: 'tabular-nums' }}>{valor}</Typography>
      {extra && <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>{extra}</Typography>}
      {barra != null && <Box sx={{ mt: 1, height: 5, borderRadius: 99, bgcolor: `${cor}1a`, overflow: 'hidden' }}><Box sx={{ width: `${Math.round(barra * 100)}%`, height: '100%', bgcolor: cor, borderRadius: 99 }} /></Box>}
    </Paper>
  );
}
