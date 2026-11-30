import { useState, type ReactNode } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, Menu, MenuItem, Snackbar, Stack, Switch, TextField, Tooltip, Typography } from '@mui/material';
import { DragIndicator, EventOutlined, InfoOutlined, Instagram, MoreVert, ViewList, WhatsApp } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { QuadroRolavel } from '@/Components/painel/QuadroRolavel';
import { CabecalhoPagina, BotaoNovo, Pessoa } from '@/Components/ui/Basicos';
import { PilulasEtapas } from '@/Components/painel/PilulasEtapas';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { CANAIS, MOTIVOS_PERDA, ORDEM_SITUACOES, SITUACOES, linkDirect, situacaoDe, type Canal, type Etapa, type Situacao } from '@/lib/atendimento';
import { BotoesPosVenda } from '@/Components/painel/atendimento/Contato';
import { ehOferta, textoPosVenda, TIPOS_POS_VENDA, type TipoPosVenda } from '@/lib/pos-venda';
import { ATENCAO, type Atencao } from '@/lib/sugestoes';
import { formatarData } from '@/lib/datas';
import { linkWhatsApp } from '@/lib/whatsapp';
import { BuscaQuadro, casaBusca } from '@/Components/painel/BuscaQuadro';

type Cartao = {
  id: string; codigo: string; canal: Canal; etapa: Etapa; proximoContatoEm: string | null; criadoEm: string; fechadoEm: string | null; motivoPerda: string | null;
  pedidoId: string | null; responsavel: string | null; vitrine: { id: string; titulo: string } | null; nome: string; telefone: string | null; instagram: string | null;
  hoje: boolean; atrasado: boolean;
};
type Extras = {
  interessados: { id: string; nome: string; telefone: string; motivos: string[]; vendedor: { nome: string } | string | null }[];
  sugestoes: { id: string; codigo: string; titulo: string; cliente: string; atencao: Atencao | null }[];
  posVenda: { id: number; tipo: TipoPosVenda; venceEm: string; pedidoId: string; pedido: string | null; cliente: { id: string; nome: string; telefone: string; vendedor: string | null } }[];
};
type Props = Extras & { atendimentos: Cartao[]; vendedores: { id: string; nome: string }[]; filtros: { vendedor: string | null }; hoje: string };

/** O resto da fila de hoje numa coluna só (não arrasta: cada cartão tem a própria ação e a etiqueta do tipo). */
const TAMBEM = { rotulo: 'Também para hoje', ajuda: 'Pós-venda vencido, clientes com interesse agora e condicionais que pedem atenção.', fundo: '#f6efe6', texto: '#6d402a', forte: '#a0663f' };
const TIPOS_TAMBEM = { posVenda: { rotulo: 'Pós-venda', cor: '#a0663f' }, interesse: { rotulo: 'Interesse agora', cor: '#c43c78' }, condicional: { rotulo: 'Condicional', cor: '#5d7590' } };

