import { useState, type ReactNode } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, Menu, MenuItem, Snackbar, Stack, Switch, TextField, Tooltip, Typography } from '@mui/material';
import { DragIndicator, EventOutlined, InfoOutlined, Instagram, MoreVert, ViewList, WhatsApp } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina } from '@/Components/ui/Basicos';
import { PilulasEtapas } from '@/Components/painel/PilulasEtapas';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { CANAIS, ETAPAS as ROTULOS, MOTIVOS_PERDA, linkDirect, type Canal, type Etapa } from '@/lib/atendimento';
import { BotoesPosVenda } from '@/Components/painel/atendimento/Contato';
import { brl } from '@/lib/dinheiro';
import { ehOferta, textoPosVenda, TIPOS_POS_VENDA, type TipoPosVenda } from '@/lib/pos-venda';
import { ATENCAO, type Atencao } from '@/lib/sugestoes';
import { formatarData } from '@/lib/datas';
import { linkWhatsApp } from '@/lib/whatsapp';

type Cartao = {
  id: string; codigo: string; canal: Canal; etapa: Etapa; proximoContatoEm: string | null; criadoEm: string; fechadoEm: string | null; motivoPerda: string | null;
  pedidoId: string | null; responsavel: string | null; vitrine: { id: string; titulo: string } | null; nome: string; telefone: string | null; instagram: string | null;
  hoje: boolean; atrasado: boolean;
};
type Extras = {
  pedidos: { id: string; codigo: string; tipo: string; nomeCliente: string; total: number; criadoEm: string; vendedor: string | null }[];
  interessados: { id: string; nome: string; telefone: string; motivos: string[]; vendedor: { nome: string } | string | null }[];
  sugestoes: { id: string; codigo: string; titulo: string; cliente: string; atencao: Atencao | null }[];
  posVenda: { id: number; tipo: TipoPosVenda; venceEm: string; pedidoId: string; pedido: string | null; cliente: { id: string; nome: string; telefone: string; vendedor: string | null } }[];
};
type Props = Extras & { atendimentos: Cartao[]; vendedores: { id: string; nome: string }[]; filtros: { vendedor: string | null }; hoje: string };

/** Colunas do resto da fila de hoje (não arrastam: cada cartão tem a própria ação). */
type Extra = 'posVenda' | 'interesse' | 'sugestoes' | 'pedidos';
const EXTRAS: Record<Extra, { rotulo: string; ajuda: string; fundo: string; texto: string; forte: string }> = {
  posVenda: { rotulo: 'Pós-venda', ajuda: 'Contatos de pós-venda que venceram: entrega, satisfação, sugestão e reativação.', fundo: '#f6efe6', texto: '#6d402a', forte: '#a0663f' },
  interesse: { rotulo: 'Interesse agora', ajuda: 'Clientes que estão olhando peças ou têm sacola parada.', fundo: '#fdeef3', texto: '#8a2550', forte: '#c43c78' },
  sugestoes: { rotulo: 'Condicionais', ajuda: 'Condicionais enviados que pedem atenção (vista sem resposta, escolhas a conferir).', fundo: '#eef1f4', texto: '#3a4a5c', forte: '#5d7590' },
  pedidos: { rotulo: 'Pedidos em aberto', ajuda: 'Pedidos esperando confirmação (o quadro de pedidos tem todos).', fundo: '#e7effb', texto: '#1f4f8f', forte: '#2f6fc4' },
};

/** Coluna simples, sem arrastar. */
function ColunaExtra({ chave, n, children }: { chave: Extra; n: number; children: ReactNode }) {
  const c = EXTRAS[chave];
  return (
    <Box component="section" id={`coluna-${chave}`} aria-label={c.rotulo} sx={{ flex: '0 0 280px', scrollMarginLeft: 16, display: 'flex', flexDirection: 'column', maxHeight: 'calc(100dvh - 240px)', borderRadius: 3, bgcolor: c.fundo, border: '2px dashed', borderColor: `${c.forte}44` }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, px: 1.5, pt: 1.5, pb: 1 }}>
        <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: c.forte }} />
        <Typography component="h2" sx={{ fontWeight: 700, fontSize: 14, color: c.texto, flex: 1 }}>{c.rotulo}</Typography>
        <Box sx={{ minWidth: 24, px: 0.75, height: 22, borderRadius: 99, bgcolor: 'background.paper', color: c.texto, fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center' }}>{n}</Box>
        <Tooltip title={c.ajuda}><InfoOutlined sx={{ fontSize: 16, color: c.texto, opacity: 0.7 }} /></Tooltip>
      </Stack>
      <Stack spacing={1} sx={{ flex: 1, overflowY: 'auto', px: 1, pb: 1.5, minHeight: 80 }}>
        {n ? children : <Typography variant="body2" sx={{ color: c.texto, opacity: 0.6, textAlign: 'center', py: 3 }}>Nada para hoje</Typography>}
      </Stack>
    </Box>
  );
}

