import { useMemo, useState, type ReactNode } from 'react';
import { Head, usePage } from '@inertiajs/react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Chip, Container, IconButton, InputAdornment, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { ArrowBack, ChevronLeft, ChevronRight, LockOpenOutlined, LockOutlined, Print, Search, WhatsApp } from '@mui/icons-material';
import { ComTema } from '@/tema/ComTema';
import { FotoCheia } from '@/Components/loja/Vitrine';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { relatorioTurno, hora as horaTurno, type TurnoResumo } from '@/Components/caixa/Turno';
import { descreverPagamento, rotuloForma, type FormaRegistrada } from '@/lib/caixa';
import { diaDe, formatarData, TZ } from '@/lib/datas';
import { brl } from '@/lib/dinheiro';
import { imprimirComprovante } from '@/lib/imprimir';
import { linkCompartilharWhatsApp } from '@/lib/whatsapp';

type Pagamento = { forma: FormaRegistrada; valor: number; parcelas: number | null; recebido: number | null };
type Venda = { id: string; codigo: string; status: 'confirmado' | 'cancelado'; criadoEm: string; total: number; nomeCliente: string; codigoCupom: string | null; vendedor: string; turnoId: number | null; itens: { quantidade: number; nome: string; tamanho: string; imagem: string | null }[]; pagamentos: Pagamento[] };
type R = {
  dia: string; total: number; vendas: number; pecas: number; ticketMedio: number; troco: number; desfeitas: number; pedidos: Venda[];
  porForma: { forma: string; valor: number; n: number }[]; porVendedor: { nome: string; valor: number; n: number }[]; porHora: number[]; turnos: TurnoResumo[];
};

