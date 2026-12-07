import { Head, router, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { Avatar, Box, Button, Card, InputAdornment, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography, MenuItem } from '@mui/material';
import { CheckCircle, ChatBubbleOutlined, Inventory2Outlined, NotificationsActiveOutlined, Search, SendOutlined, ViewKanban, ViewList, VisibilityOutlined, WarningAmberRounded } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina, Vazio, BotaoNovo, Pessoa } from '@/Components/ui/Basicos';
import { brl } from '@/lib/dinheiro';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { BotaoEnviarSugestao, BotaoLembrar, FunilSugestoes, type Conversao } from '@/Components/painel/sugestao/Botoes';
import { tempoDesde } from '@/lib/atividade';
import { formatarData } from '@/lib/datas';
import { ATENCAO, mensagemDaSugestao, mensagemLembrete, SITUACOES, type Atencao, type Situacao } from '@/lib/sugestoes';
import { comFiltros } from '@/lib/url';
import { linkWhatsApp } from '@/lib/whatsapp';

export type ResumoSugestao = {
  id: string; codigo: string; titulo: string; situacao: Situacao; atencao: Atencao | null; criadaEm: string; validaAte: string; enviadaEm: string | null; vistaEm: string | null;
  respondidaEm: string | null; lembradoEm: string | null; vezesVista: number; pedidoId: string | null; mensagem: string | null; cupomCodigo: string | null; lembretes: number; link: string;
  cliente: { id: string; nome: string; telefone: string } | null; vendedor: string | null; pecas: number | null; quero: number | null; talvez: number | null;
};
type Props = {
  lista: ResumoSugestao[]; total: number; contagem: Record<string, number>; atencao: ResumoSugestao[]; totalAtencao: number; conversao: Conversao;
  filtros: { vendedor: string | null; cliente: string | null; situacao: string | null; q: string; pagina: number }; vendedores: { id: string; name: string }[]; cliente: { id: string; nome: string } | null;
};

const ORDEM: Situacao[] = ['aEnviar', 'enviada', 'vista', 'respondida', 'convertida', 'vencida', 'cancelada'];
/** Cor de cada situação (pílulas, faixa do cartão e etiqueta). */
const CORES: Record<Situacao, { fundo: string; texto: string; forte: string }> = {
  aEnviar: { fundo: '#fdf1dc', texto: '#8a5300', forte: '#d98a0b' },
  enviada: { fundo: '#e7effb', texto: '#1f4f8f', forte: '#2f6fc4' },
  vista: { fundo: '#e3f1f6', texto: '#145a72', forte: '#1f86a8' },
  respondida: { fundo: '#efe7f8', texto: '#5a2f8a', forte: '#8250c4' },
  convertida: { fundo: '#e6f0dd', texto: '#3e5a22', forte: '#5e8a35' },
  vencida: { fundo: '#f1ece6', texto: '#6b6058', forte: '#9a8f86' },
  cancelada: { fundo: '#f1ece6', texto: '#6b6058', forte: '#9a8f86' },
};
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/** Passos do condicional no cartão: enviado → visto → respondeu → pedido. */
function Passos({ s }: { s: ResumoSugestao }) {
  const passos: [string, boolean, ReactNode][] = [
    ['Enviado', !!s.enviadaEm, <SendOutlined key="e" sx={{ fontSize: 14 }} />],
    [s.vistaEm ? `Visto ${s.vezesVista}×` : 'Visto', !!s.vistaEm, <VisibilityOutlined key="v" sx={{ fontSize: 14 }} />],
    ['Respondeu', !!s.respondidaEm, <ChatBubbleOutlined key="r" sx={{ fontSize: 14 }} />],
    ['Pedido', !!s.pedidoId, <CheckCircle key="p" sx={{ fontSize: 14 }} />],
  ];
  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5, flexWrap: 'wrap' }} aria-label="Andamento">
      {passos.map(([t, feito, icone], k) => (
        <Box key={t} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
          {k > 0 && <Box sx={{ width: 14, height: 2, borderRadius: 1, bgcolor: feito ? 'success.main' : 'divider' }} />}
          <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.4, px: 0.75, py: 0.25, borderRadius: 99, fontSize: 11, fontWeight: 700, color: feito ? 'success.dark' : 'text.disabled', bgcolor: feito ? 'rgba(94,138,53,.12)' : 'transparent', border: 1, borderColor: feito ? 'transparent' : 'divider' }}>{icone}{t}</Box>
        </Box>
      ))}
    </Stack>
  );
}