function CartaoSimples({ cor, titulo, href, linha, acoes }: { cor: string; titulo: string; href: string; linha: ReactNode; acoes?: ReactNode }) {
  return (
    <Box sx={{ bgcolor: 'background.paper', borderRadius: 2, border: 1, borderColor: 'divider', borderLeft: `4px solid ${cor}`, p: 1.5, pl: 1.75 }}>
      <LinkSimples href={href} sx={{ fontWeight: 700, fontSize: 14, color: 'text.primary', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{titulo}</LinkSimples>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.25 }}>{linha}</Typography>
      {acoes && <Box sx={{ mt: 1 }}>{acoes}</Box>}
    </Box>
  );
}

const ORDEM: Etapa[] = ['novo', 'em_conversa', 'proposta', 'aguardando_pagamento', 'ganho', 'perdido'];

/** Cores das colunas (as mesmas famílias do quadro de pedidos, para a equipe reconhecer de cara). */
const COLUNAS: Record<Etapa, { ajuda: string; fundo: string; texto: string; forte: string }> = {
  novo: { ajuda: 'Chegou e ninguém falou ainda: chame primeiro estes.', fundo: '#e7effb', texto: '#1f4f8f', forte: '#2f6fc4' },
  em_conversa: { ajuda: 'Já conversaram: retome na data marcada.', fundo: '#e3f1f6', texto: '#145a72', forte: '#1f86a8' },
  proposta: { ajuda: 'Peças ou valores enviados: falta a cliente decidir.', fundo: '#efe7f8', texto: '#5a2f8a', forte: '#8250c4' },
  aguardando_pagamento: { ajuda: 'Virou pedido com link de pagamento: muda sozinho quando pagar.', fundo: '#fdf1dc', texto: '#8a5300', forte: '#d98a0b' },
  ganho: { ajuda: 'Virou venda (últimos 7 dias). Vem do pedido confirmado.', fundo: '#e6f0dd', texto: '#3e5a22', forte: '#5e8a35' },
  perdido: { ajuda: 'Não comprou (últimos 7 dias). Arraste de volta para retomar.', fundo: '#fbe5e1', texto: '#8f2a1a', forte: '#c4432c' },
};

/** Só estas colunas recebem cartões; as outras vêm do pedido. */
const MANUAIS: Etapa[] = ['em_conversa', 'proposta', 'perdido'];
const podeArrastar = (a: Cartao) => !a.pedidoId && a.etapa !== 'ganho' && a.etapa !== 'aguardando_pagamento';

