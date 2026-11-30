import { useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { Avatar, Box, Snackbar, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography, MenuItem } from '@mui/material';
import { DragIndicator, InfoOutlined, ViewKanban, ViewList } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { BotaoNovo, CabecalhoPagina, Pessoa } from '@/Components/ui/Basicos';
import { PilulasEtapas } from '@/Components/painel/PilulasEtapas';
import { QuadroRolavel } from '@/Components/painel/QuadroRolavel';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { BotaoEnviarSugestao, BotaoLembrar } from '@/Components/painel/sugestao/Botoes';
import { confirmar as pedirConfirmacao } from '@/lib/confirmar';
import { formatarData } from '@/lib/datas';
import { tempoDesde } from '@/lib/atividade';
import { ATENCAO, mensagemDaSugestao, mensagemLembrete } from '@/lib/sugestoes';
import { linkWhatsApp } from '@/lib/whatsapp';
import type { ResumoSugestao } from './Index';
import { BuscaQuadro, casaBusca } from '@/Components/painel/BuscaQuadro';

type Coluna = 'aEnviar' | 'enviada' | 'vista' | 'respondida' | 'convertida' | 'encerrada';
type Props = { lista: ResumoSugestao[]; vendedores: { id: string; name: string }[]; filtros: { vendedor: string | null } };

const COLUNAS: Record<Coluna, { rotulo: string; ajuda: string; fundo: string; texto: string; forte: string }> = {
  aEnviar: { rotulo: 'Para enviar', ajuda: 'Montado e ainda não mandado: envie o link pelo WhatsApp.', fundo: '#fdf1dc', texto: '#8a5300', forte: '#d98a0b' },
  enviada: { rotulo: 'Enviado', ajuda: 'Link mandado, a cliente ainda não abriu. Depois de 2 dias, lembre.', fundo: '#e7effb', texto: '#1f4f8f', forte: '#2f6fc4' },
  vista: { rotulo: 'Visto', ajuda: 'Ela abriu e ainda não respondeu: bom momento para chamar.', fundo: '#e3f1f6', texto: '#145a72', forte: '#1f86a8' },
  respondida: { rotulo: 'Respondeu', ajuda: 'Marcou as peças e está pensando: ajude a decidir.', fundo: '#efe7f8', texto: '#5a2f8a', forte: '#8250c4' },
  convertida: { rotulo: 'Virou pedido', ajuda: 'Ela devolveu como pedido (últimos 15 dias).', fundo: '#e6f0dd', texto: '#3e5a22', forte: '#5e8a35' },
  encerrada: { rotulo: 'Encerrado', ajuda: 'Vencidos e cancelados (últimos 15 dias). Arraste um vencido para Enviado para renovar.', fundo: '#f1ece6', texto: '#6b6058', forte: '#9a8f86' },
};
const ORDEM: Coluna[] = ['aEnviar', 'enviada', 'vista', 'respondida', 'convertida', 'encerrada'];
const colunaDe = (s: ResumoSugestao): Coluna => (s.situacao === 'vencida' || s.situacao === 'cancelada' ? 'encerrada' : s.situacao);
const aberto = (s: ResumoSugestao) => ['aEnviar', 'enviada', 'vista', 'respondida'].includes(s.situacao);

function Cartao({ s, gestor, loja, sobreposto = false }: { s: ResumoSugestao; gestor: boolean; loja: string; sobreposto?: boolean }) {
  const movel = aberto(s) || s.situacao === 'vencida';
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: s.id, data: { s }, disabled: !movel || sobreposto });
  const c = COLUNAS[colunaDe(s)];
  const acao = !s.cliente || !aberto(s) || sobreposto ? null : s.situacao === 'aEnviar'
    ? <BotaoEnviarSugestao pequeno id={s.id} enviada={false} url={linkWhatsApp(s.cliente.telefone, mensagemDaSugestao({ nomeCliente: s.cliente.nome, nomeVendedor: s.vendedor ?? '', loja, titulo: s.titulo, mensagem: s.mensagem, link: s.link, pecas: s.pecas ?? 0, validaAte: new Date(s.validaAte), temOferta: false, cupom: s.cupomCodigo }))} />
    : <BotaoLembrar pequeno id={s.id} lembretes={s.lembretes} url={linkWhatsApp(s.cliente.telefone, mensagemLembrete({ nomeCliente: s.cliente.nome, nomeVendedor: s.vendedor ?? '', situacao: s.situacao, link: s.link, validaAte: new Date(s.validaAte), temOferta: false }))} />;
  return (
    <Box ref={sobreposto ? undefined : setNodeRef} {...(sobreposto ? {} : attributes)}
      sx={{ bgcolor: 'background.paper', borderRadius: 2, border: 1, borderColor: s.atencao ? 'warning.main' : 'divider', borderLeft: `4px solid ${c.forte}`, p: 1.5, pl: 1.75, opacity: isDragging ? 0.35 : 1,
        boxShadow: sobreposto ? '0 18px 40px -16px rgba(46,37,32,.5)' : '0 1px 2px rgba(46,37,32,.06)', transform: sobreposto ? 'rotate(2deg)' : undefined }}>
      <Stack direction="row" sx={{ gap: 0.75, alignItems: 'flex-start' }}>
        {movel && !sobreposto && <Box {...listeners} aria-label={`Arrastar ${s.codigo}`} sx={{ cursor: 'grab', color: 'text.disabled', ml: -0.75, touchAction: 'none' }}><DragIndicator fontSize="small" /></Box>}
        <Avatar sx={{ width: 30, height: 30, fontSize: 13, fontWeight: 700, bgcolor: c.fundo, color: c.texto }}>{s.cliente?.nome.trim()[0]?.toUpperCase()}</Avatar>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <LinkSimples href={`/painel/condicional/${s.id}`} sx={{ fontWeight: 700, fontSize: 14, display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.cliente?.nome}</LinkSimples>
          <Typography variant="caption" color="text.secondary" noWrap component="div">{s.codigo} · {s.titulo}</Typography>
        </Box>
      </Stack>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.75, display: 'flex', gap: 0.75, flexWrap: 'wrap', alignItems: 'center' }}>
        <span>{s.pecas} {s.pecas === 1 ? 'peça' : 'peças'}</span>
        {(s.quero ?? 0) + (s.talvez ?? 0) > 0 && <Box component="span" sx={{ color: 'success.dark', fontWeight: 700 }}>· quer {s.quero}{s.talvez ? `, talvez ${s.talvez}` : ''}</Box>}
        {s.vistaEm && <span>· visto {tempoDesde(s.vistaEm)}</span>}
        {aberto(s) && <span>· até {formatarData(s.validaAte)}</span>}
        {gestor && s.vendedor && <span>· <Pessoa nome={s.vendedor} curto tamanho={16} /></span>}
      </Typography>
      {s.atencao && <Typography variant="caption" component="div" sx={{ color: 'warning.dark', fontWeight: 600, mt: 0.5 }}>{ATENCAO[s.atencao]}</Typography>}
      {acao && <Box sx={{ mt: 1 }}>{acao}</Box>}
    </Box>
  );
}

