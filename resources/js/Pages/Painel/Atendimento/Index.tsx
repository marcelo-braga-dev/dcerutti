import { useState, type ReactNode } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Menu, MenuItem, Snackbar, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { CheckroomOutlined, DragIndicator, EventOutlined, HandshakeOutlined, VisibilityOutlined, History, InfoOutlined, Instagram, MoreVert, PersonOutlined, ReceiptLongOutlined, ScheduleOutlined, ShoppingBagOutlined, StickyNote2Outlined, WhatsApp } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { QuadroRolavel } from '@/Components/painel/QuadroRolavel';
import { Pessoa } from '@/Components/ui/Basicos';
import { BotaoRecolher, ColunaFechada, useRecolhida } from '@/Components/painel/ColunaRecolhida';
import { AcaoIcone, BotaoCriar, CabecalhoQuadro, FiltroEquipe, FiltroHoje, FiltroSimples } from '@/Components/painel/CabecalhoQuadro';
import { PilulasEtapas } from '@/Components/painel/PilulasEtapas';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { CANAIS, MOTIVOS_PERDA, linkDirect, type Canal, type Etapa } from '@/lib/atendimento';
import { BotoesPosVenda } from '@/Components/painel/atendimento/Contato';
import { ehOferta, textoPosVenda, TIPOS_POS_VENDA, type TipoPosVenda } from '@/lib/pos-venda';
import { ATENCAO, type Atencao } from '@/lib/sugestoes';
import { formatarData } from '@/lib/datas';
import { linkWhatsApp } from '@/lib/whatsapp';
import { brl } from '@/lib/dinheiro';
import { BuscaQuadro, casaBusca } from '@/Components/painel/BuscaQuadro';

type Cartao = {
  id: string; codigo: string; canal: Canal; etapa: Etapa; proximoContatoEm: string | null; criadoEm: string; fechadoEm: string | null; motivoPerda: string | null;
  pedidoId: string | null; responsavel: string | null; vitrine: { id: string; titulo: string } | null; nome: string; telefone: string | null; instagram: string | null;
  hoje: boolean; atrasado: boolean; ultimoContatoEm: string | null;
  interesse: { pecas: number; valor: number; primeira: string } | null; nota: string | null; pedido: { codigo: string; total: number; status: string } | null;
};
type Sacola = {
  clienteId: string; nome: string; telefone: string; vendedor: string | null; pecas: number; total: number; paradaEm: string; avisadoEm: string | null; ultimoAcessoEm: string | null;
  itens: { nome: string; tamanho: string; quantidade: number; estoque: number }[];
};
type Extras = {
  interessados: { id: string; nome: string; telefone: string; motivos: string[]; vendedor: { nome: string } | string | null }[];
  sugestoes: { id: string; codigo: string; titulo: string; cliente: string; atencao: Atencao | null }[];
  posVenda: { id: number; tipo: TipoPosVenda; venceEm: string; pedidoId: string; pedido: string | null; cliente: { id: string; nome: string; telefone: string; vendedor: string | null } }[];
};
type Props = Extras & { sacolas: Sacola[]; atendimentos: Cartao[]; vendedores: { id: string; nome: string }[]; vitrines: { id: string; titulo: string }[]; filtros: { vendedor: string | null; canal: string | null; vitrine: string | null }; hoje: string };

type Cor = { fundo: string; texto: string; forte: string };
/** As colunas do quadro, na ordem do que fazer (docs/31). As etapas gravadas no banco continuam as mesmas. */
type Coluna = 'novo' | 'hoje' | 'marcado' | 'pedido' | 'ganho' | 'perdido';
const COLUNAS: Record<Coluna, Cor & { rotulo: string; ajuda: string; vazia: string }> = {
  novo: { rotulo: 'Novos', ajuda: 'Chegaram e ninguém falou ainda. Chame por ordem de chegada; o tempo de espera aparece no cartão.', vazia: 'Ninguém esperando', fundo: '#e7effb', texto: '#1f4f8f', forte: '#2f6fc4' },
  hoje: { rotulo: 'Retornar hoje', ajuda: 'Retornos marcados para hoje e os atrasados (em vermelho, primeiro). Arrastar para cá marca o retorno para hoje.', vazia: 'Nenhum retorno para hoje', fundo: '#fdf1dc', texto: '#8a5300', forte: '#d98a0b' },
  marcado: { rotulo: 'Retorno marcado', ajuda: 'Já conversaram e o retorno ficou para outro dia. No dia, o cartão passa para Retornar hoje. Arrastar para cá pede a data.', vazia: 'Nenhum retorno marcado', fundo: '#efe7f8', texto: '#5a2f8a', forte: '#8250c4' },
  pedido: { rotulo: 'Pedido feito', ajuda: 'A conversa virou pedido, que espera o pagamento ou a confirmação. Muda sozinho quando o pedido é confirmado ou cancelado.', vazia: 'Nenhum pedido em aberto', fundo: '#e1f1f6', texto: '#145a72', forte: '#1f86a8' },
  ganho: { rotulo: 'Vendido', ajuda: 'Viraram venda nos últimos 7 dias. Vem do pedido confirmado.', vazia: 'Nenhuma venda nos últimos 7 dias', fundo: '#e6f0dd', texto: '#3e5a22', forte: '#5e8a35' },
  perdido: { rotulo: 'Perdido', ajuda: 'Não compraram (últimos 7 dias), com o motivo. Arraste para Retornar hoje ou Retorno marcado para retomar.', vazia: 'Nenhum perdido nos últimos 7 dias', fundo: '#fbe5e1', texto: '#8f2a1a', forte: '#c4432c' },
};
const ORDEM: Coluna[] = ['novo', 'hoje', 'marcado', 'pedido', 'ganho', 'perdido'];
/** Colunas que recebem cartão arrastado; Novos é a chegada, Pedido feito e Vendido vêm do pedido. */
const RECEBEM: Coluna[] = ['hoje', 'marcado', 'perdido'];