const somarDias = (dia: string, n: number) => { const d = new Date(`${dia}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

function Retorno({ a }: { a: Cartao }) {
  if (a.fechadoEm) return <>{a.etapa === 'perdido' && a.motivoPerda ? MOTIVOS_PERDA[a.motivoPerda] ?? a.motivoPerda : 'Fechado'} · {formatarData(a.fechadoEm)}</>;
  if (a.atrasado) return <Box component="span" sx={{ color: 'error.main', fontWeight: 700 }}>Atrasado · {formatarData(a.proximoContatoEm!)}</Box>;
  if (a.hoje) return <Box component="span" sx={{ color: 'warning.dark', fontWeight: 700 }}>{a.etapa === 'novo' && !a.proximoContatoEm ? 'Chamar hoje' : 'Retornar hoje'}</Box>;
  return <>{a.proximoContatoEm ? `Retorno ${formatarData(a.proximoContatoEm)}` : 'Sem data'}</>;
}

function CartaoAtendimento({ a, gestor, aoMover, sobreposto = false }: { a: Cartao; gestor: boolean; aoMover?: (a: Cartao, para: Etapa) => void; sobreposto?: boolean }) {
  const movel = podeArrastar(a);
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: a.id, data: { atendimento: a }, disabled: !movel || sobreposto });
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const cor = COLUNAS[a.etapa];
  return (
    <Box ref={sobreposto ? undefined : setNodeRef} {...(sobreposto ? {} : attributes)}
      sx={{ position: 'relative', bgcolor: 'background.paper', borderRadius: 2, border: 1, borderColor: a.hoje ? 'warning.main' : 'divider', borderLeft: `4px solid ${cor.forte}`, p: 1.5, pl: 1.75, opacity: isDragging ? 0.35 : 1,
        boxShadow: sobreposto ? '0 18px 40px -16px rgba(46,37,32,.5)' : '0 1px 2px rgba(46,37,32,.06)', transform: sobreposto ? 'rotate(2deg)' : undefined, transition: 'box-shadow .2s', '&:hover': { boxShadow: '0 8px 20px -12px rgba(46,37,32,.4)' } }}>
      <Stack direction="row" sx={{ alignItems: 'flex-start', gap: 0.5 }}>
        {movel && !sobreposto && (
          <Box {...listeners} aria-label={`Arrastar ${a.codigo}`} sx={{ cursor: 'grab', color: 'text.disabled', mt: '1px', ml: -0.75, touchAction: 'none', '&:active': { cursor: 'grabbing' } }}><DragIndicator fontSize="small" /></Box>
        )}
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <LinkSimples href={`/painel/atendimento/${a.id}`} sx={{ fontWeight: 700, fontSize: 14, color: 'text.primary', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.nome}</LinkSimples>
          <Typography variant="caption" color="text.secondary" noWrap component="div">{a.codigo} · {CANAIS[a.canal]}{a.vitrine ? ` · ${a.vitrine.titulo}` : ''}</Typography>
        </Box>
        {aoMover && !sobreposto && (
          <>
            <IconButton size="small" onClick={e => setMenu(e.currentTarget)} aria-label={`Ações de ${a.codigo}`} sx={{ mt: -0.5, mr: -0.75 }}><MoreVert fontSize="small" /></IconButton>
            <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
              {movel && MANUAIS.filter(e => e !== a.etapa).map(e => <MenuItem key={e} onClick={() => { setMenu(null); aoMover(a, e); }} sx={e === 'perdido' ? { color: 'error.main' } : undefined}>Mover para {ROTULOS[e]}…</MenuItem>)}
              {!a.fechadoEm && !a.pedidoId && <MenuItem onClick={() => { setMenu(null); router.post(`/painel/atendimento/${a.id}/adiar`, { dias: 1 }, { preserveScroll: true }); }}>Retomar amanhã</MenuItem>}
              <MenuItem onClick={() => { setMenu(null); router.visit(a.pedidoId ? `/painel/pedidos/${a.pedidoId}` : `/painel/atendimento/${a.id}`); }}>{a.pedidoId ? 'Abrir o pedido' : 'Abrir o atendimento'}</MenuItem>
            </Menu>
          </>
        )}
      </Stack>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75, mt: 1, fontSize: 12, color: 'text.secondary' }}>
        <EventOutlined sx={{ fontSize: 14 }} />
        <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><Retorno a={a} /></Box>
        {gestor && a.responsavel && <Box component="span" sx={{ whiteSpace: 'nowrap' }}>{a.responsavel.split(' ')[0]}</Box>}
        {!sobreposto && a.telefone && !a.fechadoEm && <IconButton size="small" href={linkWhatsApp(a.telefone, '')} target="_blank" rel="noopener" aria-label={`WhatsApp · ${a.codigo}`} sx={{ color: 'whatsapp.main', p: 0.5, mr: -0.5 }}><WhatsApp sx={{ fontSize: 18 }} /></IconButton>}
        {!sobreposto && !a.telefone && a.instagram && !a.fechadoEm && <IconButton size="small" href={linkDirect(a.instagram)} target="_blank" rel="noopener" aria-label={`Direct · ${a.codigo}`} sx={{ p: 0.5, mr: -0.5 }}><Instagram sx={{ fontSize: 18 }} /></IconButton>}
      </Stack>
    </Box>
  );
}

function Coluna({ etapa, itens, gestor, aoMover, alvo }: { etapa: Etapa; itens: Cartao[]; gestor: boolean; aoMover: (a: Cartao, para: Etapa) => void; alvo: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: etapa });
  const c = COLUNAS[etapa];
  const hoje = itens.filter(a => a.hoje).length;
  return (
    <Box component="section" id={`coluna-${etapa}`} aria-label={ROTULOS[etapa]} sx={{ flex: '0 0 280px', scrollMarginLeft: 16, display: 'flex', flexDirection: 'column', maxHeight: 'calc(100dvh - 240px)', borderRadius: 3, bgcolor: c.fundo, border: 2, borderColor: isOver ? c.forte : alvo ? `${c.forte}55` : 'transparent', transition: 'border-color .15s' }}>
      <Box sx={{ px: 1.5, pt: 1.5, pb: 1 }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: c.forte }} />
          <Typography component="h2" sx={{ fontWeight: 700, fontSize: 14, color: c.texto, flex: 1 }}>{ROTULOS[etapa]}</Typography>
          <Box sx={{ minWidth: 24, px: 0.75, height: 22, borderRadius: 99, bgcolor: 'background.paper', color: c.texto, fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center' }}>{itens.length}</Box>
          <Tooltip title={c.ajuda}><InfoOutlined sx={{ fontSize: 16, color: c.texto, opacity: 0.7 }} /></Tooltip>
        </Stack>
        {hoje > 0 && <Typography sx={{ fontSize: 12, color: c.texto, fontWeight: 600, mt: 0.25, ml: 2.25 }}>{hoje} para hoje</Typography>}
      </Box>
      <Stack ref={setNodeRef} spacing={1} sx={{ flex: 1, overflowY: 'auto', px: 1, pb: 1.5, minHeight: 80 }}>
        {itens.map(a => <CartaoAtendimento key={a.id} a={a} gestor={gestor} aoMover={aoMover} />)}
        {!itens.length && <Typography variant="body2" sx={{ color: c.texto, opacity: 0.6, textAlign: 'center', py: 3 }}>{alvo ? 'Solte aqui' : 'Nenhum atendimento'}</Typography>}
      </Stack>
    </Box>
  );
}

/**
 * Quadro (kanban) do atendimento: uma coluna por etapa. Arrastar para Em conversa ou Proposta pede a data do retorno;
 * para Perdido, o motivo. Aguardando pagamento e Vendido vêm do pedido. "Só a fila de hoje" mostra quem chamar hoje.
 */
export default function Atendimento({ atendimentos, vendedores, filtros, hoje, pedidos, interessados, sugestoes, posVenda }: Props) {
  const { usuario, errors, identidade } = usePage().props as ReturnType<typeof usePage>['props'] & { errors: Record<string, string> };
  const gestor = usuario?.papel === 'gestor';
  const nomeVendedor = (v: Extras['interessados'][number]['vendedor']) => (typeof v === 'string' ? v : v?.nome ?? '');
  const [soHoje, setSoHoje] = useState(false);
  const [arrastando, setArrastando] = useState<Cartao | null>(null);
  const [mudando, setMudando] = useState<{ a: Cartao; para: Etapa } | null>(null);
  const [dia, setDia] = useState(somarDias(hoje, 1));
  const [motivo, setMotivo] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }), useSensor(KeyboardSensor));
  const visiveis = soHoje ? atendimentos.filter(a => a.hoje) : atendimentos;
  const porEtapa = Object.fromEntries(ORDEM.map(e => [e, [] as Cartao[]])) as Record<Etapa, Cartao[]>;
  visiveis.forEach(a => porEtapa[a.etapa]?.push(a));
  const naFila = atendimentos.filter(a => a.hoje).length + posVenda.length + interessados.length + sugestoes.length + pedidos.length;

  const mover = (a: Cartao, para: Etapa) => {
    if (para === a.etapa) return;
    if (!MANUAIS.includes(para)) { setAviso(para === 'novo' ? 'Novo é só para quem ainda não foi chamado.' : 'Essa coluna muda sozinha pelo pedido.'); return; }
    if (!podeArrastar(a)) { setAviso('Há um pedido neste atendimento: confirme ou cancele o pedido.'); return; }
    setDia(somarDias(hoje, 1)); setMotivo(''); setMudando({ a, para });
  };
  const salvar = () => {
    if (!mudando) return;
    const { a, para } = mudando;
    const dados = para === 'perdido' ? { etapa: para, motivoPerda: motivo } : { etapa: para, proximoContato: dia };
    router.post(`/painel/atendimento/${a.id}/etapa`, dados, { preserveScroll: true, onSuccess: () => { setMudando(null); setAviso(`${a.nome}: ${ROTULOS[para]}.`); } });
  };
  const aoComecar = (e: DragStartEvent) => setArrastando((e.active.data.current as { atendimento: Cartao }).atendimento);
  const aoSoltar = (e: DragEndEvent) => { setArrastando(null); if (e.over) mover((e.active.data.current as { atendimento: Cartao }).atendimento, e.over.id as Etapa); };
  const erro = errors.erro ?? errors.proximoContato ?? errors.motivoPerda;

  return (
    <PainelLayout>
      <Head title="Atendimento" />
      <CabecalhoPagina sobre="Atendimento" titulo="Atendimento" acoes={<>
        <Button variant="outlined" href="/painel/atendimento/lista" startIcon={<ViewList />}>Todos</Button>
        <Button variant="contained" href="/painel/atendimento/novo">+ Novo atendimento</Button>
      </>}>
        {gestor ? 'Toda a equipe. ' : ''}Arraste o cartão para <strong>Em conversa</strong>, <strong>Proposta</strong> ou <strong>Perdido</strong>, ou use o menu ⋮. Borda laranja = chamar hoje. No fim, o resto da fila de hoje.
      </CabecalhoPagina>
      {erro && !mudando && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      <PilulasEtapas rotulo="Atendimentos por etapa" itens={[
        ...ORDEM.map(e => ({ chave: e, rotulo: ROTULOS[e], n: porEtapa[e].length, cor: COLUNAS[e], destaque: e === 'novo' })),
        ...([['posVenda', posVenda.length], ['interesse', interessados.length], ['sugestoes', sugestoes.length], ['pedidos', pedidos.length]] as [Extra, number][])
          .map(([k, n]) => ({ chave: k, rotulo: EXTRAS[k].rotulo, n, cor: EXTRAS[k] })),
      ]} />
      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 2 }}>
        <FormControlLabel control={<Switch checked={soHoje} onChange={e => setSoHoje(e.target.checked)} />} label={`Só a fila de hoje (${naFila})`} />
        {gestor && vendedores.length > 0 && (
          <TextField select size="small" label="Responsável" value={filtros.vendedor ?? ''} onChange={e => router.get('/painel/atendimento', e.target.value ? { vendedor: e.target.value } : {}, { preserveScroll: true })}
            slotProps={{ select: { native: true }, inputLabel: { shrink: true } }} sx={{ width: 240 }}>
            <option value="">Toda a equipe</option>
            {vendedores.map(v => <option key={v.id} value={v.id}>{v.nome}</option>)}
          </TextField>
        )}
      </Stack>
      <DndContext id="quadro-atendimento" sensors={sensores} onDragStart={aoComecar} onDragEnd={aoSoltar} onDragCancel={() => setArrastando(null)}>
        <Box sx={{ display: 'flex', gap: 1.5, overflowX: 'auto', pb: 2, mx: { xs: -2, md: 0 }, px: { xs: 2, md: 0 }, alignItems: 'flex-start' }}>
          {ORDEM.map(e => <Coluna key={e} etapa={e} itens={porEtapa[e]} gestor={gestor} aoMover={mover} alvo={!!arrastando && MANUAIS.includes(e) && e !== arrastando.etapa} />)}
          <ColunaExtra chave="posVenda" n={posVenda.length}>
            {posVenda.map(c => <CartaoSimples key={c.id} cor={EXTRAS.posVenda.forte} titulo={c.cliente.nome} href={`/painel/clientes/${c.cliente.id}`}
              linha={<>{TIPOS_POS_VENDA[c.tipo]} · {c.pedido} · desde {formatarData(c.venceEm)}{gestor && c.cliente.vendedor ? ` · ${c.cliente.vendedor.split(' ')[0]}` : ''}</>}
              acoes={<BotoesPosVenda id={c.id} clienteId={c.cliente.id} oferta={ehOferta(c.tipo)} url={linkWhatsApp(c.cliente.telefone, textoPosVenda(c.tipo, { nome: c.cliente.nome.split(' ')[0], vendedora: (c.cliente.vendedor ?? '').split(' ')[0], loja: identidade.nome }))} />} />)}
          </ColunaExtra>
          <ColunaExtra chave="interesse" n={interessados.length}>
            {interessados.map(c => <CartaoSimples key={c.id} cor={EXTRAS.interesse.forte} titulo={c.nome} href={`/painel/clientes/${c.id}`}
              linha={<>{c.motivos.join(' · ')}{gestor ? ` · ${nomeVendedor(c.vendedor)}` : ''}</>}
              acoes={<Button component="a" href={linkWhatsApp(c.telefone, `Olá, ${c.nome.split(' ')[0]}!`)} target="_blank" rel="noopener" size="small" variant="contained" color="whatsapp" startIcon={<WhatsApp />}>WhatsApp</Button>} />)}
          </ColunaExtra>
          <ColunaExtra chave="sugestoes" n={sugestoes.length}>
            {sugestoes.map(x => <CartaoSimples key={x.id} cor={EXTRAS.sugestoes.forte} titulo={x.cliente} href={`/painel/sugestoes/${x.id}`} linha={<>{x.codigo} · {x.atencao ? ATENCAO[x.atencao] : ''}</>} />)}
          </ColunaExtra>
          <ColunaExtra chave="pedidos" n={pedidos.length}>
            {pedidos.map(p => <CartaoSimples key={p.id} cor={EXTRAS.pedidos.forte} titulo={p.nomeCliente} href={`/painel/pedidos/${p.id}`} linha={<>{p.codigo} · {brl(p.total)} · desde {formatarData(p.criadoEm)}{gestor && p.vendedor ? ` · ${p.vendedor.split(' ')[0]}` : ''}</>} />)}
          </ColunaExtra>
        </Box>
        <DragOverlay>{arrastando && <Box sx={{ width: 264 }}><CartaoAtendimento a={arrastando} gestor={gestor} sobreposto /></Box>}</DragOverlay>
      </DndContext>

      <Dialog open={!!mudando} onClose={() => setMudando(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{mudando ? `${mudando.a.nome}: ${ROTULOS[mudando.para]}` : ''}</DialogTitle>
        <DialogContent>
          {mudando?.para === 'perdido' ? (
            <>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>O atendimento sai da fila. O motivo ajuda a ver por que as vendas não fecham.</Typography>
              <TextField select fullWidth label="Motivo" value={motivo} onChange={e => setMotivo(e.target.value)} slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
                <option value="">Escolha…</option>
                {Object.entries(MOTIVOS_PERDA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </TextField>
            </>
          ) : (
            <>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Quando retomar a conversa? Nesse dia o atendimento volta para a fila.</Typography>
              <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap', mb: 2 }}>
                {[[0, 'Hoje'], [1, 'Amanhã'], [3, 'Em 3 dias'], [7, 'Em 1 semana']].map(([n, r]) => (
                  <Button key={n} size="small" variant={dia === somarDias(hoje, n as number) ? 'contained' : 'outlined'} onClick={() => setDia(somarDias(hoje, n as number))}>{r}</Button>
                ))}
              </Stack>
              <TextField type="date" fullWidth label="Próximo contato" value={dia} onChange={e => setDia(e.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: hoje } }} />
            </>
          )}
          {erro && <Alert severity="error" sx={{ mt: 2 }}>{erro}</Alert>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setMudando(null)} sx={{ color: 'text.secondary' }}>Voltar</Button>
          <Button variant="contained" color={mudando?.para === 'perdido' ? 'error' : 'primary'} onClick={salvar} disabled={mudando?.para === 'perdido' ? !motivo : !dia}>Salvar</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={!!aviso} autoHideDuration={4000} onClose={() => setAviso(null)} message={aviso} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </PainelLayout>
  );
}