const hora = (d: string) => new Date(d).toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const rotulo = { fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase' } as const;
const COR_FORMA: Record<string, string> = { pix: '#16917a', debito: '#2f6fc4', credito: '#8250c4', dinheiro: '#5e8a35', mercado_pago: '#1f86a8' };

/** Vendas do caixa no dia (docs/32): números, gráfico por hora, formas, vendedoras, turnos com a conferência e a lista. */
export default function Vendas({ r }: { r: R }) {
  const { usuario, identidade } = usePage().props;
  const gestor = !!usuario?.permissoes.verTudo;
  const hoje = diaDe();
  const meioDia = (d: string) => new Date(`${d}T12:00:00-03:00`);
  const ontem = diaDe(new Date(meioDia(r.dia).getTime() - 86_400_000));
  const amanha = diaDe(new Date(meioDia(r.dia).getTime() + 86_400_000));
  const [q, setQ] = useState('');
  const [forma, setForma] = useState<string | null>(null);
  const [vendedora, setVendedora] = useState<string | null>(null);
  const fechamento = [
    `*Vendas do caixa · ${formatarData(meioDia(r.dia))}*${gestor ? '' : ` · ${usuario?.nome.split(' ')[0]}`}`,
    `${r.vendas} ${r.vendas === 1 ? 'venda' : 'vendas'} · ${r.pecas} peças · *${brl(r.total)}*`,
    `Ticket médio: ${brl(r.ticketMedio)}`,
    '',
    ...r.porForma.map(f => `${rotuloForma(f.forma)}: ${brl(f.valor)} (${f.n})`),
    ...(r.troco > 0 ? [`Troco dado em dinheiro: ${brl(r.troco)}`] : []),
    ...(r.porVendedor.length > 1 ? ['', ...r.porVendedor.map(v => `${v.nome}: ${brl(v.valor)} (${v.n})`)] : []),
    ...(r.desfeitas ? ['', `${r.desfeitas} ${r.desfeitas === 1 ? 'venda desfeita' : 'vendas desfeitas'}`] : []),
  ].join('\n');
  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    return r.pedidos.filter(p => (!t || `${p.codigo} ${p.nomeCliente} ${p.itens.map(i => i.nome).join(' ')}`.toLowerCase().includes(t))
      && (!forma || p.pagamentos.some(g => g.forma === forma)) && (!vendedora || p.vendedor === vendedora));
  }, [r.pedidos, q, forma, vendedora]);

  return (
    <ComTema area="painel">
      <Head title="Vendas do dia" />
      <Box sx={{ minHeight: '100dvh', bgcolor: 'marca.creme' }}>
        <Stack component="header" direction="row" spacing={1.5} sx={{ height: 60, bgcolor: 'marca.marrom-950', color: 'marca.creme', alignItems: 'center', px: { xs: 1, sm: 2 } }}>
          <Tooltip title="Voltar ao caixa"><IconButton href="/caixa" aria-label="Voltar ao caixa" sx={{ color: 'marca.creme' }}><ArrowBack /></IconButton></Tooltip>
          <Box component="img" src={identidade.logoClara.url} alt={identidade.nome} sx={{ height: 30, width: 'auto', display: { xs: 'none', sm: 'block' } }} />
          <Typography sx={{ ...rotulo, color: 'marca.areia', borderLeft: { sm: '1px solid rgba(246,242,236,.2)' }, pl: { sm: 1.5 } }}>Vendas do dia</Typography>
          <Box sx={{ flex: 1 }} />
          <Button href="/caixa" variant="contained" size="small" sx={{ bgcolor: 'marca.creme', color: 'marca.marrom-950', borderRadius: 99, '&:hover': { bgcolor: '#fff' } }}>Ir para o caixa</Button>
        </Stack>

        <Container maxWidth="lg" sx={{ py: 3, display: 'grid', gap: 2.5 }}>
          <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5 }}>
            <Box>
              <Typography sx={{ ...rotulo, color: 'secondary.main' }}>{r.dia === hoje ? 'Hoje' : r.dia === diaDe(new Date(Date.now() - 86_400_000)) ? 'Ontem' : 'Dia'}</Typography>
              <Typography component="h1" variant="h4" sx={{ fontWeight: 800 }}>{new Date(`${r.dia}T12:00:00-03:00`).toLocaleDateString('pt-BR', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' })}</Typography>
            </Box>
            <Stack direction="row" spacing={1} component="nav" aria-label="Escolher o dia" sx={{ alignItems: 'center' }}>
              <IconButton href={`/caixa/vendas?dia=${ontem}`} aria-label="Dia anterior" sx={{ border: 1, borderColor: 'marca.borda-forte', bgcolor: 'background.paper' }}><ChevronLeft /></IconButton>
              {r.dia !== hoje && <Button href="/caixa/vendas" variant="outlined" sx={{ bgcolor: 'background.paper', borderRadius: 99 }}>Hoje</Button>}
              <IconButton href={`/caixa/vendas?dia=${amanha}`} disabled={r.dia >= hoje} aria-label="Próximo dia" sx={{ border: 1, borderColor: 'marca.borda-forte', bgcolor: 'background.paper' }}><ChevronRight /></IconButton>
            </Stack>
          </Stack>

          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 1.5 }}>
            <Numero rotulo="Total vendido" valor={brl(r.total)} escuro />
            <Numero rotulo="Vendas" valor={String(r.vendas)} extra={r.desfeitas ? `${r.desfeitas} desfeita${r.desfeitas > 1 ? 's' : ''}` : undefined} />
            <Numero rotulo="Peças" valor={String(r.pecas)} extra={r.vendas ? `${(r.pecas / r.vendas).toFixed(1).replace('.', ',')} por venda` : undefined} />
            <Numero rotulo="Ticket médio" valor={brl(r.ticketMedio)} />
          </Box>

          <Box sx={{ display: 'grid', gridTemplateColumns: { md: '1.4fr 1fr' }, gap: 2, alignItems: 'start' }}>
            <Cartao titulo="Vendas por hora"><GraficoHoras porHora={r.porHora} /></Cartao>
            <Cartao titulo="Por forma de pagamento">
              {r.porForma.length === 0 ? <Vazio /> : (
                <Stack spacing={1.25}>
                  {r.porForma.map(f => <Barra key={f.forma} rotulo={rotuloForma(f.forma)} n={f.n} valor={f.valor} parte={r.total ? f.valor / r.total : 0} cor={COR_FORMA[f.forma] ?? '#6d402a'} />)}
                  {r.troco > 0 && <Stack direction="row" sx={{ justifyContent: 'space-between', fontSize: 14, color: 'text.secondary', borderTop: 1, borderColor: 'divider', pt: 1 }}><span>Troco dado em dinheiro</span><span>{brl(r.troco)}</span></Stack>}
                </Stack>
              )}
            </Cartao>
          </Box>

          <Box sx={{ display: 'grid', gridTemplateColumns: { md: '1fr 1fr' }, gap: 2, alignItems: 'start' }}>
            <Cartao titulo="Por vendedora">
              {r.porVendedor.length === 0 ? <Vazio /> : <Stack spacing={1.25}>{r.porVendedor.map(v => <Barra key={v.nome} rotulo={v.nome} n={v.n} valor={v.valor} parte={r.total ? v.valor / r.total : 0} cor="#6d402a" />)}</Stack>}
            </Cartao>
            <Cartao titulo="Resumo do dia">
              <Box component="pre" sx={{ whiteSpace: 'pre-wrap', fontSize: 13.5, bgcolor: 'marca.creme', border: 1, borderColor: 'divider', borderRadius: 2, p: 1.5, fontFamily: 'inherit', m: 0, mb: 1.5 }}>{fechamento.replace(/\*/g, '')}</Box>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <Button data-acao="fechamento" component="a" href={linkCompartilharWhatsApp(fechamento)} target="_blank" rel="noopener" variant="contained" color="whatsapp" startIcon={<WhatsApp />} sx={{ flex: 1 }}>Enviar no WhatsApp</Button>
                <Button variant="outlined" startIcon={<Print />} onClick={() => imprimirComprovante(fechamento, identidade.nome, identidade.empresa)} sx={{ flex: 1 }}>Imprimir</Button>
              </Stack>
            </Cartao>
          </Box>

          {r.turnos.length > 0 && (
            <Box>
              <Typography variant="h6" sx={{ fontWeight: 800, mb: 1.25 }}>Turnos do caixa</Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: { md: '1fr 1fr' }, gap: 2 }}>{r.turnos.map(t => <CartaoTurno key={t.id} t={t} loja={identidade.nome} empresa={identidade.empresa} />)}</Box>
            </Box>
          )}

          <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
            <Stack direction={{ xs: 'column', md: 'row' }} sx={{ gap: 1.5, px: 2.5, py: 2, borderBottom: 1, borderColor: 'divider', alignItems: { md: 'center' } }}>
              <Typography variant="h6" sx={{ fontWeight: 800, flex: 1 }}>Vendas ({lista.length}{lista.length !== r.pedidos.length ? ` de ${r.pedidos.length}` : ''})</Typography>
              <TextField size="small" value={q} onChange={e => setQ(e.target.value)} placeholder="Cliente, código ou peça" slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> } }} sx={{ width: { md: 240 } }} />
            </Stack>
            {(r.porForma.length > 1 || r.porVendedor.length > 1) && (
              <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.75, px: 2.5, py: 1.25, borderBottom: 1, borderColor: 'divider' }}>
                {r.porForma.map(f => <Chip key={f.forma} size="small" label={rotuloForma(f.forma)} clickable onClick={() => setForma(forma === f.forma ? null : f.forma)} color={forma === f.forma ? 'primary' : 'default'} variant={forma === f.forma ? 'filled' : 'outlined'} />)}
                {r.porVendedor.length > 1 && r.porVendedor.map(v => <Chip key={v.nome} size="small" label={v.nome.split(' ')[0]} clickable onClick={() => setVendedora(vendedora === v.nome ? null : v.nome)} color={vendedora === v.nome ? 'secondary' : 'default'} variant={vendedora === v.nome ? 'filled' : 'outlined'} />)}
              </Stack>
            )}
            {lista.length === 0 ? <Typography sx={{ px: 2.5, py: 5, textAlign: 'center', color: 'text.secondary' }}>{r.pedidos.length ? 'Nenhuma venda com esse filtro.' : 'Nenhuma venda no caixa neste dia.'}</Typography> : lista.map(p => {
              const desfeita = p.status === 'cancelado';
              const pecas = p.itens.reduce((a, i) => a + i.quantidade, 0);
              return (
                <Accordion key={p.id} disableGutters elevation={0} square sx={{ opacity: desfeita ? 0.55 : 1, borderBottom: 1, borderColor: 'divider', '&:before': { display: 'none' } }}>
                  <AccordionSummary sx={{ px: 2.5, '& .MuiAccordionSummary-content': { display: 'grid', gridTemplateColumns: { xs: '3.2rem 1fr auto', sm: '3.2rem 1fr 1fr auto' }, gap: 1.5, alignItems: 'center' } }}>
                    <Typography sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{hora(p.criadoEm)}</Typography>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 600 }}>{p.codigo}{desfeita && <Box component="span" sx={{ ...rotulo, ml: 1, color: 'error.main' }}>Desfeita</Box>}</Typography>
                      <Typography variant="caption" color="text.secondary" noWrap component="div">{p.nomeCliente || 'Consumidor final'} · {pecas} {pecas === 1 ? 'peça' : 'peças'}</Typography>
                    </Box>
                    <Stack direction="row" spacing={0.5} sx={{ display: { xs: 'none', sm: 'flex' }, alignItems: 'center', minWidth: 0 }}>
                      {p.pagamentos.map((g, k) => <Box key={k} sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: COR_FORMA[g.forma] ?? 'text.secondary', flexShrink: 0 }} />)}
                      <Typography variant="body2" color="text.secondary" noWrap>{p.pagamentos.map(g => rotuloForma(g.forma)).join(' + ') || '—'} · {p.vendedor.split(' ')[0]}</Typography>
                    </Stack>
                    <Typography sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{brl(p.total)}</Typography>
                  </AccordionSummary>
                  <AccordionDetails sx={{ px: 2.5, display: 'grid', gridTemplateColumns: { sm: '1fr auto' }, gap: 2 }}>
                    <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
                      {p.itens.map((i, k) => (
                        <Stack key={k} direction="row" spacing={1} sx={{ alignItems: 'center', fontSize: 14, bgcolor: 'marca.creme', border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden', pr: 1.5 }}>
                          <Box sx={{ position: 'relative', width: 36, aspectRatio: '3 / 4', bgcolor: 'marca.bege' }}><FotoCheia src={i.imagem} /></Box>
                          <span>{i.quantidade}× {i.nome.slice(0, 40)} · {i.tamanho}</span>
                        </Stack>
                      ))}
                    </Stack>
                    <Stack spacing={0.5} sx={{ fontSize: 14, textAlign: { sm: 'right' } }}>
                      {p.pagamentos.map((g, k) => <span key={k}>{descreverPagamento(g, brl)}: {brl(g.valor)}</span>)}
                      {p.codigoCupom && <Box component="span" sx={{ color: 'success.main' }}>Cupom {p.codigoCupom}</Box>}
                      <LinkSimples href={`/painel/pedidos/${p.id}`} sx={{ color: 'secondary.main', textDecoration: 'underline' }}>{desfeita ? 'Ver no painel' : 'Ver ou desfazer no painel'}</LinkSimples>
                    </Stack>
                  </AccordionDetails>
                </Accordion>
              );
            })}
          </Paper>
        </Container>
      </Box>
    </ComTema>
  );
}