const colunaDe = (a: Cartao): Coluna => {
  if (a.etapa === 'ganho') return 'ganho';
  if (a.etapa === 'perdido') return 'perdido';
  if (a.etapa === 'novo') return 'novo';
  if (a.etapa === 'aguardando_pagamento' || (a.pedidoId && !a.fechadoEm)) return 'pedido';
  return a.hoje || a.atrasado ? 'hoje' : 'marcado';
};
const podeArrastar = (a: Cartao) => !a.pedidoId && a.etapa !== 'ganho' && a.etapa !== 'aguardando_pagamento';

/** Lembretes do dia: o que não é atendimento, mas pede um contato hoje. */
const LEMBRETES: Cor & { rotulo: string; ajuda: string } = { rotulo: 'Lembretes do dia', ajuda: 'Sacolas paradas na loja há 1 hora ou mais (primeiro: é venda quase feita), pós-venda que venceu, clientes de olho numa peça e condicionais que pedem atenção.', fundo: '#f6efe6', texto: '#6d402a', forte: '#a0663f' };
/** Cada tipo de lembrete com cor, ícone e o que significa, para não confundir os cartões na coluna. */
const TIPOS_LEMBRETE = {
  sacola: { rotulo: 'Sacola aberta', grupo: 'Sacolas abertas', explica: 'Separou peças no site e não finalizou', cor: '#c43c78', Icone: ShoppingBagOutlined },
  posVenda: { rotulo: 'Pós-venda', grupo: 'Pós-venda', explica: 'Contato depois da compra, já vencido', cor: '#a0663f', Icone: HandshakeOutlined },
  olhando: { rotulo: 'De olho na peça', grupo: 'De olho na peça', explica: 'Voltou a ver peças no site', cor: '#8250c4', Icone: VisibilityOutlined },
  condicional: { rotulo: 'Condicional', grupo: 'Condicionais', explica: 'Peças com a cliente que pedem atenção', cor: '#5d7590', Icone: CheckroomOutlined },
};
type TipoLembrete = keyof typeof TIPOS_LEMBRETE;

const somarDias = (dia: string, n: number) => { const d = new Date(`${dia}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const diasEntre = (de: string, ate: string) => Math.round((new Date(`${ate}T12:00:00`).getTime() - new Date(`${de.slice(0, 10)}T12:00:00`).getTime()) / 86_400_000);
const haQuanto = (iso: string) => {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} h` : `${Math.round(h / 24)} d`;
};
const primeiro = (n?: string | null) => (n ?? '').trim().split(/\s+/)[0];
/** Botão de ícone pequeno dos cartões (28 px). */
const icone = { width: 28, height: 28, p: 0, '& svg': { fontSize: 16 } } as const;
const esperando = (iso: string) => {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.round(min / 60);
  return h < 24 ? `${h} h` : `${Math.round(h / 24)} d`;
};

/** A linha de prazo de cada cartão, conforme a coluna. */
function Prazo({ a, coluna, hoje }: { a: Cartao; coluna: Coluna; hoje: string }) {
  if (coluna === 'ganho') return <>Vendido · {formatarData(a.fechadoEm ?? a.criadoEm)}</>;
  if (coluna === 'perdido') return <>{a.motivoPerda ? MOTIVOS_PERDA[a.motivoPerda] ?? a.motivoPerda : 'Perdido'} · {formatarData(a.fechadoEm ?? a.criadoEm)}</>;
  if (coluna === 'pedido') return <>Esperando o pedido</>;
  if (coluna === 'novo') {
    const horas = (Date.now() - new Date(a.criadoEm).getTime()) / 3_600_000;
    return <Box component="span" sx={{ color: horas >= 2 ? 'error.main' : horas >= 0.5 ? 'warning.dark' : undefined, fontWeight: horas >= 0.5 ? 700 : 400 }}>Esperando há {esperando(a.criadoEm)}</Box>;
  }
  if (a.atrasado && a.proximoContatoEm) {
    const d = diasEntre(a.proximoContatoEm, hoje);
    return <Box component="span" sx={{ color: 'error.main', fontWeight: 700 }}>Atrasado {d <= 1 ? '1 dia' : `${d} dias`} · era {formatarData(a.proximoContatoEm)}</Box>;
  }
  if (coluna === 'hoje') return <Box component="span" sx={{ color: 'warning.dark', fontWeight: 700 }}>Retornar hoje</Box>;
  if (!a.proximoContatoEm) return <>Sem data de retorno</>;
  const d = diasEntre(hoje, a.proximoContatoEm);
  return <>Retorno {d === 1 ? 'amanhã' : `em ${d} dias`} · {new Date(a.proximoContatoEm).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })}</>;
}

