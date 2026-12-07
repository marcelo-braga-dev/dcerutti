import { useMemo, useState, type ReactNode } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { Avatar, Box, Button, Card, InputAdornment, LinearProgress, Link, Stack, TextField, Typography } from '@mui/material';
import { EmojiEventsOutlined, Inventory2Outlined, ReceiptLongOutlined, Search, SellOutlined, TrackChangesOutlined } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina, Vazio, Pessoa } from '@/Components/ui/Basicos';
import { SeletorPeriodo, type Periodo } from '@/Components/ui/SeletorPeriodo';
import { GraficoMes, type PontoDia } from '@/Components/painel/GraficoMes';
import { comFiltros } from '@/lib/url';
import { brl } from '@/lib/dinheiro';
import { confirmar as pedirConfirmacao } from '@/lib/confirmar';
import { SeletorCanal, type Canal } from '@/Components/ui/SeletorCanal';

type Venda = {
  id: string; data: string; valor: number; observacao: string | null; pedidoId: string | null; cliente: { id: string; nome: string } | null;
  pedido: { id: string; codigo: string; origem: string; tipo: string } | null; vendedor: { id: string; nome: string };
};
type Props = {
  mes: string; atual: string; vendas: Venda[]; vendedores: { id: string; nome: string; total: number; n: number }[]; vendedor: { id: string; nome: string } | null;
  serie: { atual: PontoDia[]; anterior: PontoDia[] } | null; meta: number; pecas: number; formas: { forma: string; total: number; n: number }[]; periodo: Periodo; canal: Canal;
};

/** De onde veio a venda (cores fixas, para reconhecer de relance). */
const ORIGENS: Record<string, { rotulo: string; cor: string }> = {
  loja: { rotulo: 'Loja online', cor: '#2f6fc4' },
  vendedor: { rotulo: 'Seleção da vendedora', cor: '#8250c4' },
  condicional: { rotulo: 'Condicional', cor: '#c43c78' },
  balcao: { rotulo: 'Caixa da loja', cor: '#16917a' },
  manual: { rotulo: 'Venda manual', cor: '#a0663f' },
};
const origemDe = (v: Venda) => (!v.pedido ? 'manual' : v.pedido.tipo === 'condicional' ? 'condicional' : v.pedido.origem);
const FORMAS: Record<string, string> = { pix: 'Pix', credito: 'Cartão de crédito', debito: 'Cartão de débito', dinheiro: 'Dinheiro', mercado_pago: 'Mercado Pago (online)' };

const fuso = { timeZone: 'America/Sao_Paulo' } as const;
const chaveDia = (iso: string) => new Intl.DateTimeFormat('en-CA', fuso).format(new Date(iso));
const rotuloDia = (iso: string) => {
  const hoje = chaveDia(new Date().toISOString());
  const ontem = chaveDia(new Date(Date.now() - 86_400_000).toISOString());
  const k = chaveDia(iso);
  if (k === hoje) return 'Hoje';
  if (k === ontem) return 'Ontem';
  return new Date(iso).toLocaleDateString('pt-BR', { ...fuso, weekday: 'long', day: '2-digit', month: 'long' }).replace(/^./, c => c.toUpperCase());
};
const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { ...fuso, hour: '2-digit', minute: '2-digit' });

function Indicador({ icone, rotulo, valor, detalhe, children }: { icone: ReactNode; rotulo: string; valor: string; detalhe?: ReactNode; children?: ReactNode }) {
  return (
    <Card sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 0.5, minWidth: 0 }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, color: 'text.secondary' }}>
        <Box sx={{ width: 32, height: 32, borderRadius: 2, display: 'grid', placeItems: 'center', bgcolor: 'marca.bege', color: 'secondary.main' }}>{icone}</Box>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{rotulo}</Typography>
      </Stack>
      <Typography sx={{ fontSize: 26, fontWeight: 800, fontVariantNumeric: 'tabular-nums', mt: 0.5 }}>{valor}</Typography>
      {detalhe && <Typography variant="caption" color="text.secondary">{detalhe}</Typography>}
      {children}
    </Card>
  );
}