function Indicador({ rotulo, valor, detalhe, icone, escuro = false, barra }: { rotulo: string; valor: string; detalhe: string; icone: ReactNode; escuro?: boolean; barra?: number }) {
  return (
    <Card sx={{ p: 2, bgcolor: escuro ? 'marca.marrom-950' : undefined, color: escuro ? 'marca.creme' : undefined, display: 'grid', gap: 0.5 }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, opacity: escuro ? 0.85 : 1, color: escuro ? 'inherit' : 'text.secondary' }}>
        <Box sx={{ width: 30, height: 30, borderRadius: 2, display: 'grid', placeItems: 'center', bgcolor: escuro ? 'rgba(255,255,255,.12)' : 'marca.bege', color: escuro ? 'inherit' : 'secondary.main' }}>{icone}</Box>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{rotulo}</Typography>
      </Stack>
      <Typography sx={{ fontSize: 26, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{valor}</Typography>
      <Typography variant="caption" sx={{ opacity: 0.75 }}>{detalhe}</Typography>
      {barra !== undefined && <Box sx={{ height: 6, borderRadius: 3, bgcolor: escuro ? 'rgba(255,255,255,.15)' : 'marca.bege', overflow: 'hidden' }}><Box sx={{ width: `${barra}%`, height: '100%', bgcolor: escuro ? 'marca.creme' : 'secondary.main', borderRadius: 3 }} /></Box>}
    </Card>
  );
}

/**
 * Condicional (antes "Sugestões"; docs/31): números dos últimos 30 dias, o que precisa de atenção em cartões com a
 * ação, situações em pílulas, busca e a lista com o andamento de cada um (enviado, visto, respondeu, pedido).
 */
export default function Condicionais({ lista, total, contagem, atencao, totalAtencao, conversao, filtros, vendedores, cliente }: Props) {
  const { usuario, identidade } = usePage().props;
  const gestor = !!usuario?.permissoes.verTudo;
  const atual = { vendedor: filtros.vendedor, situacao: filtros.situacao, q: filtros.q || null, cliente: filtros.cliente };
  const url = (m: Record<string, string | null>) => comFiltros('/painel/condicional', atual, m);
  const algum = !!(filtros.vendedor || filtros.situacao || filtros.q || filtros.cliente);
  const t = conversao.total;
  // Ação de cada cartão: enviar (Para enviar) ou lembrar (enviado e parado).
  const acao = (s: ResumoSugestao) => {
    if (!s.cliente || ['convertida', 'vencida', 'cancelada'].includes(s.situacao)) return null;
    if (s.situacao === 'aEnviar')
      return <BotaoEnviarSugestao pequeno id={s.id} enviada={false} url={linkWhatsApp(s.cliente.telefone, mensagemDaSugestao({ nomeCliente: s.cliente.nome, nomeVendedor: s.vendedor ?? '', loja: identidade.nome, titulo: s.titulo, mensagem: s.mensagem, link: s.link, pecas: s.pecas ?? 0, validaAte: new Date(s.validaAte), temOferta: false, cupom: s.cupomCodigo }))} />;
    return <BotaoLembrar pequeno id={s.id} lembretes={s.lembretes} url={linkWhatsApp(s.cliente.telefone, mensagemLembrete({ nomeCliente: s.cliente.nome, nomeVendedor: s.vendedor ?? '', situacao: s.situacao, link: s.link, validaAte: new Date(s.validaAte), temOferta: false }))} />;
  };
  const somaContagem = ORDEM.reduce((a, k) => a + (contagem[k] ?? 0), 0);
  return (
    <PainelLayout>
      <Head title="Condicional" />
      <CabecalhoPagina sobre="Vendas" titulo="Condicional" acoes={<>
        <ToggleButtonGroup exclusive size="small" value="lista" aria-label="Modo de ver os condicionais">
          <ToggleButton value="lista" aria-label="Lista"><ViewList fontSize="small" sx={{ mr: 0.5 }} />Lista</ToggleButton>
          <ToggleButton value="quadro" onClick={() => router.visit('/painel/condicional/quadro')} aria-label="Quadro"><ViewKanban fontSize="small" sx={{ mr: 0.5 }} />Quadro</ToggleButton>
        </ToggleButtonGroup>
        <BotaoNovo href="/painel/condicional/nova">Novo condicional</BotaoNovo>
      </>}>
        Separe peças para a cliente e mande o link pelo WhatsApp: ela marca o que quer, escolhe cor e tamanho e devolve como pedido.
      </CabecalhoPagina>

      {t.enviados > 0 && !algum && (
        <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(5, 1fr)' }, mb: 3 }}>
          <Indicador icone={<SendOutlined fontSize="small" />} rotulo="Enviados" valor={String(t.enviados)} detalhe="Últimos 30 dias" />
          <Indicador icone={<VisibilityOutlined fontSize="small" />} rotulo="Abertos" valor={`${pct(t.vistos, t.enviados)}%`} detalhe={`${t.vistos} de ${t.enviados} enviados`} barra={pct(t.vistos, t.enviados)} />
          <Indicador icone={<ChatBubbleOutlined fontSize="small" />} rotulo="Responderam" valor={`${pct(t.respondidos, t.enviados)}%`} detalhe={`${t.respondidos} clientes`} barra={pct(t.respondidos, t.enviados)} />
          <Indicador icone={<CheckCircle fontSize="small" />} rotulo="Viraram pedido" valor={`${pct(t.pedidos, t.enviados)}%`} detalhe={`${t.pedidos} pedidos`} barra={pct(t.pedidos, t.enviados)} />
          <Indicador icone={<Inventory2Outlined fontSize="small" />} rotulo="Vendido" valor={brl(t.vendido)} detalhe="Pedidos confirmados" escuro />
        </Box>
      )}

      {!algum && atencao.length > 0 && (
        <Box sx={{ mb: 3 }}>
          <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1.5, gap: 1 }}>
            <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><WarningAmberRounded color="warning" />Precisa de atenção <Box component="span" sx={{ px: 1, borderRadius: 99, bgcolor: 'warning.main', color: '#fff', fontSize: 14 }}>{totalAtencao}</Box></Typography>
            {totalAtencao > atencao.length && <Button size="small" href={url({ situacao: 'atencao' })}>Ver todos</Button>}
          </Stack>
          <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', md: 'repeat(2, 1fr)', xl: 'repeat(3, 1fr)' } }}>
            {atencao.map(s => (
              <Card key={s.id} sx={{ p: 2, display: 'grid', gap: 1, borderLeft: '4px solid', borderLeftColor: 'warning.main' }}>
                <Stack direction="row" sx={{ gap: 1.25, alignItems: 'center' }}>
                  <Avatar sx={{ width: 38, height: 38, bgcolor: 'marca.bege', color: 'secondary.main', fontWeight: 700 }}>{s.cliente?.nome.trim()[0]?.toUpperCase()}</Avatar>
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <LinkSimples href={`/painel/condicional/${s.id}`} sx={{ fontWeight: 700, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.cliente?.nome}</LinkSimples>
                    <Typography variant="caption" color="text.secondary" noWrap component="div">{s.codigo} · {s.titulo}</Typography>
                  </Box>
                </Stack>
                <Typography variant="body2" sx={{ color: 'warning.dark', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 0.75 }}><NotificationsActiveOutlined sx={{ fontSize: 16 }} />{s.atencao && ATENCAO[s.atencao]}{s.lembretes ? ` · já lembrada ${s.lembretes}×` : ''}</Typography>
                <Box>{acao(s)}</Box>
              </Card>
            ))}
          </Box>
        </Box>
      )}

      <Stack direction={{ xs: 'column', md: 'row' }} sx={{ gap: 1.5, mb: 1.5, alignItems: { md: 'center' }, justifyContent: 'space-between' }}>
        <Box component="form" onSubmit={(e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); router.visit(url({ q: String(new FormData(e.currentTarget).get('q') || '') || null })); }} sx={{ display: 'flex', gap: 1, width: { xs: '100%', md: 420 } }}>
          <TextField name="q" size="small" fullWidth defaultValue={filtros.q} placeholder="Cliente, título ou código (SUG-…)"
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> }, htmlInput: { 'aria-label': 'Buscar condicional' } }} />
          <Button type="submit" variant="contained">Buscar</Button>
        </Box>
        {gestor && vendedores.length > 0 && (
          <TextField select size="small" label="Vendedor" value={filtros.vendedor ?? ''} onChange={e => router.visit(url({ vendedor: e.target.value || null }))} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }} sx={{ width: { xs: '100%', md: 220 } }}>
            <MenuItem value="">Toda a equipe</MenuItem>
            {vendedores.map(v => <MenuItem key={v.id} value={v.id}><Pessoa nome={v.name} id={v.id} /></MenuItem>)}
          </TextField>
        )}
      </Stack>
      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, mb: 2, alignItems: 'center' }}>
        <Button size="small" href={url({ situacao: null })} variant={!filtros.situacao ? 'contained' : 'outlined'} sx={{ borderRadius: 99 }}>Todos · {somaContagem}</Button>
        {totalAtencao > 0 && <Button size="small" href={url({ situacao: 'atencao' })} variant={filtros.situacao === 'atencao' ? 'contained' : 'outlined'} color="warning" sx={{ borderRadius: 99 }}>Precisa de atenção · {totalAtencao}</Button>}
        {ORDEM.filter(k => (contagem[k] ?? 0) > 0).map(k => {
          const c = CORES[k]; const ativo = filtros.situacao === k;
          return (
            <Box key={k} component="a" href={url({ situacao: k })} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, height: 32, px: 1.5, borderRadius: 99, textDecoration: 'none', fontSize: 13, fontWeight: 700, border: 2, borderColor: c.forte, color: ativo ? '#fff' : c.texto, bgcolor: ativo ? c.forte : c.fundo }}>
              {SITUACOES[k].rotulo}<Box component="span" sx={{ minWidth: 20, px: 0.5, borderRadius: 99, textAlign: 'center', bgcolor: ativo ? '#fff' : 'background.paper', color: ativo ? c.forte : c.texto }}>{contagem[k]}</Box>
            </Box>
          );
        })}
        {cliente && <Button size="small" href={url({ cliente: null })} variant="contained" color="secondary" sx={{ borderRadius: 99 }}>Cliente: {cliente.nome} ✕</Button>}
        {algum && <Button size="small" href="/painel/condicional" sx={{ ml: 'auto' }}>Limpar filtros</Button>}
      </Stack>

      {!lista.length ? <Vazio>{algum ? 'Nenhum condicional com esses filtros.' : <>Nenhum condicional ainda. <LinkSimples href="/painel/condicional/nova" sx={{ textDecoration: 'underline' }}>Monte o primeiro</LinkSimples>.</>}</Vazio> : (
        <Stack sx={{ gap: 1.25 }}>
          {lista.map(s => {
            const c = CORES[s.situacao];
            const encerrado = ['vencida', 'convertida', 'cancelada'].includes(s.situacao);
            return (
              <Card key={s.id} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0,1fr) auto' }, gap: 1.5, p: 2, alignItems: 'center', borderLeft: `4px solid ${c.forte}`, opacity: encerrado && s.situacao !== 'convertida' ? 0.75 : 1, transition: 'box-shadow .2s', '&:hover': { boxShadow: '0 8px 22px -14px rgba(46,37,32,.45)' } }}>
                <Stack direction="row" sx={{ gap: 1.5, alignItems: 'flex-start', minWidth: 0 }}>
                  <Avatar sx={{ width: 42, height: 42, bgcolor: c.fundo, color: c.texto, fontWeight: 700 }}>{s.cliente?.nome.trim()[0]?.toUpperCase()}</Avatar>
                  <Box sx={{ minWidth: 0, flex: 1, display: 'grid', gap: 0.5 }}>
                    <Stack direction="row" sx={{ gap: 1, alignItems: 'baseline', flexWrap: 'wrap' }}>
                      <LinkSimples href={`/painel/condicional/${s.id}`} sx={{ fontWeight: 700, fontSize: 15 }}>{s.cliente?.nome}</LinkSimples>
                      <Typography variant="body2" color="text.secondary" noWrap sx={{ minWidth: 0 }}>{s.titulo}</Typography>
                    </Stack>
                    <Typography variant="caption" color="text.secondary" component="div" sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                      <strong>{s.codigo}</strong> · {formatarData(s.criadaEm)} · {s.pecas} {s.pecas === 1 ? 'peça' : 'peças'}
                      {(s.quero ?? 0) + (s.talvez ?? 0) > 0 && <> · <Box component="span" sx={{ color: 'success.dark', fontWeight: 700 }}>quer {s.quero}</Box>{s.talvez ? `, talvez ${s.talvez}` : ''}</>}
                      {s.vistaEm && <> · vista {tempoDesde(s.vistaEm)}</>}
                      {s.lembretes > 0 && <> · lembrada {s.lembretes}×</>}
                      {gestor && s.vendedor && <> · <Pessoa nome={s.vendedor} curto tamanho={16} /></>}
                    </Typography>
                    <Passos s={s} />
                    {s.atencao && <Typography variant="caption" sx={{ color: 'warning.dark', fontWeight: 600 }}>{ATENCAO[s.atencao]}</Typography>}
                  </Box>
                </Stack>
                <Stack direction={{ xs: 'row', md: 'column' }} sx={{ gap: 1, alignItems: { xs: 'center', md: 'flex-end' }, justifyContent: 'space-between', flexWrap: 'wrap' }}>
                  <Stack direction="row" sx={{ gap: 1, alignItems: 'center' }}>
                    <Box component="span" sx={{ px: 1.25, py: 0.4, borderRadius: 99, fontSize: 12, fontWeight: 700, color: c.texto, bgcolor: c.fundo }}>{SITUACOES[s.situacao].rotulo}</Box>
                    {!encerrado && <Tooltip title="Validade do link"><Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>até {formatarData(s.validaAte)}</Typography></Tooltip>}
                  </Stack>
                  <Stack direction="row" sx={{ gap: 1 }}>
                    {acao(s)}
                    <Button size="small" variant="outlined" href={`/painel/condicional/${s.id}`}>Abrir</Button>
                  </Stack>
                </Stack>
              </Card>
            );
          })}
        </Stack>
      )}
      {total > lista.length && <Box sx={{ mt: 3, textAlign: 'center' }}><Button variant="outlined" href={url({ pagina: String(filtros.pagina + 1) })} {...{ preserveScroll: true }}>Carregar mais ({total - lista.length})</Button></Box>}
      {gestor && conversao.porVendedor.length > 0 && !algum && <Box sx={{ mt: 4 }}><FunilSugestoes c={conversao} periodo="últimos 30 dias" porVendedor /></Box>}
    </PainelLayout>
  );
}
