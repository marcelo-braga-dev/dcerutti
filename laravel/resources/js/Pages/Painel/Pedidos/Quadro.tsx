import { useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Menu, MenuItem, Snackbar, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { AccessTime, DragIndicator, InfoOutlined, MoreVert, ViewKanban, ViewList } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { QuadroRolavel } from '@/Components/painel/QuadroRolavel';
import { BotaoNovo, CabecalhoPagina, EtiquetaTipo, Foto, Pessoa } from '@/Components/ui/Basicos';
import { PilulasEtapas } from '@/Components/painel/PilulasEtapas';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { confirmar as pedirConfirmacao } from '@/lib/confirmar';
import { brl } from '@/lib/dinheiro';
import { ETAPAS, ORDEM_ETAPAS, etapaDoPedido, type Etapa } from '@/lib/etapa-pedido';
import { plural } from '@/lib/pedido';
import { BuscaQuadro, casaBusca } from '@/Components/painel/BuscaQuadro';
import { SeletorCanal, type Canal } from '@/Components/ui/SeletorCanal';

type Item = { id: number; imagem: string | null; nome: string; quantidade: number; situacao: string };
type PedidoQuadro = {
  id: string; codigo: string; tipo: 'compra' | 'condicional'; status: 'pendente' | 'confirmado' | 'cancelado'; nomeCliente: string; criadoEm: string;
  total: number; frete: number | null; pagamentoSituacao: string; entregaSituacao: string; origem: string; vendedor: { id: string | null; nome: string | null }; itens: Item[];
};
type Props = { pedidos: PedidoQuadro[]; vendedores: { id: string; nome: string }[]; filtros: { vendedor: string | null }; diasExpiracao: number };

/** Há quanto tempo, curto: "agora", "há 3 h", "há 2 d". */
function ha(iso: string) {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `há ${h} h` : `há ${Math.round(h / 24)} d`;
}

const vencido = (p: PedidoQuadro, dias: number) => p.status === 'pendente' && dias > 0 && Date.now() - new Date(p.criadoEm).getTime() > dias * 86_400_000;

/** Cartão do pedido; arrasta para Confirmado ou Cancelado, ou usa o menu "Mover". */
function Cartao({ p, gestor, dias, aoMover, sobreposto = false }: { p: PedidoQuadro; gestor: boolean; dias: number; aoMover?: (p: PedidoQuadro, para: Etapa) => void; sobreposto?: boolean }) {
  const etapa = etapaDoPedido(p);
  // Move enquanto pendente ou, já vendido, enquanto o envio não terminou.
  const podeMover = p.status === 'pendente' || etapa === 'aEnviar' || etapa === 'enviado';
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: p.id, data: { pedido: p }, disabled: !podeMover || sobreposto });
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const cor = ETAPAS[etapa].cor;
  const pecas = p.itens.reduce((t, i) => t + i.quantidade, 0);
  const atrasado = vencido(p, dias);
  return (
    <Box ref={sobreposto ? undefined : setNodeRef} {...(sobreposto ? {} : attributes)}
      sx={{ position: 'relative', bgcolor: 'background.paper', borderRadius: 2, border: 1, borderColor: 'divider', borderLeft: `4px solid ${cor.forte}`, p: 1.5, pl: 1.75, opacity: isDragging ? 0.35 : 1,
        boxShadow: sobreposto ? '0 18px 40px -16px rgba(46,37,32,.5)' : '0 1px 2px rgba(46,37,32,.06)', transform: sobreposto ? 'rotate(2deg)' : undefined, transition: 'box-shadow .2s', '&:hover': { boxShadow: '0 8px 20px -12px rgba(46,37,32,.4)' } }}>
      <Stack direction="row" sx={{ alignItems: 'flex-start', gap: 0.5 }}>
        {podeMover && !sobreposto && (
          <Box {...listeners} aria-label={`Arrastar ${p.codigo}`} sx={{ cursor: 'grab', color: 'text.disabled', mt: '1px', ml: -0.75, touchAction: 'none', '&:active': { cursor: 'grabbing' } }}><DragIndicator fontSize="small" /></Box>
        )}
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
            <LinkSimples href={`/painel/pedidos/${p.id}`} sx={{ fontWeight: 700, fontSize: 14, color: 'text.primary' }}>{p.codigo}</LinkSimples>
            <EtiquetaTipo tipo={p.tipo} />
          </Stack>
          <Typography noWrap sx={{ fontSize: 14, mt: 0.25 }}>{p.nomeCliente}</Typography>
        </Box>
        {aoMover && podeMover && (
          <>
            <IconButton size="small" onClick={e => setMenu(e.currentTarget)} aria-label={`Mover ${p.codigo}`} sx={{ mt: -0.5, mr: -0.75 }}><MoreVert fontSize="small" /></IconButton>
            <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
              {p.tipo === 'condicional' && p.status === 'pendente' && <MenuItem onClick={() => { setMenu(null); aoMover(p, 'concluido'); }}>Fechar o condicional…</MenuItem>}
              {etapa === 'novo' && <MenuItem onClick={() => { setMenu(null); aoMover(p, 'aguardandoPagamento'); }}>Combinado: aguardando pagamento</MenuItem>}
              {(etapa === 'novo' || etapa === 'aguardandoPagamento') && <MenuItem onClick={() => { setMenu(null); aoMover(p, 'pago'); }}>Recebi o pagamento…</MenuItem>}
              {etapa === 'pago' && <MenuItem onClick={() => { setMenu(null); aoMover(p, 'aEnviar'); }}>Confirmar a venda…</MenuItem>}
              {etapa === 'aEnviar' && <MenuItem onClick={() => { setMenu(null); aoMover(p, 'enviado'); }}>Marcar como enviado</MenuItem>}
              {(etapa === 'aEnviar' || etapa === 'enviado') && <MenuItem onClick={() => { setMenu(null); aoMover(p, 'concluido'); }}>Entregue à cliente</MenuItem>}
              {p.status === 'pendente' && <MenuItem onClick={() => { setMenu(null); aoMover(p, 'cancelado'); }} sx={{ color: 'error.main' }}>Cancelar…</MenuItem>}
              <MenuItem onClick={() => { setMenu(null); router.visit(`/painel/pedidos/${p.id}`); }}>Abrir o pedido</MenuItem>
            </Menu>
          </>
        )}
      </Stack>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75, mt: 1 }}>
        <Stack direction="row" sx={{ '& > *:not(:first-of-type)': { ml: -1.25 } }}>
          {p.itens.slice(0, 3).map((i, k) => <Foto key={i.id} src={i.imagem} alt={i.nome} largura={40} sx={{ border: '2px solid', borderColor: 'background.paper', zIndex: 3 - k }} />)}
          {p.itens.length > 3 && <Box sx={{ width: 40, aspectRatio: '3 / 4', borderRadius: 1.5, border: '2px solid', borderColor: 'background.paper', bgcolor: 'marca.bege', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 700, color: 'text.secondary' }}>+{p.itens.length - 3}</Box>}
        </Stack>
        <Typography variant="caption" color="text.secondary">{plural(pecas, 'peça', 'peças')}</Typography>
        <Box sx={{ flex: 1 }} />
        <Typography sx={{ fontWeight: 700, fontSize: 14 }}>{brl(p.total + (p.frete ?? 0))}</Typography>
      </Stack>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, mt: 0.75, color: 'text.secondary', fontSize: 12 }}>
        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.4, color: atrasado ? 'error.main' : undefined, fontWeight: atrasado ? 700 : 400 }}><AccessTime sx={{ fontSize: 14 }} />{atrasado ? `Prazo vencido · ${ha(p.criadoEm)}` : ha(p.criadoEm)}</Box>
        {gestor && p.vendedor.nome && <Pessoa nome={p.vendedor.nome} id={p.vendedor.id} curto tamanho={20} sx={{ ml: 'auto' }} />}
      </Stack>
    </Box>
  );
}