/** Lista com barra proporcional (origem, forma de pagamento, vendedor). */
function Barras({ titulo, linhas, vazio }: { titulo: string; linhas: { chave: string; rotulo: ReactNode; valor: number; n: number; cor: string }[]; vazio: string }) {
  const total = linhas.reduce((a, l) => a + l.valor, 0) || 1;
  return (
    <Card sx={{ p: 2.25 }}>
      <Typography variant="h6" sx={{ fontSize: 16, mb: 1.5 }}>{titulo}</Typography>
      {!linhas.length ? <Typography variant="body2" color="text.secondary">{vazio}</Typography> : (
        <Stack sx={{ gap: 1.5 }}>
          {linhas.map(l => (
            <Box key={l.chave}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1, mb: 0.5, fontSize: 14 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minWidth: 0 }}>
                  <Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: l.cor, flexShrink: 0 }} />
                  <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{l.rotulo}</Box>
                  <Typography component="span" variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>· {l.n}</Typography>
                </Box>
                <Box component="span" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{brl(l.valor)} <Typography component="span" variant="caption" color="text.secondary">{Math.round((l.valor / total) * 100)}%</Typography></Box>
              </Stack>
              <Box sx={{ height: 8, borderRadius: 4, bgcolor: 'marca.bege', overflow: 'hidden' }}>
                <Box sx={{ height: '100%', width: `${(l.valor / total) * 100}%`, bgcolor: l.cor, borderRadius: 4, transition: 'width .6s cubic-bezier(.2,.8,.2,1)' }} />
              </Box>
            </Box>
          ))}
        </Stack>
      )}
    </Card>
  );
}

/**
 * Vendas do mês (docs/31): indicadores, gráfico contra o mês passado e a meta, de onde vieram as vendas, como foram
 * pagas, quem vendeu (gestor) ou as melhores clientes, e a lista por dia com busca. Sem custo nem lucro (a vendedora vê).
 */