function CartaoAtendimento({ a, gestor, hoje, aoMover, sobreposto = false }: { a: Cartao; gestor: boolean; hoje: string; aoMover?: (a: Cartao, para: Coluna) => void; sobreposto?: boolean }) {
  const movel = podeArrastar(a);
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: a.id, data: { atendimento: a }, disabled: !movel || sobreposto });
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const coluna = colunaDe(a);
  const cor = COLUNAS[coluna];
  const aberto = !a.fechadoEm;
  return (
    <Box ref={sobreposto ? undefined : setNodeRef} {...(sobreposto ? {} : attributes)}
      sx={{ position: 'relative', bgcolor: 'background.paper', borderRadius: 2, border: 1, borderColor: a.atrasado ? 'error.light' : 'divider', borderLeft: `4px solid ${a.atrasado ? '#c4432c' : cor.forte}`, p: 1.25, pl: 1.5, opacity: isDragging ? 0.35 : coluna === 'ganho' || coluna === 'perdido' ? 0.85 : 1,
        boxShadow: sobreposto ? '0 18px 40px -16px rgba(46,37,32,.5)' : '0 1px 2px rgba(46,37,32,.06)', transform: sobreposto ? 'rotate(2deg)' : undefined, transition: 'box-shadow .2s', '&:hover': { boxShadow: '0 8px 20px -12px rgba(46,37,32,.4)' } }}>
      <Stack direction="row" sx={{ alignItems: 'flex-start', gap: 0.5 }}>
        {movel && !sobreposto && (
          <Box {...listeners} aria-label={`Arrastar ${a.codigo}`} sx={{ cursor: 'grab', color: 'text.disabled', mt: '1px', ml: -0.75, touchAction: 'none', '&:active': { cursor: 'grabbing' } }}><DragIndicator fontSize="small" /></Box>
        )}
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <LinkSimples href={`/painel/atendimento/${a.id}`} sx={{ fontWeight: 700, fontSize: 14, color: 'text.primary', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.nome}</LinkSimples>
          <Typography variant="caption" color="text.secondary" noWrap component="div">{CANAIS[a.canal]}{a.vitrine ? ` · ${a.vitrine.titulo}` : ''} · {a.codigo}{a.ultimoContatoEm && aberto ? ` · falou há ${haQuanto(a.ultimoContatoEm)}` : ''}</Typography>
        </Box>
        {aoMover && !sobreposto && (
          <>
            <IconButton size="small" onClick={e => setMenu(e.currentTarget)} aria-label={`Ações de ${a.codigo}`} sx={{ mt: -0.5, mr: -0.75 }}><MoreVert fontSize="small" /></IconButton>
            <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
              {movel && coluna !== 'hoje' && <MenuItem onClick={() => { setMenu(null); aoMover(a, 'hoje'); }}>Retornar hoje</MenuItem>}
              {movel && <MenuItem onClick={() => { setMenu(null); aoMover(a, 'marcado'); }}>{coluna === 'marcado' ? 'Mudar a data do retorno…' : 'Marcar retorno…'}</MenuItem>}
              {movel && aberto && <MenuItem onClick={() => { setMenu(null); router.post(`/painel/atendimento/${a.id}/adiar`, { dias: 1 }, { preserveScroll: true }); }}>Deixar para amanhã</MenuItem>}
              {movel && coluna !== 'perdido' && <MenuItem onClick={() => { setMenu(null); aoMover(a, 'perdido'); }} sx={{ color: 'error.main' }}>Perdido…</MenuItem>}
              <MenuItem onClick={() => { setMenu(null); router.visit(a.pedidoId ? `/painel/pedidos/${a.pedidoId}` : `/painel/atendimento/${a.id}`); }}>{a.pedidoId ? 'Abrir o pedido' : 'Abrir o atendimento'}</MenuItem>
            </Menu>
          </>
        )}
      </Stack>
      {(a.interesse || (a.pedido && coluna === 'pedido')) && (
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5, mt: 0.5, fontSize: 12, color: 'marca.marrom-900', bgcolor: 'marca.creme', borderRadius: 1, px: 0.75, py: 0.25 }}>
          {a.pedido && coluna === 'pedido'
            ? <><ReceiptLongOutlined sx={{ fontSize: 14, color: COLUNAS.pedido.forte }} /><Box component="span" sx={{ fontWeight: 700 }}>{a.pedido.codigo}</Box><Box component="span" sx={{ ml: 'auto', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{brl(a.pedido.total)}</Box></>
            : a.interesse && <><ShoppingBagOutlined sx={{ fontSize: 14, color: 'secondary.main' }} /><Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.interesse.pecas} {a.interesse.pecas === 1 ? 'peça' : 'peças'} · {a.interesse.primeira}</Box><Box component="span" sx={{ ml: 'auto', flexShrink: 0, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{brl(a.interesse.valor)}</Box></>}
        </Stack>
      )}
      {a.nota && (
        <Stack direction="row" sx={{ gap: 0.5, mt: 0.5, color: 'text.secondary' }}>
          <StickyNote2Outlined sx={{ fontSize: 13, mt: '2px', flexShrink: 0 }} />
          <Typography sx={{ fontSize: 12, fontStyle: 'italic', lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{a.nota}</Typography>
        </Stack>
      )}
      <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75, mt: 0.75, fontSize: 12, color: 'text.secondary' }}>
        {coluna === 'novo' ? <ScheduleOutlined sx={{ fontSize: 14 }} /> : coluna === 'pedido' ? <ReceiptLongOutlined sx={{ fontSize: 14 }} /> : <EventOutlined sx={{ fontSize: 14 }} />}
        <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><Prazo a={a} coluna={coluna} hoje={hoje} /></Box>
        {gestor && a.responsavel && <Pessoa nome={a.responsavel} curto tamanho={20} />}
        {!sobreposto && aberto && coluna === 'pedido' && a.pedidoId && <Tooltip title="Abrir o pedido"><IconButton size="small" href={`/painel/pedidos/${a.pedidoId}`} aria-label={`Pedido de ${a.nome}`} sx={{ ...icone, color: COLUNAS.pedido.forte }}><ReceiptLongOutlined /></IconButton></Tooltip>}
        {!sobreposto && aberto && a.telefone && <Tooltip title="WhatsApp"><IconButton size="small" href={linkWhatsApp(a.telefone, '')} target="_blank" rel="noopener" aria-label={`WhatsApp · ${a.codigo}`} sx={{ ...icone, color: 'whatsapp.main' }}><WhatsApp /></IconButton></Tooltip>}
        {!sobreposto && aberto && !a.telefone && a.instagram && <Tooltip title="Direct do Instagram"><IconButton size="small" href={linkDirect(a.instagram)} target="_blank" rel="noopener" aria-label={`Direct · ${a.codigo}`} sx={icone}><Instagram /></IconButton></Tooltip>}
      </Stack>
    </Box>
  );
}

function CabecaColuna({ rotulo, ajuda, n, cor, recolher, extra }: { rotulo: string; ajuda: string; n: number; cor: Cor; recolher: () => void; extra?: ReactNode }) {
  return (
    <Box sx={{ px: 1.5, pt: 1.25, pb: 0.75 }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
        <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: cor.forte }} />
        <Typography component="h2" sx={{ fontWeight: 700, fontSize: 14, color: cor.texto, flex: 1 }}>{rotulo}</Typography>
        <Box sx={{ minWidth: 24, px: 0.75, height: 22, borderRadius: 99, bgcolor: 'background.paper', color: cor.texto, fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center' }}>{n}</Box>
        <Tooltip title={ajuda}><InfoOutlined sx={{ fontSize: 16, color: cor.texto, opacity: 0.7 }} /></Tooltip>
        <BotaoRecolher rotulo={rotulo} cor={cor.texto} recolher={recolher} />
      </Stack>
      {extra && <Typography sx={{ fontSize: 12, color: cor.texto, fontWeight: 600, mt: 0.25, ml: 2.25 }}>{extra}</Typography>}
    </Box>
  );
}

function ColunaQuadro({ coluna, itens, gestor, hoje, aoMover, alvo }: { coluna: Coluna; itens: Cartao[]; gestor: boolean; hoje: string; aoMover: (a: Cartao, para: Coluna) => void; alvo: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: coluna, disabled: !RECEBEM.includes(coluna) });
  const c = COLUNAS[coluna];
  const { recolhida, abrir, recolher } = useRecolhida(itens.length === 0);
  if (recolhida) return <ColunaFechada id={coluna} rotulo={c.rotulo} n={itens.length} cor={c} abrir={abrir} refAlvo={setNodeRef} alvo={alvo} sobre={isOver} />;
  const atrasados = coluna === 'hoje' ? itens.filter(a => a.atrasado).length : 0;
  return (
    <Box component="section" id={`coluna-${coluna}`} aria-label={c.rotulo} sx={{ flex: '0 0 288px', scrollMarginLeft: 16, display: 'flex', flexDirection: 'column', borderRadius: 3, bgcolor: c.fundo, border: 2, borderColor: isOver ? c.forte : alvo ? `${c.forte}55` : 'transparent', transition: 'border-color .15s' }}>
      <CabecaColuna rotulo={c.rotulo} ajuda={c.ajuda} n={itens.length} cor={c} recolher={recolher} extra={atrasados ? <Box component="span" sx={{ color: 'error.main' }}>{atrasados} {atrasados === 1 ? 'atrasado' : 'atrasados'}</Box> : undefined} />
      <Stack ref={setNodeRef} spacing={1} sx={{ flex: 1, overflowY: 'auto', px: 1, pb: 1.5, minHeight: 80 }}>
        {itens.map(a => <CartaoAtendimento key={a.id} a={a} gestor={gestor} hoje={hoje} aoMover={aoMover} />)}
        {!itens.length && <Typography variant="body2" sx={{ color: c.texto, opacity: 0.6, textAlign: 'center', py: 3 }}>{alvo ? 'Solte aqui' : c.vazia}</Typography>}
      </Stack>
    </Box>
  );
}

function ColunaLembretes({ n, children }: { n: number; children: ReactNode }) {
  const c = LEMBRETES;
  const { recolhida, abrir, recolher } = useRecolhida(n === 0);
  if (recolhida) return <ColunaFechada id="lembretes" rotulo={c.rotulo} n={n} cor={c} abrir={abrir} tracejada />;
  return (
    <Box component="section" id="coluna-lembretes" aria-label={c.rotulo} sx={{ flex: '0 0 288px', scrollMarginLeft: 16, display: 'flex', flexDirection: 'column', borderRadius: 3, bgcolor: c.fundo, border: '2px dashed', borderColor: `${c.forte}55` }}>
      <CabecaColuna rotulo={c.rotulo} ajuda={c.ajuda} n={n} cor={c} recolher={recolher} />
      <Stack spacing={2} sx={{ flex: 1, overflowY: 'auto', px: 1, pb: 1.5, minHeight: 80 }}>
        {n ? children : <Typography variant="body2" sx={{ color: c.texto, opacity: 0.6, textAlign: 'center', py: 3 }}>Nenhum lembrete hoje</Typography>}
      </Stack>
    </Box>
  );
}

/** Grupo de um tipo de lembrete na coluna: título com ícone, cor e quantidade, e os cartões daquele tipo embaixo. */
function GrupoLembrete({ tipo, n, children }: { tipo: TipoLembrete; n: number; children: ReactNode }) {
  if (!n) return null;
  const t = TIPOS_LEMBRETE[tipo];
  return (
    <Box component="section" aria-label={`${t.grupo} (${n})`} data-lembrete-grupo={tipo}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75, px: 0.5, pt: 0.5, pb: 0.75 }}>
        <Box sx={{ width: 22, height: 22, borderRadius: '50%', bgcolor: t.cor, color: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0 }}><t.Icone sx={{ fontSize: 14 }} /></Box>
        <Typography component="h3" sx={{ fontSize: 12, fontWeight: 800, letterSpacing: 0.4, textTransform: 'uppercase', color: t.cor }}>{t.grupo}</Typography>
        <Box sx={{ minWidth: 20, px: 0.5, height: 18, borderRadius: 99, bgcolor: t.cor, color: '#fff', fontSize: 11, fontWeight: 700, display: 'grid', placeItems: 'center' }}>{n}</Box>
        <Box sx={{ flex: 1, height: 2, borderRadius: 1, bgcolor: `${t.cor}33` }} />
      </Stack>
      <Stack spacing={1}>{children}</Stack>
    </Box>
  );
}