function Coluna({ etapa, pedidos, gestor, dias, aoMover, alvo }: { etapa: Etapa; pedidos: PedidoQuadro[]; gestor: boolean; dias: number; aoMover: (p: PedidoQuadro, para: Etapa) => void; alvo: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: etapa });
  const e = ETAPAS[etapa];
  const soma = pedidos.reduce((t, p) => t + p.total + (p.frete ?? 0), 0);
  return (
    <Box component="section" id={`coluna-${etapa}`} aria-label={e.rotulo} sx={{ flex: '0 0 292px', scrollMarginLeft: 16, display: 'flex', flexDirection: 'column', borderRadius: 3, bgcolor: e.cor.fundo, border: 2, borderColor: isOver ? e.cor.forte : alvo ? `${e.cor.forte}55` : 'transparent', transition: 'border-color .15s' }}>
      <Box sx={{ px: 1.5, pt: 1.5, pb: 1 }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: e.cor.forte }} />
          <Typography component="h2" sx={{ fontWeight: 700, fontSize: 14, color: e.cor.texto, flex: 1 }}>{e.rotulo}</Typography>
          <Box sx={{ minWidth: 24, px: 0.75, height: 22, borderRadius: 99, bgcolor: 'background.paper', color: e.cor.texto, fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center' }}>{pedidos.length}</Box>
          <Tooltip title={e.ajuda}><InfoOutlined sx={{ fontSize: 16, color: e.cor.texto, opacity: 0.7 }} /></Tooltip>
        </Stack>
        {pedidos.length > 0 && <Typography sx={{ fontSize: 12, color: e.cor.texto, opacity: 0.8, mt: 0.25, ml: 2.25 }}>{brl(soma)}</Typography>}
      </Box>
      <Stack ref={setNodeRef} spacing={1} sx={{ flex: 1, overflowY: 'auto', px: 1, pb: 1.5, minHeight: 80 }}>
        {pedidos.map(p => <Cartao key={p.id} p={p} gestor={gestor} dias={dias} aoMover={aoMover} />)}
        {!pedidos.length && <Typography variant="body2" sx={{ color: e.cor.texto, opacity: 0.6, textAlign: 'center', py: 3 }}>{alvo ? 'Solte aqui' : 'Nenhum pedido'}</Typography>}
      </Stack>
    </Box>
  );
}