export default function Vendas({ mes, atual, vendas, vendedores, vendedor, serie, meta, pecas, formas, periodo, canal }: Props) {
  const gestor = !!usePage().props.usuario?.permissoes.verTudo;
  const [busca, setBusca] = useState('');
  const total = vendas.reduce((a, v) => a + v.valor, 0);
  const ticket = vendas.length ? total / vendas.length : 0;
  const filtroPeriodo = { periodo: periodo.tipo === 'mes' ? null : periodo.tipo, mes: periodo.tipo === 'mes' && mes !== atual ? mes : null, data: periodo.data, ano: periodo.ano, de: periodo.de, ate: periodo.ate };
  const url = (mudar: Record<string, string | null>) => comFiltros('/painel/vendas', { ...filtroPeriodo, vendedor: vendedor?.id ?? null, canal }, mudar);
  const excluir = async (id: string) => { if (await pedirConfirmacao({ titulo: 'Excluir esta venda manual?', texto: 'Ela sai das vendas do mês e da meta.', acao: 'Excluir venda', perigo: true })) router.delete(`/painel/vendas/${id}`, { preserveScroll: true }); };
  const pctMeta = meta > 0 ? total / meta : null;
  const diasNoMes = new Date(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0).getDate();
  const diaHoje = mes === atual && serie ? serie.atual.length : diasNoMes;
  const ritmo = mes === atual && meta > 0 && diaHoje < diasNoMes ? Math.max(0, meta - total) / (diasNoMes - diaHoje + 1) : null;

  const porOrigem = useMemo(() => {
    const m: Record<string, { valor: number; n: number }> = {};
    vendas.forEach(v => { const k = origemDe(v); m[k] ??= { valor: 0, n: 0 }; m[k].valor += v.valor; m[k].n++; });
    return Object.entries(m).sort((a, b) => b[1].valor - a[1].valor).map(([k, x]) => ({ chave: k, rotulo: ORIGENS[k]?.rotulo ?? k, valor: x.valor, n: x.n, cor: ORIGENS[k]?.cor ?? '#888' }));
  }, [vendas]);
  const clientes = useMemo(() => {
    const m: Record<string, { nome: string; valor: number; n: number }> = {};
    vendas.forEach(v => { if (!v.cliente) return; m[v.cliente.id] ??= { nome: v.cliente.nome, valor: 0, n: 0 }; m[v.cliente.id].valor += v.valor; m[v.cliente.id].n++; });
    return Object.entries(m).sort((a, b) => b[1].valor - a[1].valor).slice(0, 5);
  }, [vendas]);
  const filtradas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return q ? vendas.filter(v => [v.cliente?.nome, v.pedido?.codigo, v.observacao, v.vendedor.nome].some(t => t?.toLowerCase().includes(q))) : vendas;
  }, [vendas, busca]);
  const dias = useMemo(() => {
    const g: { chave: string; iso: string; itens: Venda[]; total: number }[] = [];
    filtradas.forEach(v => {
      const k = chaveDia(v.data);
      let d = g.at(-1);
      if (!d || d.chave !== k) { d = { chave: k, iso: v.data, itens: [], total: 0 }; g.push(d); }
      d.itens.push(v); d.total += v.valor;
    });
    return g;
  }, [filtradas]);

  return (
    <PainelLayout>
      <Head title="Histórico de vendas" />
      <CabecalhoPagina sobre={`${vendedor ? `Vendas de ${vendedor.nome}` : gestor ? 'Toda a equipe' : 'Minhas vendas'} · ${periodo.rotulo}`} titulo="Histórico de vendas"
        acoes={<SeletorPeriodo base="/painel/vendas" p={periodo} extra={{ vendedor: vendedor?.id, canal }} />} />
      <Box sx={{ mb: 2 }}><SeletorCanal valor={canal} href={c => url({ canal: c })} /></Box>

      {gestor && (
        <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1, mb: 2.5 }} aria-label="Filtrar por vendedor">
          {[{ id: null as string | null, nome: 'Toda a equipe', total }, ...vendedores.filter(v => v.total > 0 || v.id === vendedor?.id)].map(v => {
            const ativo = (vendedor?.id ?? null) === v.id;
            return (
              <Button key={v.id ?? 'todos'} href={url({ vendedor: v.id })} size="small" variant={ativo ? 'contained' : 'outlined'} sx={{ borderRadius: 99, px: 1.75 }}>
                {v.id ? <Pessoa nome={v.nome} id={v.id} curto tamanho={20} /> : v.nome}{v.id && <Box component="span" sx={{ ml: 0.75, opacity: 0.75, fontWeight: 400 }}>{brl(v.total)}</Box>}
              </Button>
            );
          })}
        </Stack>
      )}

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(4, 1fr)' }, mb: 2 }}>
        <Indicador icone={<ReceiptLongOutlined fontSize="small" />} rotulo="Vendas" valor={String(vendas.length)} detalhe={`${brl(total)} no período`} />
        <Indicador icone={<SellOutlined fontSize="small" />} rotulo="Ticket médio" valor={brl(ticket)} detalhe="Valor médio por venda" />
        <Indicador icone={<Inventory2Outlined fontSize="small" />} rotulo="Peças vendidas" valor={String(pecas)} detalhe={vendas.length ? `${(pecas / vendas.length).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} por venda` : '—'} />
        {periodo.tipo === 'mes' ? <Indicador icone={<TrackChangesOutlined fontSize="small" />} rotulo="Meta do mês" valor={pctMeta === null ? 'Sem meta' : `${Math.round(pctMeta * 100)}%`}
          detalhe={pctMeta === null ? 'Defina em Equipe → Vendedores' : pctMeta >= 1 ? `Meta de ${brl(meta)} batida 🎉` : `Faltam ${brl(meta - total)}${ritmo ? ` · ${brl(ritmo)} por dia` : ''}`}>
          {pctMeta !== null && <LinearProgress variant="determinate" value={Math.min(100, pctMeta * 100)} color={pctMeta >= 1 ? 'success' : 'secondary'} sx={{ mt: 0.75, height: 8, borderRadius: 4 }} />}
        </Indicador> : <Indicador icone={<TrackChangesOutlined fontSize="small" />} rotulo="Faturado" valor={brl(total)} detalhe={periodo.rotulo} />}
      </Box>

      {serie && (
        <Card sx={{ p: { xs: 2, md: 2.5 }, mb: 2 }}>
          <GraficoMes atual={serie.atual} anterior={serie.anterior} meta={meta || undefined} titulo="Faturado no mês" />
        </Card>
      )}

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, mb: 3 }}>
        <Barras titulo="De onde vieram" linhas={porOrigem} vazio="Nenhuma venda no mês." />
        <Barras titulo="Como pagaram" vazio="Sem pagamentos registrados nos pedidos do mês."
          linhas={formas.map((f, k) => ({ chave: f.forma, rotulo: FORMAS[f.forma] ?? f.forma, valor: f.total, n: f.n, cor: ['#16917a', '#2f6fc4', '#d98a0b', '#8250c4', '#a0663f'][k % 5] }))} />
        {gestor && !vendedor ? (
          <Barras titulo="Quem vendeu" vazio="Nenhuma venda no mês."
            linhas={vendedores.filter(v => v.total > 0).sort((a, b) => b.total - a.total).map((v, k) => ({ chave: v.id, rotulo: <Link href={url({ vendedor: v.id })} color="inherit"><Pessoa nome={v.nome} id={v.id} />{k === 0 ? ' 🏆' : ''}</Link>, valor: v.total, n: v.n, cor: k === 0 ? '#6d402a' : '#b8927a' }))} />
        ) : (
          <Card sx={{ p: 2.25 }}>
            <Typography variant="h6" sx={{ fontSize: 16, mb: 1.5, display: 'flex', alignItems: 'center', gap: 0.75 }}><EmojiEventsOutlined fontSize="small" color="secondary" />Melhores clientes</Typography>
            {!clientes.length ? <Typography variant="body2" color="text.secondary">Nenhuma cliente no mês.</Typography> : (
              <Stack sx={{ gap: 1.25 }}>
                {clientes.map(([id, c], k) => (
                  <Stack key={id} direction="row" sx={{ alignItems: 'center', gap: 1.25 }}>
                    <Avatar sx={{ width: 32, height: 32, fontSize: 14, bgcolor: k === 0 ? 'secondary.main' : 'marca.bege', color: k === 0 ? '#fff' : 'secondary.main' }}>{c.nome.trim()[0]?.toUpperCase()}</Avatar>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Link href={`/painel/clientes/${id}`} sx={{ fontWeight: 600, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.nome}</Link>
                      <Typography variant="caption" color="text.secondary">{c.n} {c.n === 1 ? 'compra' : 'compras'}</Typography>
                    </Box>
                    <Typography sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{brl(c.valor)}</Typography>
                  </Stack>
                ))}
              </Stack>
            )}
          </Card>
        )}
      </Box>

      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap', mb: 1.5 }}>
        <Typography variant="h6">Todas as vendas <Typography component="span" color="text.secondary">({filtradas.length})</Typography></Typography>
        <TextField size="small" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar cliente ou pedido" sx={{ width: { xs: '100%', sm: 300 } }}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> }, htmlInput: { 'aria-label': 'Buscar venda' } }} />
      </Stack>

      {vendas.length === 0 ? <Vazio>Nenhuma venda neste período.</Vazio> : !filtradas.length ? <Vazio>Nenhuma venda encontrada para “{busca}”.</Vazio> : (
        <Stack sx={{ gap: 2 }}>
          {dias.map(d => (
            <Card key={d.chave} sx={{ overflow: 'hidden' }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', px: 2, py: 1.25, bgcolor: 'marca.bege' }}>
                <Typography sx={{ fontWeight: 700, fontSize: 14 }}>{rotuloDia(d.iso)}</Typography>
                <Typography sx={{ fontSize: 14 }}>{d.itens.length} {d.itens.length === 1 ? 'venda' : 'vendas'} · <strong>{brl(d.total)}</strong></Typography>
              </Stack>
              <Stack divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
                {d.itens.map(v => {
                  const o = ORIGENS[origemDe(v)];
                  return (
                    <Stack key={v.id} data-venda={v.id} direction="row" sx={{ alignItems: 'center', gap: 1.5, px: 2, py: 1.25, '&:hover': { bgcolor: 'action.hover' } }}>
                      <Avatar sx={{ width: 36, height: 36, fontSize: 15, bgcolor: `${o.cor}1f`, color: o.cor, fontWeight: 700 }}>{(v.cliente?.nome ?? v.observacao ?? '?').trim()[0]?.toUpperCase()}</Avatar>
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Box sx={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {v.cliente ? <Link href={`/painel/clientes/${v.cliente.id}`} color="inherit">{v.cliente.nome}</Link> : <Box component="span" sx={{ color: 'text.secondary' }}>Sem cliente</Box>}
                        </Box>
                        <Typography variant="caption" color="text.secondary" component="div" sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                          <Box component="span">{hora(v.data)}</Box>
                          <Box component="span" sx={{ px: 0.75, borderRadius: 1, fontWeight: 700, color: o.cor, bgcolor: `${o.cor}14` }}>{o.rotulo}</Box>
                          {v.pedido ? <Link href={`/painel/pedidos/${v.pedido.id}`}>{v.pedido.codigo}</Link> : v.observacao && <span>{v.observacao}</span>}
                          {gestor && !vendedor && <span>· <Link href={url({ vendedor: v.vendedor.id })} color="inherit"><Pessoa nome={v.vendedor.nome} id={v.vendedor.id} curto tamanho={18} /></Link></span>}
                        </Typography>
                      </Box>
                      <Typography sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{brl(v.valor)}</Typography>
                      {!v.pedidoId && <Button size="small" color="error" onClick={() => excluir(v.id)}>Excluir</Button>}
                    </Stack>
                  );
                })}
              </Stack>
            </Card>
          ))}
        </Stack>
      )}
    </PainelLayout>
  );
}