function CartaoLembrete({ tipo, titulo, href, linha, acoes, children }: { tipo: TipoLembrete; titulo: string; href: string; linha: ReactNode; acoes?: ReactNode; children?: ReactNode }) {
  const t = TIPOS_LEMBRETE[tipo];
  return (
    <Box data-lembrete={tipo} sx={{ bgcolor: 'background.paper', borderRadius: 2, border: 1, borderColor: `${t.cor}66`, overflow: 'hidden', boxShadow: tipo === 'sacola' ? `0 6px 16px -12px ${t.cor}` : undefined }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75, px: 1.25, py: 0.5, bgcolor: t.cor, color: '#fff' }}>
        <t.Icone sx={{ fontSize: 15, flexShrink: 0 }} />
        <Box component="span" sx={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.4, textTransform: 'uppercase', flexShrink: 0 }}>{t.rotulo}</Box>
        <Box component="span" sx={{ fontSize: 11, opacity: 0.9, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>· {t.explica}</Box>
      </Stack>
      <Box sx={{ p: 1.25, pt: 1 }}>
        <LinkSimples href={href} sx={{ display: 'block', fontWeight: 700, fontSize: 14, color: 'text.primary', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{titulo}</LinkSimples>
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.25 }}>{linha}</Typography>
        {children}
        {acoes && <Box sx={{ mt: 0.75 }}>{acoes}</Box>}
      </Box>
    </Box>
  );
}