function Numero({ rotulo: r, valor, escuro = false, extra }: { rotulo: string; valor: string; escuro?: boolean; extra?: string }) {
  return (
    <Paper variant={escuro ? 'elevation' : 'outlined'} elevation={0} sx={{ p: 2.25, borderRadius: 3, bgcolor: escuro ? 'marca.marrom-950' : 'background.paper', color: escuro ? 'marca.creme' : undefined }}>
      <Typography sx={{ ...rotulo, color: escuro ? 'marca.areia' : 'text.secondary' }}>{r}</Typography>
      <Typography sx={{ fontWeight: 800, fontSize: { xs: 22, sm: 26 }, mt: 0.5, fontVariantNumeric: 'tabular-nums' }}>{valor}</Typography>
      {extra && <Typography sx={{ fontSize: 12, color: escuro ? 'marca.areia' : 'text.secondary' }}>{extra}</Typography>}
    </Paper>
  );
}

function Cartao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 3 }}><Typography sx={{ fontWeight: 800, fontSize: 17, mb: 1.75 }}>{titulo}</Typography>{children}</Paper>;
}

const Vazio = () => <Typography variant="body2" color="text.secondary">Nenhuma venda.</Typography>;

function Barra({ rotulo: r, n, valor, parte, cor }: { rotulo: string; n: number; valor: number; parte: number; cor: string }) {
  return (
    <Box>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 1 }}>
        <span>{r} <Box component="span" sx={{ fontSize: 12, color: 'text.secondary' }}>· {n} · {Math.round(parte * 100)}%</Box></span>
        <Typography sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{brl(valor)}</Typography>
      </Stack>
      <Box sx={{ mt: 0.5, height: 6, borderRadius: 99, bgcolor: 'marca.bege', overflow: 'hidden' }}><Box sx={{ width: `${Math.max(2, parte * 100)}%`, height: '100%', bgcolor: cor, borderRadius: 99 }} /></Box>
    </Box>
  );
}