/**
 * Quadro (kanban) de pedidos: uma coluna por etapa, com a cor da etapa. Arrastar para "Confirmado" confirma a compra
 * (o condicional abre o pedido para dizer o que ficou); para "Cancelado", pede o motivo. As outras colunas mudam sozinhas.
 */
export default function Quadro({ pedidos, vendedores, filtros, diasExpiracao }: Props) {
  const { usuario, errors } = usePage().props as ReturnType<typeof usePage>['props'] & { errors: Record<string, string> };
  const gestor = usuario?.papel === 'gestor';
  const [arrastando, setArrastando] = useState<PedidoQuadro | null>(null);
  const [cancelando, setCancelando] = useState<PedidoQuadro | null>(null);
  const [motivo, setMotivo] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }), useSensor(KeyboardSensor));
  const [busca, setBusca] = useState('');
  const [canal, setCanal] = useState<Canal>(null);
  const porEtapa = Object.fromEntries(ORDEM_ETAPAS.map(e => [e, [] as PedidoQuadro[]])) as Record<Etapa, PedidoQuadro[]>;
  pedidos.filter(p => (canal === null || (canal === 'loja') === (p.origem === 'balcao')) && casaBusca(busca, [p.codigo, p.nomeCliente, p.vendedor.nome, ...p.itens.map(i => i.nome)])).forEach(p => porEtapa[etapaDoPedido(p)].push(p));

  const recarregar = () => router.reload({ only: ['pedidos'] });
  /**
   * Fluxo (docs/31): Novo → Aguardando pagamento → Pago → A enviar → Enviado → Finalizado, sem pular etapa (retirada na
   * loja: A enviar → Finalizado). Pago → A enviar confirma a venda. Condicional fecha pela página do pedido. Cancelado
   * pede o motivo. Voltar de etapa só onde não desfaz dinheiro recebido nem venda confirmada.
   */
  const situacao = (p: PedidoQuadro, dados: { pagamento?: string; entrega?: string }, texto: string) =>
    router.post(`/painel/pedidos/${p.id}/situacao`, { pagamento: dados.pagamento ?? p.pagamentoSituacao, entrega: dados.entrega ?? p.entregaSituacao }, { preserveScroll: true, onSuccess: () => { setAviso(`${p.codigo}: ${texto}.`); recarregar(); } });
  const mover = async (p: PedidoQuadro, para: Etapa) => {
    const de = etapaDoPedido(p);
    if (para === de || !destinos(p).includes(para)) {
      if (para !== de) setAviso(motivoBloqueio(de, para));
      return;
    }
    const valor = `${p.nomeCliente} · ${brl(p.total + (p.frete ?? 0))}`;
    if (para === 'cancelado') {
      if (p.status === 'confirmado') { router.visit(`/painel/pedidos/${p.id}`); return; }
      setMotivo(''); setCancelando(p); return;
    }
    if (de === 'condicional') { router.visit(`/painel/pedidos/${p.id}`); return; }
    if (para === 'aguardandoPagamento') {
      if (de === 'pago' && !(await pedirConfirmacao({ titulo: `Voltar ${p.codigo} para aguardando?`, texto: 'Use só se marcou "Pago" por engano. Pagamento do Mercado Pago não volta: faça o estorno.', acao: 'Voltar para aguardando', perigo: true }))) return;
      situacao(p, { pagamento: 'aguardando' }, 'aguardando pagamento'); return;
    }
    if (para === 'novo') { situacao(p, { pagamento: 'a_combinar' }, 'pagamento a combinar'); return; }
    if (para === 'pago') {
      if (!(await pedirConfirmacao({ titulo: `Recebeu o pagamento de ${p.codigo}?`, texto: `${valor}. Marque só quando o dinheiro já tiver caído. Depois é só confirmar a venda.`, acao: 'Recebi o pagamento' }))) return;
      situacao(p, { pagamento: 'pago' }, 'pagamento recebido'); return;
    }
    if (para === 'aEnviar' && de === 'pago') {
      if (!(await pedirConfirmacao({ titulo: `Confirmar a venda ${p.codigo}?`, texto: `${valor}. As peças saem do estoque, a venda conta na meta e o pedido vai para A enviar.`, acao: 'Confirmar venda' }))) return;
      router.post(`/painel/pedidos/${p.id}/confirmar`, {}, { preserveScroll: true, onSuccess: () => { setAviso(`${p.codigo}: venda confirmada, agora é enviar.`); recarregar(); } });
      return;
    }
    if (para === 'aEnviar') { situacao(p, { entrega: 'separando' }, 'a enviar'); return; }
    if (para === 'enviado') { situacao(p, { entrega: 'enviado' }, 'enviado'); return; }
    if (para === 'concluido') {
      if (de === 'aEnviar' && !(await pedirConfirmacao({ titulo: `${p.codigo} já está com a cliente?`, texto: 'Use para retirada na loja ou entrega em mãos. Se vai pelo correio ou motoboy, arraste antes para Enviado.', acao: 'Sim, entregue' }))) return;
      situacao(p, { entrega: 'entregue' }, 'entregue à cliente');
    }
  };
  /** Para onde o cartão pode ir (realça as colunas ao arrastar e barra o resto). */
  const destinos = (p: PedidoQuadro): Etapa[] => ({
    novo: ['aguardandoPagamento', 'pago', 'cancelado'],
    aguardandoPagamento: ['novo', 'pago', 'cancelado'],
    pago: ['aguardandoPagamento', 'aEnviar', 'cancelado'],
    condicional: ['concluido', 'cancelado'],
    aEnviar: ['enviado', 'concluido'],
    enviado: ['aEnviar', 'concluido'],
    concluido: [],
    cancelado: [],
  } as Record<Etapa, Etapa[]>)[etapaDoPedido(p)];
  const motivoBloqueio = (de: Etapa, para: Etapa) => {
    if (de === 'condicional') return 'Condicional: feche pela página do pedido (diga o que ficou) ou cancele.';
    if (para === 'condicional') return 'Um pedido de compra não vira condicional.';
    if (de === 'novo' || de === 'aguardandoPagamento') return 'Primeiro marque como Pago; depois confirme a venda (A enviar).';
    if (de === 'pago') return 'Confirme a venda arrastando para A enviar.';
    if (de === 'aEnviar' || de === 'enviado') return para === 'cancelado' ? 'Venda confirmada: para desfazer, abra o pedido e use "Desfazer a venda".' : 'A venda já foi confirmada e paga: siga para Enviado e Finalizado.';
    return 'Este pedido já foi encerrado.';
  };
  const aoComecar = (e: DragStartEvent) => setArrastando((e.active.data.current as { pedido: PedidoQuadro }).pedido);
  const aoSoltar = (e: DragEndEvent) => { setArrastando(null); if (e.over) mover((e.active.data.current as { pedido: PedidoQuadro }).pedido, e.over.id as Etapa); };
  const cancelar = () => {
    if (!cancelando || motivo.trim().length < 3) return;
    const p = cancelando;
    router.post(`/painel/pedidos/${p.id}/cancelar`, { motivo: motivo.trim() }, { preserveScroll: true, onSuccess: () => { setCancelando(null); setAviso(`${p.codigo} cancelado.`); recarregar(); } });
  };

  return (
    <PainelLayout>
      <Head title="Pedidos" />
      <CabecalhoPagina sobre="Vendas" titulo="Pedidos" acoes={<>
        <ToggleButtonGroup exclusive size="small" value="quadro" aria-label="Modo de ver os pedidos">
          <ToggleButton value="lista" onClick={() => router.visit('/painel/pedidos')} aria-label="Lista"><ViewList fontSize="small" sx={{ mr: 0.5 }} />Lista</ToggleButton>
          <ToggleButton value="quadro" aria-label="Quadro"><ViewKanban fontSize="small" sx={{ mr: 0.5 }} />Quadro</ToggleButton>
        </ToggleButtonGroup>
        <BotaoNovo href="/painel/pedidos/novo">Novo pedido</BotaoNovo>
      </>} />
      {errors.erro && <Alert severity="error" sx={{ mb: 2 }}>{errors.erro}</Alert>}
      <Stack direction="row" useFlexGap sx={{ mb: 1.5, gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
        <BuscaQuadro valor={busca} mudar={setBusca} dica="Buscar cliente, código ou peça" />
        <SeletorCanal valor={canal} mudar={setCanal} />
      </Stack>
      <PilulasEtapas rotulo="Pedidos por etapa" itens={ORDEM_ETAPAS.map(e => ({ chave: e, rotulo: ETAPAS[e].rotuloCurto, n: porEtapa[e].length, cor: ETAPAS[e].cor, destaque: e === 'novo' || e === 'pago' || e === 'aEnviar' }))} />
      {gestor && vendedores.length > 0 && (
        <TextField select size="small" label="Vendedor" value={filtros.vendedor ?? ''} onChange={e => router.get('/painel/pedidos/quadro', e.target.value ? { vendedor: e.target.value } : {}, { preserveScroll: true })}
          slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }} sx={{ mb: 2, width: 240 }}>
          <MenuItem value="">Toda a equipe</MenuItem>
          {vendedores.map(v => <MenuItem key={v.id} value={v.id}><Pessoa nome={v.nome} id={v.id} /></MenuItem>)}
        </TextField>
      )}
      <DndContext id="quadro-pedidos" sensors={sensores} onDragStart={aoComecar} onDragEnd={aoSoltar} onDragCancel={() => setArrastando(null)}>
        <QuadroRolavel rotulo="Quadro de pedidos">
          {ORDEM_ETAPAS.map(e => (
            <Coluna key={e} etapa={e} pedidos={porEtapa[e]} gestor={gestor} dias={diasExpiracao} aoMover={mover}
              alvo={!!arrastando && destinos(arrastando).includes(e)} />
          ))}
        </QuadroRolavel>
        <DragOverlay>{arrastando && <Box sx={{ width: 276 }}><Cartao p={arrastando} gestor={gestor} dias={diasExpiracao} sobreposto /></Box>}</DragOverlay>
      </DndContext>

      <Dialog open={!!cancelando} onClose={() => setCancelando(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Cancelar {cancelando?.codigo}?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{cancelando?.status === 'pendente' ? 'As peças reservadas voltam ao estoque.' : ''} O motivo fica no histórico do pedido.</Typography>
          <TextField autoFocus fullWidth label="Motivo" value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ex.: a cliente desistiu" onKeyDown={e => { if (e.key === 'Enter') cancelar(); }} />
          {motivo.trim().length > 0 && motivo.trim().length < 3 && <Alert severity="warning" sx={{ mt: 1 }}>Escreva o motivo com pelo menos 3 letras.</Alert>}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setCancelando(null)} sx={{ color: 'text.secondary' }}>Voltar</Button>
          <Button variant="contained" color="error" onClick={cancelar} disabled={motivo.trim().length < 3}>Cancelar pedido</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={!!aviso} autoHideDuration={4000} onClose={() => setAviso(null)} message={aviso} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </PainelLayout>
  );
}