function ColunaQuadro({ chave, itens, gestor, loja, alvo }: { chave: Coluna; itens: ResumoSugestao[]; gestor: boolean; loja: string; alvo: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: chave });
  const c = COLUNAS[chave];
  return (
    <Box component="section" id={`coluna-${chave}`} aria-label={c.rotulo} sx={{ flex: '0 0 290px', scrollMarginLeft: 16, display: 'flex', flexDirection: 'column', borderRadius: 3, bgcolor: c.fundo, border: 2, borderColor: isOver ? c.forte : alvo ? `${c.forte}55` : 'transparent' }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, px: 1.5, pt: 1.5, pb: 1 }}>
        <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: c.forte }} />
        <Typography component="h2" sx={{ fontWeight: 700, fontSize: 14, color: c.texto, flex: 1 }}>{c.rotulo}</Typography>
        <Box sx={{ minWidth: 24, px: 0.75, height: 22, borderRadius: 99, bgcolor: 'background.paper', color: c.texto, fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center' }}>{itens.length}</Box>
        <Tooltip title={c.ajuda}><InfoOutlined sx={{ fontSize: 16, color: c.texto, opacity: 0.7 }} /></Tooltip>
      </Stack>
      <Stack ref={setNodeRef} spacing={1} sx={{ flex: 1, overflowY: 'auto', px: 1, pb: 1.5, minHeight: 80 }}>
        {itens.map(s => <Cartao key={s.id} s={s} gestor={gestor} loja={loja} />)}
        {!itens.length && <Typography variant="body2" sx={{ color: c.texto, opacity: 0.6, textAlign: 'center', py: 3 }}>{alvo ? 'Solte aqui' : 'Nenhum'}</Typography>}
      </Stack>
    </Box>
  );
}

/**
 * Quadro (kanban) do Condicional: uma coluna por situação. Quase tudo muda sozinho, pelo que a cliente faz no link;
 * arrastar serve para cancelar (Encerrado) e renovar um vencido (Enviado). Cada cartão tem o botão de enviar ou lembrar.
 */