function ColunaTambem({ n, children }: { n: number; children: ReactNode }) {
  const c = TAMBEM;
  return (
    <Box component="section" id="coluna-tambem" aria-label={c.rotulo} sx={{ flex: '0 0 300px', scrollMarginLeft: 16, display: 'flex', flexDirection: 'column', borderRadius: 3, bgcolor: c.fundo, border: '2px dashed', borderColor: `${c.forte}44` }}>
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

function CartaoSimples({ tipo, titulo, href, linha, acoes }: { tipo: keyof typeof TIPOS_TAMBEM; titulo: string; href: string; linha: ReactNode; acoes?: ReactNode }) {
  const t = TIPOS_TAMBEM[tipo];
  return (
    <Box sx={{ bgcolor: 'background.paper', borderRadius: 2, border: 1, borderColor: 'divider', borderLeft: `4px solid ${t.cor}`, p: 1.5, pl: 1.75 }}>
      <Box component="span" sx={{ display: 'inline-block', mb: 0.5, px: 0.75, borderRadius: 1, fontSize: 11, fontWeight: 700, color: t.cor, bgcolor: `${t.cor}1a` }}>{t.rotulo}</Box>
      <LinkSimples href={href} sx={{ fontWeight: 700, fontSize: 14, color: 'text.primary', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{titulo}</LinkSimples>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.25 }}>{linha}</Typography>
      {acoes && <Box sx={{ mt: 1 }}>{acoes}</Box>}
    </Box>
  );
}

/** Cores das quatro situações (as mesmas famílias do quadro de pedidos, para a equipe reconhecer de cara). */
const COLUNAS: Record<Situacao, { fundo: string; texto: string; forte: string }> = {
  novo: { fundo: '#e7effb', texto: '#1f4f8f', forte: '#2f6fc4' },
  em_conversa: { fundo: '#efe7f8', texto: '#5a2f8a', forte: '#8250c4' },
  ganho: { fundo: '#e6f0dd', texto: '#3e5a22', forte: '#5e8a35' },
  perdido: { fundo: '#fbe5e1', texto: '#8f2a1a', forte: '#c4432c' },
};

/** Só estas colunas recebem cartões; Novo é a chegada e Vendido vem do pedido. */
const MANUAIS: Situacao[] = ['em_conversa', 'perdido'];
const podeArrastar = (a: Cartao) => !a.pedidoId && a.etapa !== 'ganho' && a.etapa !== 'aguardando_pagamento';

const somarDias = (dia: string, n: number) => { const d = new Date(`${dia}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

function Retorno({ a }: { a: Cartao }) {
  if (a.fechadoEm) return <>{a.etapa === 'perdido' && a.motivoPerda ? MOTIVOS_PERDA[a.motivoPerda] ?? a.motivoPerda : 'Fechado'} · {formatarData(a.fechadoEm)}</>;
  if (a.atrasado) return <Box component="span" sx={{ color: 'error.main', fontWeight: 700 }}>Atrasado · {formatarData(a.proximoContatoEm!)}</Box>;
  if (a.hoje) return <Box component="span" sx={{ color: 'warning.dark', fontWeight: 700 }}>{a.etapa === 'novo' && !a.proximoContatoEm ? 'Chamar hoje' : 'Retornar hoje'}</Box>;
  return <>{a.proximoContatoEm ? `Retorno ${formatarData(a.proximoContatoEm)}` : 'Sem data'}</>;
}

function CartaoAtendimento({ a, gestor, aoMover, sobreposto = false }: { a: Cartao; gestor: boolean; aoMover?: (a: Cartao, para: Situacao) => void; sobreposto?: boolean }) {
  const movel = podeArrastar(a);
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: a.id, data: { atendimento: a }, disabled: !movel || sobreposto });
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const situacao = situacaoDe(a.etapa);
  const cor = COLUNAS[situacao];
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
          {a.pedidoId && situacao === 'em_conversa' && <Box component="span" sx={{ display: 'inline-block', mt: 0.5, px: 0.75, borderRadius: 1, fontSize: 11, fontWeight: 700, color: '#8a5300', bgcolor: '#fdf1dc' }}>Pedido feito</Box>}
        </Box>
        {aoMover && !sobreposto && (
          <>
            <IconButton size="small" onClick={e => setMenu(e.currentTarget)} aria-label={`Ações de ${a.codigo}`} sx={{ mt: -0.5, mr: -0.75 }}><MoreVert fontSize="small" /></IconButton>
            <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
              {movel && MANUAIS.map(e => <MenuItem key={e} onClick={() => { setMenu(null); aoMover(a, e); }} sx={e === 'perdido' ? { color: 'error.main' } : undefined}>{e === situacao ? 'Marcar o retorno…' : `Mover para ${SITUACOES[e].rotulo}…`}</MenuItem>)}
              {!a.fechadoEm && !a.pedidoId && <MenuItem onClick={() => { setMenu(null); router.post(`/painel/atendimento/${a.id}/adiar`, { dias: 1 }, { preserveScroll: true }); }}>Retomar amanhã</MenuItem>}
              <MenuItem onClick={() => { setMenu(null); router.visit(a.pedidoId ? `/painel/pedidos/${a.pedidoId}` : `/painel/atendimento/${a.id}`); }}>{a.pedidoId ? 'Abrir o pedido' : 'Abrir o atendimento'}</MenuItem>
            </Menu>
          </>
        )}
      </Stack>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75, mt: 1, fontSize: 12, color: 'text.secondary' }}>
        <EventOutlined sx={{ fontSize: 14 }} />
        <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><Retorno a={a} /></Box>
        {gestor && a.responsavel && <Pessoa nome={a.responsavel} curto tamanho={20} />}
        {!sobreposto && a.telefone && !a.fechadoEm && <IconButton size="small" href={linkWhatsApp(a.telefone, '')} target="_blank" rel="noopener" aria-label={`WhatsApp · ${a.codigo}`} sx={{ color: 'whatsapp.main', p: 0.5, mr: -0.5 }}><WhatsApp sx={{ fontSize: 18 }} /></IconButton>}
        {!sobreposto && !a.telefone && a.instagram && !a.fechadoEm && <IconButton size="small" href={linkDirect(a.instagram)} target="_blank" rel="noopener" aria-label={`Direct · ${a.codigo}`} sx={{ p: 0.5, mr: -0.5 }}><Instagram sx={{ fontSize: 18 }} /></IconButton>}
      </Stack>
    </Box>
  );
}

function Coluna({ etapa, itens, gestor, aoMover, alvo }: { etapa: Situacao; itens: Cartao[]; gestor: boolean; aoMover: (a: Cartao, para: Situacao) => void; alvo: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: etapa });
  const c = COLUNAS[etapa];
  const hoje = itens.filter(a => a.hoje).length;
  return (
    <Box component="section" id={`coluna-${etapa}`} aria-label={SITUACOES[etapa].rotulo} sx={{ flex: '0 0 300px', scrollMarginLeft: 16, display: 'flex', flexDirection: 'column', borderRadius: 3, bgcolor: c.fundo, border: 2, borderColor: isOver ? c.forte : alvo ? `${c.forte}55` : 'transparent', transition: 'border-color .15s' }}>
      <Box sx={{ px: 1.5, pt: 1.5, pb: 1 }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: c.forte }} />
          <Typography component="h2" sx={{ fontWeight: 700, fontSize: 14, color: c.texto, flex: 1 }}>{SITUACOES[etapa].rotulo}</Typography>
          <Box sx={{ minWidth: 24, px: 0.75, height: 22, borderRadius: 99, bgcolor: 'background.paper', color: c.texto, fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center' }}>{itens.length}</Box>
          <Tooltip title={SITUACOES[etapa].ajuda}><InfoOutlined sx={{ fontSize: 16, color: c.texto, opacity: 0.7 }} /></Tooltip>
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
 * Quadro (kanban) do atendimento com quatro situações: Novo, Em conversa, Vendido e Perdido. Arrastar para Em conversa
 * pede a data do retorno; para Perdido, o motivo. Vendido vem do pedido. No fim, "Também para hoje" junta pós-venda,
 * interesse e condicionais. "Só a fila de hoje" mostra quem chamar hoje.
 */
export default function Atendimento({ atendimentos, vendedores, filtros, hoje, interessados, sugestoes, posVenda }: Props) {
  const { usuario, errors, identidade } = usePage().props as ReturnType<typeof usePage>['props'] & { errors: Record<string, string> };
  const gestor = usuario?.papel === 'gestor';
  const nomeVendedor = (v: Extras['interessados'][number]['vendedor']) => (typeof v === 'string' ? v : v?.nome ?? '');
  const [soHoje, setSoHoje] = useState(false);
  const [arrastando, setArrastando] = useState<Cartao | null>(null);
  const [mudando, setMudando] = useState<{ a: Cartao; para: Situacao } | null>(null);
  const [dia, setDia] = useState(somarDias(hoje, 1));
  const [motivo, setMotivo] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }), useSensor(KeyboardSensor));
  const [busca, setBusca] = useState('');
  const visiveis = (soHoje ? atendimentos.filter(a => a.hoje) : atendimentos).filter(a => casaBusca(busca, [a.nome, a.codigo, a.telefone, a.instagram, a.responsavel, a.vitrine?.titulo]));
  const porEtapa = Object.fromEntries(ORDEM_SITUACOES.map(e => [e, [] as Cartao[]])) as Record<Situacao, Cartao[]>;
  visiveis.forEach(a => porEtapa[situacaoDe(a.etapa)].push(a));
  const tambem = posVenda.length + interessados.length + sugestoes.length;
  const naFila = atendimentos.filter(a => a.hoje).length + tambem;

  const mover = (a: Cartao, para: Situacao) => {
    if (para === 'perdido' && a.etapa === 'perdido') return;
    if (!MANUAIS.includes(para)) { setAviso(para === 'novo' ? 'Novo é só para quem ainda não foi chamado.' : 'Essa coluna muda sozinha pelo pedido.'); return; }
    if (!podeArrastar(a)) { setAviso('Há um pedido neste atendimento: confirme ou cancele o pedido.'); return; }
    setDia(somarDias(hoje, 1)); setMotivo(''); setMudando({ a, para });
  };
  const salvar = () => {
    if (!mudando) return;
    const { a, para } = mudando;
    const dados = para === 'perdido' ? { etapa: 'perdido', motivoPerda: motivo } : { etapa: 'em_conversa', proximoContato: dia };
    router.post(`/painel/atendimento/${a.id}/etapa`, dados, { preserveScroll: true, onSuccess: () => { setMudando(null); setAviso(`${a.nome}: ${SITUACOES[para].rotulo}.`); } });
  };
  const aoComecar = (e: DragStartEvent) => setArrastando((e.active.data.current as { atendimento: Cartao }).atendimento);
  const aoSoltar = (e: DragEndEvent) => { setArrastando(null); if (e.over) mover((e.active.data.current as { atendimento: Cartao }).atendimento, e.over.id as Situacao); };
  const erro = errors.erro ?? errors.proximoContato ?? errors.motivoPerda;

  return (
    <PainelLayout>
      <Head title="Atendimento" />
      <CabecalhoPagina sobre="Atendimento" titulo="Atendimento" acoes={<>
        <Button variant="outlined" href="/painel/atendimento/lista" startIcon={<ViewList />}>Todos</Button>
        <BotaoNovo href="/painel/atendimento/novo">Novo atendimento</BotaoNovo>
      </>}>
        {gestor ? 'Toda a equipe. ' : ''}Arraste o cartão para <strong>Em conversa</strong> (marca o retorno) ou <strong>Perdido</strong>, ou use o menu ⋮. Borda laranja = chamar hoje.
      </CabecalhoPagina>
      {erro && !mudando && <Alert severity="error" sx={{ mb: 2 }}>{erro}</Alert>}
      <Box sx={{ mb: 1.5 }}><BuscaQuadro valor={busca} mudar={setBusca} dica="Buscar nome, código, telefone ou @" /></Box>
      <PilulasEtapas rotulo="Atendimentos por situação" itens={[
        ...ORDEM_SITUACOES.map(e => ({ chave: e, rotulo: SITUACOES[e].rotulo, n: porEtapa[e].length, cor: COLUNAS[e], destaque: e === 'novo' })),
        { chave: 'tambem', rotulo: TAMBEM.rotulo, n: tambem, cor: TAMBEM },
      ]} />
      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', gap: 2, flexWrap: 'wrap', mb: 2 }}>
        <FormControlLabel control={<Switch checked={soHoje} onChange={e => setSoHoje(e.target.checked)} />} label={`Só a fila de hoje (${naFila})`} />
        {gestor && vendedores.length > 0 && (
          <TextField select size="small" label="Responsável" value={filtros.vendedor ?? ''} onChange={e => router.get('/painel/atendimento', e.target.value ? { vendedor: e.target.value } : {}, { preserveScroll: true })}
            slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }} sx={{ width: 240 }}>
            <MenuItem value="">Toda a equipe</MenuItem>
            {vendedores.map(v => <MenuItem key={v.id} value={v.id}><Pessoa nome={v.nome} id={v.id} /></MenuItem>)}
          </TextField>
        )}
      </Stack>
      <DndContext id="quadro-atendimento" sensors={sensores} onDragStart={aoComecar} onDragEnd={aoSoltar} onDragCancel={() => setArrastando(null)}>
        <QuadroRolavel rotulo="Quadro de atendimento">
          {ORDEM_SITUACOES.map(e => <Coluna key={e} etapa={e} itens={porEtapa[e]} gestor={gestor} aoMover={mover} alvo={!!arrastando && MANUAIS.includes(e)} />)}
          <ColunaTambem n={tambem}>
            {posVenda.map(c => <CartaoSimples key={`p${c.id}`} tipo="posVenda" titulo={c.cliente.nome} href={`/painel/clientes/${c.cliente.id}`}
              linha={<>{TIPOS_POS_VENDA[c.tipo]} · {c.pedido} · desde {formatarData(c.venceEm)}{gestor && c.cliente.vendedor && <> · <Pessoa nome={c.cliente.vendedor} curto tamanho={18} /></>}</>}
              acoes={<BotoesPosVenda id={c.id} clienteId={c.cliente.id} oferta={ehOferta(c.tipo)} url={linkWhatsApp(c.cliente.telefone, textoPosVenda(c.tipo, { nome: c.cliente.nome.split(' ')[0], vendedora: (c.cliente.vendedor ?? '').split(' ')[0], loja: identidade.nome }))} />} />)}
            {interessados.map(c => <CartaoSimples key={`i${c.id}`} tipo="interesse" titulo={c.nome} href={`/painel/clientes/${c.id}`}
              linha={<>{c.motivos.join(' · ')}{gestor ? ` · ${nomeVendedor(c.vendedor)}` : ''}</>}
              acoes={<Button component="a" href={linkWhatsApp(c.telefone, `Olá, ${c.nome.split(' ')[0]}!`)} target="_blank" rel="noopener" size="small" variant="contained" color="whatsapp" startIcon={<WhatsApp />}>WhatsApp</Button>} />)}
            {sugestoes.map(x => <CartaoSimples key={`s${x.id}`} tipo="condicional" titulo={x.cliente} href={`/painel/condicional/${x.id}`} linha={<>{x.codigo} · {x.atencao ? ATENCAO[x.atencao] : ''}</>} />)}
          </ColunaTambem>
        </QuadroRolavel>
        <DragOverlay>{arrastando && <Box sx={{ width: 264 }}><CartaoAtendimento a={arrastando} gestor={gestor} sobreposto /></Box>}</DragOverlay>
      </DndContext>

      <Dialog open={!!mudando} onClose={() => setMudando(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{mudando ? `${mudando.a.nome}: ${SITUACOES[mudando.para].rotulo}` : ''}</DialogTitle>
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