/** Ações pequenas dos lembretes: WhatsApp (com a mensagem pronta) e a ficha da cliente. */
function AcoesLembrete({ telefone, mensagem, ficha }: { telefone: string; mensagem: string; ficha: string }) {
  return (
    <Stack direction="row" sx={{ gap: 0.5, alignItems: 'center' }}>
      <Tooltip title="Chamar no WhatsApp com a mensagem pronta" arrow><IconButton size="small" component="a" href={linkWhatsApp(telefone, mensagem)} target="_blank" rel="noopener" data-acao="contato" aria-label="Chamar no WhatsApp" sx={{ ...icone, bgcolor: 'whatsapp.main', color: '#fff', '&:hover': { bgcolor: 'whatsapp.dark' } }}><WhatsApp /></IconButton></Tooltip>
      <Tooltip title="Ficha da cliente" arrow><IconButton size="small" href={ficha} aria-label="Ficha da cliente" sx={{ ...icone, border: 1, borderColor: 'divider' }}><PersonOutlined /></IconButton></Tooltip>
    </Stack>
  );
}

/**
 * Quadro (kanban) do atendimento, na ordem do que fazer: Lembretes do dia (pós-venda, sacolas abertas, clientes de olho
 * numa peça, condicionais), Novos, Retornar hoje (com os atrasados), Retorno marcado, Pedido feito, Vendido e Perdido.
 * Arrastar para Retornar hoje marca o retorno para hoje; para Retorno marcado, pede a data; para Perdido, o motivo.
 * Novos, Pedido feito e Vendido mudam sozinhos. As etapas gravadas no banco continuam as mesmas.
 */