export default function QuadroCondicional({ lista, vendedores, filtros }: Props) {
  const { usuario, identidade } = usePage().props;
  const gestor = usuario?.papel === 'gestor';
  const [arrastando, setArrastando] = useState<ResumoSugestao | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }), useSensor(KeyboardSensor));
  const porColuna = Object.fromEntries(ORDEM.map(c => [c, [] as ResumoSugestao[]])) as Record<Coluna, ResumoSugestao[]>;
  lista.filter(s => casaBusca(busca, [s.cliente?.nome, s.cliente?.telefone, s.codigo, s.titulo, s.vendedor])).forEach(s => porColuna[colunaDe(s)].push(s));
  const destinos = (s: ResumoSugestao): Coluna[] => (aberto(s) ? ['encerrada'] : s.situacao === 'vencida' ? ['enviada'] : []);

  const mover = async (s: ResumoSugestao, para: Coluna) => {
    if (para === colunaDe(s)) return;
    if (!destinos(s).includes(para)) {
      setAviso(para === 'encerrada' ? 'Este já está encerrado.' : s.situacao === 'vencida' ? 'Para reabrir um vencido, arraste para Enviado.' : 'Essa coluna muda sozinha conforme a cliente abre e responde o link.');
      return;
    }
    if (para === 'encerrada') {
      if (!(await pedirConfirmacao({ titulo: `Cancelar ${s.codigo}?`, texto: `${s.cliente?.nome ?? ''}: o link deixa de aceitar respostas.`, acao: 'Cancelar condicional', perigo: true }))) return;
      router.post(`/painel/condicional/${s.id}/cancelar`, {}, { preserveScroll: true, onSuccess: () => setAviso(`${s.codigo} cancelado.`) });
      return;
    }
    if (!(await pedirConfirmacao({ titulo: `Renovar ${s.codigo}?`, texto: 'O link volta a valer por mais 7 dias. Depois, mande um lembrete para a cliente.', acao: 'Renovar por 7 dias' }))) return;
    router.post(`/painel/condicional/${s.id}/renovar`, { dias: 7 }, { preserveScroll: true, onSuccess: () => setAviso(`${s.codigo} renovado por 7 dias.`) });
  };
  const aoComecar = (e: DragStartEvent) => setArrastando((e.active.data.current as { s: ResumoSugestao }).s);
  const aoSoltar = (e: DragEndEvent) => { setArrastando(null); if (e.over) mover((e.active.data.current as { s: ResumoSugestao }).s, e.over.id as Coluna); };

  return (
    <PainelLayout>
      <Head title="Condicional" />
      <CabecalhoPagina sobre="Vendas" titulo="Condicional" acoes={<>
        <ToggleButtonGroup exclusive size="small" value="quadro" aria-label="Modo de ver os condicionais">
          <ToggleButton value="lista" onClick={() => router.visit('/painel/condicional')} aria-label="Lista"><ViewList fontSize="small" sx={{ mr: 0.5 }} />Lista</ToggleButton>
          <ToggleButton value="quadro" aria-label="Quadro"><ViewKanban fontSize="small" sx={{ mr: 0.5 }} />Quadro</ToggleButton>
        </ToggleButtonGroup>
        <BotaoNovo href="/painel/condicional/nova">Novo condicional</BotaoNovo>
      </>} />
      <Box sx={{ mb: 1.5 }}><BuscaQuadro valor={busca} mudar={setBusca} dica="Buscar cliente, código ou título" /></Box>
      <PilulasEtapas rotulo="Condicionais por situação" itens={ORDEM.map(c => ({ chave: c, rotulo: COLUNAS[c].rotulo, n: porColuna[c].length, cor: COLUNAS[c], destaque: c === 'aEnviar' || c === 'respondida' }))} />
      {gestor && vendedores.length > 0 && (
        <TextField select size="small" label="Vendedor" value={filtros.vendedor ?? ''} onChange={e => router.get('/painel/condicional/quadro', e.target.value ? { vendedor: e.target.value } : {}, { preserveScroll: true })}
          slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }} sx={{ mb: 2, width: 240 }}>
          <MenuItem value="">Toda a equipe</MenuItem>
          {vendedores.map(v => <MenuItem key={v.id} value={v.id}><Pessoa nome={v.name} id={v.id} /></MenuItem>)}
        </TextField>
      )}
      <DndContext id="quadro-condicional" sensors={sensores} onDragStart={aoComecar} onDragEnd={aoSoltar} onDragCancel={() => setArrastando(null)}>
        <QuadroRolavel rotulo="Quadro do Condicional">
          {ORDEM.map(c => <ColunaQuadro key={c} chave={c} itens={porColuna[c]} gestor={gestor} loja={identidade.nome} alvo={!!arrastando && destinos(arrastando).includes(c)} />)}
        </QuadroRolavel>
        <DragOverlay>{arrastando && <Box sx={{ width: 274 }}><Cartao s={arrastando} gestor={gestor} loja={identidade.nome} sobreposto /></Box>}</DragOverlay>
      </DndContext>
      <Snackbar open={!!aviso} autoHideDuration={4000} onClose={() => setAviso(null)} message={aviso} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </PainelLayout>
  );
}