/** Barras por hora (SVG próprio), do primeiro ao último horário com venda, no mínimo das 9h às 19h. */
function GraficoHoras({ porHora }: { porHora: number[] }) {
  const com = porHora.map((v, h) => (v > 0 ? h : -1)).filter(h => h >= 0);
  const de = Math.min(9, ...com);
  const ate = Math.max(19, ...com);
  const horas = Array.from({ length: ate - de + 1 }, (_, i) => de + i);
  const max = Math.max(...porHora, 1);
  const larg = 100 / horas.length;
  if (!com.length) return <Vazio />;
  return (
    <Box>
      <Box component="svg" viewBox="0 0 100 44" preserveAspectRatio="none" role="img" aria-label="Vendas por hora" sx={{ width: '100%', height: 150, display: 'block' }}>
        {horas.map((h, i) => {
          const alt = (porHora[h] / max) * 40;
          return <g key={h}><title>{`${h}h: ${brl(porHora[h])}`}</title><rect x={i * larg + larg * 0.15} y={42 - alt} width={larg * 0.7} height={Math.max(alt, porHora[h] > 0 ? 0.8 : 0.3)} rx={0.8} fill={porHora[h] > 0 ? '#6d402a' : '#e6dccd'} /></g>;
        })}
      </Box>
      <Stack direction="row" sx={{ mt: 0.5 }}>
        {horas.map(h => <Typography key={h} sx={{ flex: 1, textAlign: 'center', fontSize: 10.5, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>{h}h</Typography>)}
      </Stack>
    </Box>
  );
}

function CartaoTurno({ t, loja, empresa }: { t: TurnoResumo; loja: string; empresa: Parameters<typeof imprimirComprovante>[2] }) {
  const texto = relatorioTurno(t, loja);
  const dif = t.diferenca;
  const corDif = dif == null ? 'text.secondary' : Math.abs(dif) < 0.005 ? 'success.main' : dif > 0 ? '#b7700a' : 'error.main';
  return (
    <Paper variant="outlined" sx={{ p: 2.25, borderRadius: 3, borderLeft: 5, borderLeftColor: t.aberto ? '#5e8a35' : 'marca.borda-forte' }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1 }}>
        {t.aberto ? <LockOpenOutlined sx={{ color: '#5e8a35' }} /> : <LockOutlined color="disabled" />}
        <Typography sx={{ fontWeight: 800, flex: 1 }}>{t.aberto ? 'Aberto' : 'Fechado'} · {horaTurno(t.abertoEm)}{t.fechadoEm ? `–${horaTurno(t.fechadoEm)}` : ''}</Typography>
        <Typography sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{brl(t.total)}</Typography>
      </Stack>
      <Typography variant="body2" color="text.secondary">{t.abertoPor}{t.fechadoPor && t.fechadoPor !== t.abertoPor ? ` → ${t.fechadoPor}` : ''} · {t.vendas} {t.vendas === 1 ? 'venda' : 'vendas'} · fundo {brl(t.fundo)}</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, mt: 1.5, textAlign: 'center' }}>
        <Mini rotulo="Esperado" valor={t.esperado != null ? brl(t.esperado) : '—'} />
        <Mini rotulo="Contado" valor={t.contado != null ? brl(t.contado) : '—'} />
        <Mini rotulo="Diferença" valor={dif == null ? '—' : Math.abs(dif) < 0.005 ? 'OK' : `${dif > 0 ? '+' : '−'}${brl(Math.abs(dif))}`} cor={corDif} />
      </Box>
      {(t.sangrias > 0 || t.suprimentos > 0) && <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>{t.suprimentos > 0 && `Suprimentos +${brl(t.suprimentos)}`}{t.suprimentos > 0 && t.sangrias > 0 && ' · '}{t.sangrias > 0 && `Sangrias −${brl(t.sangrias)}`}</Typography>}
      {t.observacao && <Typography variant="caption" component="div" sx={{ mt: 0.5 }}>Obs.: {t.observacao}</Typography>}
      <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
        <Button size="small" component="a" href={linkCompartilharWhatsApp(texto)} target="_blank" rel="noopener" data-acao="fechamento" startIcon={<WhatsApp />} color="whatsapp">WhatsApp</Button>
        <Button size="small" startIcon={<Print />} onClick={() => imprimirComprovante(texto, loja, empresa)}>Imprimir</Button>
      </Stack>
    </Paper>
  );
}

function Mini({ rotulo: r, valor, cor }: { rotulo: string; valor: string; cor?: string }) {
  return <Box sx={{ bgcolor: 'marca.creme', borderRadius: 2, py: 0.75 }}><Typography sx={{ ...rotulo, fontSize: 10, color: 'text.secondary' }}>{r}</Typography><Typography sx={{ fontWeight: 800, fontSize: 15, color: cor, fontVariantNumeric: 'tabular-nums' }}>{valor}</Typography></Box>;
}