export default function Atendimento({ atendimentos, vendedores, vitrines, filtros, hoje, interessados, sugestoes, posVenda, sacolas: sacolasParadas }: Props) {
  const { usuario, errors, identidade } = usePage().props as ReturnType<typeof usePage>['props'] & { errors: Record<string, string> };
  const gestor = !!usuario?.permissoes.verTudo;
  const nomeVendedor = (v: Extras['interessados'][number]['vendedor']) => (typeof v === 'string' ? v : v?.nome ?? '');
  const [soHoje, setSoHoje] = useState(false);
  const [arrastando, setArrastando] = useState<Cartao | null>(null);
  const [mudando, setMudando] = useState<{ a: Cartao; para: 'marcado' | 'perdido' } | null>(null);
  const [dia, setDia] = useState(somarDias(hoje, 1));
  const [motivo, setMotivo] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }), useSensor(KeyboardSensor));
  const [busca, setBusca] = useState('');
  const visiveis = (soHoje ? atendimentos.filter(a => ['novo', 'hoje'].includes(colunaDe(a))) : atendimentos).filter(a => casaBusca(busca, [a.nome, a.codigo, a.telefone, a.instagram, a.responsavel, a.vitrine?.titulo]));
  const porColuna = Object.fromEntries(ORDEM.map(c => [c, [] as Cartao[]])) as Record<Coluna, Cartao[]>;
  visiveis.forEach(a => porColuna[colunaDe(a)].push(a));
  // Atrasados primeiro em Retornar hoje; Novos por ordem de chegada.
  porColuna.hoje.sort((x, y) => Number(y.atrasado) - Number(x.atrasado) || (x.proximoContatoEm ?? '').localeCompare(y.proximoContatoEm ?? ''));
  porColuna.novo.sort((x, y) => x.criadoEm.localeCompare(y.criadoEm));
  // Sacolas paradas (≥ 1 h) vêm do servidor e são a prioridade; "de olho na peça" é quem voltou a ver uma peça (sem a sacola).
  const lembrete = (x: string) => casaBusca(busca, [x]);
  const comSacolaParada = new Set(sacolasParadas.map(s => s.clienteId));
  const sacolas = sacolasParadas.filter(s => lembrete(s.nome));
  const olhando = interessados.filter(c => !comSacolaParada.has(c.id) && lembrete(c.nome))
    .map(c => ({ ...c, motivos: c.motivos.filter(m => !m.includes('sacola')) })).filter(c => c.motivos.length);
  const posVendaVisivel = posVenda.filter(c => lembrete(c.cliente.nome));
  const condicionais = sugestoes.filter(x => lembrete(x.cliente));
  const lembretes = posVendaVisivel.length + sacolas.length + olhando.length + condicionais.length;
  const naFila = atendimentos.filter(a => ['novo', 'hoje'].includes(colunaDe(a))).length + posVenda.length + sacolasParadas.length + olhando.length + sugestoes.length;

  const mover = (a: Cartao, para: Coluna) => {
    if (colunaDe(a) === para && para !== 'marcado') return;
    if (!RECEBEM.includes(para)) { setAviso(para === 'novo' ? 'Novos é só para quem ainda não foi chamado.' : 'Essa coluna muda sozinha pelo pedido.'); return; }
    if (!podeArrastar(a)) { setAviso('Há um pedido neste atendimento: confirme ou cancele o pedido.'); return; }
    if (para === 'hoje') {
      router.post(`/painel/atendimento/${a.id}/etapa`, { etapa: 'em_conversa', proximoContato: hoje }, { preserveScroll: true, onSuccess: () => setAviso(`${a.nome}: retornar hoje.`) });
      return;
    }
    setDia(somarDias(hoje, 1)); setMotivo(''); setMudando({ a, para: para === 'perdido' ? 'perdido' : 'marcado' });
  };
  const salvar = () => {
    if (!mudando) return;
    const { a, para } = mudando;
    const dados = para === 'perdido' ? { etapa: 'perdido', motivoPerda: motivo } : { etapa: 'em_conversa', proximoContato: dia };
    router.post(`/painel/atendimento/${a.id}/etapa`, dados, { preserveScroll: true, onSuccess: () => { setMudando(null); setAviso(para === 'perdido' ? `${a.nome}: perdido.` : `${a.nome}: retorno em ${formatarData(`${dia}T12:00:00`)}.`); } });
  };
  const aoComecar = (e: DragStartEvent) => setArrastando((e.active.data.current as { atendimento: Cartao }).atendimento);
  const aoSoltar = (e: DragEndEvent) => { setArrastando(null); if (e.over) mover((e.active.data.current as { atendimento: Cartao }).atendimento, e.over.id as Coluna); };
  const erro = errors.erro ?? errors.proximoContato ?? errors.motivoPerda;
  /** Filtros do servidor (responsável, canal, vitrine): mudam o endereço, como no histórico. */
  const filtrar = (m: Partial<Props['filtros']>) => {
    const p = Object.fromEntries(Object.entries({ ...filtros, ...m }).filter(([, v]) => v)) as Record<string, string>;
    router.get('/painel/atendimento', p, { preserveScroll: true });
  };
  const nadaNoQuadro = busca.trim().length >= 2 && visiveis.length === 0 && lembretes === 0;

  return (
    <PainelLayout>
      <Head title="Atendimento" />
      <CabecalhoQuadro titulo="Atendimento"
        ajuda={<>{gestor ? 'Toda a equipe. ' : ''}Da esquerda para a direita, na ordem do que fazer. Arraste para <strong>Retornar hoje</strong>, <strong>Retorno marcado</strong> (escolhe a data) ou <strong>Perdido</strong> (escolhe o motivo), ou use o menu ⋮.</>}
        filtros={<>
          <BuscaQuadro valor={busca} mudar={setBusca} dica="Nome, código, telefone ou @" largura={260} />
          <FiltroHoje ligado={soHoje} quantidade={naFila} aoMudar={setSoHoje} titulo={soHoje ? `Mostrando só o que é para hoje (${naFila}). Toque para ver tudo` : `Só o que é para hoje (${naFila})`} />
          {gestor && vendedores.length > 0 && (
            <FiltroEquipe rotulo="Responsável" semResponsavel valor={filtros.vendedor} pessoas={vendedores} aoMudar={id => filtrar({ vendedor: id })} />
          )}
          <FiltroSimples rotulo="Canal" valor={filtros.canal} aoMudar={v => filtrar({ canal: v })} opcoes={(Object.keys(CANAIS) as Canal[]).map(c => ({ valor: c, rotulo: CANAIS[c] }))} largura={130} />
          {vitrines.length > 0 && <FiltroSimples rotulo="Vitrine" valor={filtros.vitrine} aoMudar={v => filtrar({ vitrine: v })} opcoes={vitrines.map(v => ({ valor: v.id, rotulo: v.titulo }))} largura={150} />}
        </>}
        acoes={<>
          <AcaoIcone titulo="Histórico de atendimento" href="/painel/atendimento/historico" icone={<History fontSize="small" />} />
          <BotaoCriar titulo="Novo atendimento" href="/painel/atendimento/novo" />
        </>}
        pilulas={<PilulasEtapas rotulo="Atendimento por coluna" itens={[
          { chave: 'lembretes', rotulo: LEMBRETES.rotulo, n: lembretes, cor: LEMBRETES, destaque: true },
          ...ORDEM.map(c => ({ chave: c, rotulo: COLUNAS[c].rotulo, n: porColuna[c].length, cor: COLUNAS[c], destaque: c === 'novo' || c === 'hoje' })),
        ]} />} />
      {erro && !mudando && <Alert severity="error" sx={{ mb: 1 }}>{erro}</Alert>}
      {nadaNoQuadro && (
        <Alert severity="info" sx={{ mb: 1, py: 0, alignItems: 'center' }} action={<Button size="small" color="inherit" href={`/painel/atendimento/historico?q=${encodeURIComponent(busca.trim())}`} startIcon={<History />}>Buscar no histórico</Button>}>
          Nada com “{busca.trim()}” no quadro (ele mostra os encerrados só dos últimos 7 dias).
        </Alert>
      )}
      <DndContext id="quadro-atendimento" sensors={sensores} onDragStart={aoComecar} onDragEnd={aoSoltar} onDragCancel={() => setArrastando(null)}>
        <QuadroRolavel rotulo="Quadro de atendimento">
          <ColunaLembretes n={lembretes}>
            <GrupoLembrete tipo="sacola" n={sacolas.length}>
            {sacolas.map(c => (
              <CartaoLembrete key={`b${c.clienteId}`} tipo="sacola" titulo={c.nome} href={`/painel/clientes/${c.clienteId}`}
                linha={<><Box component="span" sx={{ fontWeight: 700, color: 'marca.marrom-950' }}>{c.pecas} {c.pecas === 1 ? 'peça' : 'peças'} · {brl(c.total)}</Box> · parada há {haQuanto(c.paradaEm)}{gestor && c.vendedor ? ` · ${primeiro(c.vendedor)}` : ''}</>}
                acoes={<AcoesLembrete telefone={c.telefone} ficha={`/painel/clientes/${c.clienteId}`}
                  mensagem={`Oi, ${primeiro(c.nome)}! Aqui é a ${primeiro(c.vendedor) || primeiro(usuario?.nome)} da ${identidade.nome} 💛 Vi que você separou ${c.pecas === 1 ? 'uma peça' : `${c.pecas} peças`} na sacola (${c.itens.slice(0, 3).map(i => `${i.nome} ${i.tamanho}`).join(', ')}${c.itens.length > 3 ? '…' : ''}). Quer que eu reserve para você ou te ajude a finalizar?`} />}>
                <Box component="ul" sx={{ listStyle: 'none', m: 0, mt: 0.5, p: 0, fontSize: 12, color: 'marca.marrom-900' }}>
                  {c.itens.slice(0, 3).map((i, k) => (
                    <Box component="li" key={k} sx={{ display: 'flex', gap: 0.5, alignItems: 'baseline' }}>
                      <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.quantidade}× {i.nome}</Box>
                      <Box component="span" sx={{ flexShrink: 0, fontWeight: 700 }}>{i.tamanho}</Box>
                      {i.estoque <= 1 && <Box component="span" sx={{ flexShrink: 0, ml: 'auto', color: 'error.main', fontWeight: 700, fontSize: 11 }}>{i.estoque <= 0 ? 'esgotou' : 'última'}</Box>}
                    </Box>
                  ))}
                  {c.itens.length > 3 && <Box component="li" sx={{ color: 'text.secondary' }}>+{c.itens.length - 3} {c.itens.length - 3 === 1 ? 'peça' : 'peças'}</Box>}
                </Box>
              </CartaoLembrete>
            ))}
            </GrupoLembrete>
            <GrupoLembrete tipo="posVenda" n={posVendaVisivel.length}>
            {posVendaVisivel.map(c => <CartaoLembrete key={`p${c.id}`} tipo="posVenda" titulo={c.cliente.nome} href={`/painel/clientes/${c.cliente.id}`}
              linha={<>{TIPOS_POS_VENDA[c.tipo]} · {c.pedido} · venceu {formatarData(c.venceEm)}{gestor && c.cliente.vendedor ? ` · ${primeiro(c.cliente.vendedor)}` : ''}</>}
              acoes={<BotoesPosVenda compacto id={c.id} clienteId={c.cliente.id} oferta={ehOferta(c.tipo)} url={linkWhatsApp(c.cliente.telefone, textoPosVenda(c.tipo, { nome: c.cliente.nome.split(' ')[0], vendedora: (c.cliente.vendedor ?? '').split(' ')[0], loja: identidade.nome }))} />} />)}
            </GrupoLembrete>
            <GrupoLembrete tipo="olhando" n={olhando.length}>
            {olhando.map(c => (
              <CartaoLembrete key={`i${c.id}`} tipo="olhando" titulo={c.nome} href={`/painel/clientes/${c.id}`}
                linha={<>{c.motivos.join(' · ')}{gestor && nomeVendedor(c.vendedor) ? ` · ${primeiro(nomeVendedor(c.vendedor))}` : ''}</>}
                acoes={<AcoesLembrete telefone={c.telefone} ficha={`/painel/clientes/${c.id}`} mensagem={`Oi, ${primeiro(c.nome)}! Tudo bem? Aqui é da ${identidade.nome} 💛 Vi que você gostou de uma peça nossa. Quer que eu te mande mais fotos ou separe o seu tamanho?`} />} />
            ))}
            </GrupoLembrete>
            <GrupoLembrete tipo="condicional" n={condicionais.length}>
            {condicionais.map(x => <CartaoLembrete key={`s${x.id}`} tipo="condicional" titulo={x.cliente} href={`/painel/condicional/${x.id}`} linha={<>{x.codigo}{x.titulo ? ` · ${x.titulo}` : ''}{x.atencao ? ` · ${ATENCAO[x.atencao]}` : ''}</>} />)}
            </GrupoLembrete>
          </ColunaLembretes>
          {ORDEM.map(c => <ColunaQuadro key={c} coluna={c} itens={porColuna[c]} gestor={gestor} hoje={hoje} aoMover={mover} alvo={!!arrastando && RECEBEM.includes(c) && colunaDe(arrastando) !== c} />)}
        </QuadroRolavel>
        <DragOverlay>{arrastando && <Box sx={{ width: 256 }}><CartaoAtendimento a={arrastando} gestor={gestor} hoje={hoje} sobreposto /></Box>}</DragOverlay>
      </DndContext>

      <Dialog open={!!mudando} onClose={() => setMudando(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{mudando ? `${mudando.a.nome}: ${mudando.para === 'perdido' ? 'perdido' : 'marcar retorno'}` : ''}</DialogTitle>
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
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Quando retomar a conversa? No dia, o cartão passa para Retornar hoje.</Typography>
              <Stack direction="row" useFlexGap sx={{ gap: 1, flexWrap: 'wrap', mb: 2 }}>
                {[[1, 'Amanhã'], [2, 'Em 2 dias'], [3, 'Em 3 dias'], [7, 'Em 1 semana'], [15, 'Em 15 dias']].map(([n, r]) => (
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
