import { useState, type ReactNode } from 'react';
import { Head, router, usePage, usePoll } from '@inertiajs/react';
import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, pointerWithin, rectIntersection, useSensor, useSensors, type CollisionDetection, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Card, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { ExpandMore, HourglassEmpty, LinkOff, PersonOffOutlined, PhoneAndroid, PhonelinkErase, SupervisorAccount, WarningAmber, WhatsApp } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { AvatarEquipe, BotaoNovo, CabecalhoPagina, Pessoa as PessoaEquipe, Vazio } from '@/Components/ui/Basicos';
import { Dialogo } from '@/Components/ui/Dialogo';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { Alca, Solta } from '@/Components/painel/numeros/Arrastar';
import { CartaoNumero, esperaDe } from '@/Components/painel/numeros/CartaoNumero';
import { LerQr } from '@/Components/painel/numeros/ConexaoWhatsApp';
import { FormNumero } from '@/Components/painel/numeros/FormNumero';
import type { Acoes, Numero, Pendencia, Pessoa, Vinculo } from '@/Components/painel/numeros/tipos';
import { tempoDesde } from '@/lib/atividade';
import { CORES_NUMERO, type CorNumero } from '@/lib/cor-numero';
import { confirmar } from '@/lib/confirmar';
import { getJson } from '@/lib/http';
import { rotuloPapel } from '@/lib/papeis';
import { plural } from '@/lib/pedido';
import { formatarTelefone } from '@/lib/telefone';

type Impacto = { conversas: number; clientes: number; pendentes: number; principal: boolean; ficaSemNumero: boolean; podeTransferir: boolean; vendedoras: { id: string; name: string }[] };
type Props = { temMotor: boolean; numeros: Numero[]; equipe: Pessoa[]; pendencias: Pendencia[] };

/** Vale o cartão que está embaixo do ponteiro; pelo teclado, o que a pessoa arrastada mais cobre. */
const ondeSolta: CollisionDetection = x => (x.pointerCoordinates ? pointerWithin(x) : rectIntersection(x));

const PERGUNTA_STATUS = {
  pausado: 'As clientes de quem o usa como principal falarão com outro número dela ou com o padrão.',
  desativado: 'Todas as pessoas saem dele, o painel se desconecta e ficam as pendências de desconectar os aparelhos.',
} as const;

/** Um número do resumo, no alto da página. */
function Resumo({ icone, rotulo, valor, detalhe, alerta = false }: { icone: ReactNode; rotulo: string; valor: ReactNode; detalhe: string; alerta?: boolean }) {
  return (
    <Card variant="outlined" sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: 1.6, display: 'flex', alignItems: 'center', gap: 1.75, minWidth: 0 }}>
      <Box aria-hidden sx={{ width: 46, height: 46, borderRadius: 1.4, flexShrink: 0, display: { xs: 'none', sm: 'grid' }, placeItems: 'center', bgcolor: alerta ? '#fdeccb' : 'marca.bege', color: alerta ? '#8a5a00' : 'secondary.main' }}>{icone}</Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>{rotulo}</Typography>
        <Typography sx={{ fontSize: 25, fontWeight: 800, lineHeight: 1.2 }}>{valor}</Typography>
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{detalhe}</Typography>
      </Box>
    </Card>
  );
}

/** Uma linha de "Precisa de atenção". */
function Atencao({ icone, acao, children }: { icone: ReactNode; acao?: ReactNode; children: ReactNode }) {
  return (
    <Stack direction="row" role="status" sx={{ alignItems: 'center', gap: 1.5, px: 2, py: 1.25, borderTop: 1, borderColor: 'divider', fontSize: 14, flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
      <Box aria-hidden sx={{ color: '#8a5a00', display: 'flex', '& svg': { fontSize: 20 } }}>{icone}</Box>
      <Box sx={{ flex: 1, minWidth: 180 }}>{children}</Box>
      {acao}
    </Stack>
  );
}

/**
 * Números de WhatsApp da loja (D-31, docs/33): a conexão de cada um, quem espera resposta, os supervisores e a equipe.
 * As pessoas entram, saem e trocam de número arrastando ou pelos menus.
 */
export default function Numeros({ temMotor, numeros, equipe, pendencias }: Props) {
  const { flash, errors, usuario } = usePage().props as unknown as { flash: { sucesso: string | null }; errors: Record<string, string>; usuario: { id: string } };
  const [erro, setErro] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [novo, setNovo] = useState(false);
  const [conectar, setConectar] = useState<Numero | null>(null);
  const [perguntaMover, setPerguntaMover] = useState<{ origem: Numero; destino: Numero; vinculo: Vinculo } | null>(null);
  const [remover, setRemover] = useState<{ numero: Numero; vinculo: Vinculo; impacto: Impacto | null } | null>(null);
  const [transferir, setTransferir] = useState('');
  const [motivo, setMotivo] = useState('');
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor));
  // A conexão e quem espera mudam sozinhas: a página acompanha sem recarregar.
  usePoll(20_000, { only: ['numeros', 'pendencias'] });

  const postar = (url: string, dados: Record<string, unknown> = {}) => { setErro(null); router.post(url, dados as never, { preserveScroll: true }); };
  const ligar = (n: Numero, usuarioId: string) => {
    if (n.vinculos.some(v => v.usuarioId === usuarioId)) return setErro(`${equipe.find(p => p.id === usuarioId)?.nome ?? 'Esta pessoa'} já está em ${n.apelido}.`);
    postar(`/painel/numeros/${n.id}/ligar`, { usuarioId });
  };
  const pedirRemocao = (numero: Numero, vinculo: Vinculo) => {
    setRemover({ numero, vinculo, impacto: null }); setTransferir(''); setMotivo('');
    getJson<Impacto>(`/painel/numeros/${numero.id}/impacto?usuarioId=${vinculo.usuarioId}`).then(impacto => setRemover(a => (a ? { ...a, impacto } : a)))
      .catch(() => { setRemover(null); setErro('Sem conexão. Confira a internet e tente de novo.'); });
  };
  const acoes: Acoes = {
    ligar, remover: pedirRemocao, conectar: setConectar, mover: (origem, destino, vinculo) => setPerguntaMover({ origem, destino, vinculo }),
    supervisor: (v, supervisor) => postar(`/painel/numeros/vinculos/${v.id}/supervisor`, { supervisor }),
    principal: (n, v) => postar(`/painel/numeros/${n.id}/principal`, { usuarioId: v.usuarioId }),
    aparelho: v => postar(`/painel/numeros/vinculos/${v.id}/conexao`, { estado: 'conectado' }),
    padrao: n => postar(`/painel/numeros/${n.id}/padrao`),
    status: async (n, status) => {
      if (status === 'ativo' || await confirmar({ titulo: `${status === 'pausado' ? 'Pausar' : 'Desativar'} ${n.apelido}?`, texto: PERGUNTA_STATUS[status], acao: status === 'pausado' ? 'Pausar' : 'Desativar', perigo: status === 'desativado' })) postar(`/painel/numeros/${n.id}/status`, { status });
    },
  };
  const aoSoltar = ({ active, over }: DragEndEvent) => {
    setArrastando(null);
    if (!over) return;
    const [tipo, a, b] = String(active.id).split(':');
    const alvo = numeros.find(n => `numero:${n.id}` === String(over.id));
    if (tipo === 'pessoa') { if (alvo) ligar(alvo, a); return; }
    const origem = numeros.find(n => n.id === Number(a));
    const vinculo = origem?.vinculos.find(v => v.usuarioId === b);
    if (!origem || !vinculo) return;
    if (over.id === 'equipe') return pedirRemocao(origem, vinculo);
    if (!alvo || alvo.id === origem.id) return;
    if (alvo.vinculos.some(v => v.usuarioId === vinculo.usuarioId)) return setErro(`${vinculo.nome} já está em ${alvo.apelido}.`);
    setPerguntaMover({ origem, destino: alvo, vinculo });
  };
  const aoComecar = ({ active }: DragStartEvent) => setArrastando((active.data.current as { nome: string } | undefined)?.nome ?? null);

  // O padrão, os que estão no painel, os que nunca foram conectados e, por fim, os pausados.
  const ordem = (n: Numero) => (n.status === 'pausado' ? 3 : n.padrao ? 0 : n.whatsapp ? 1 : 2);
  const emUso = numeros.filter(n => n.status !== 'desativado').sort((a, b) => ordem(a) - ordem(b));
  const ativos = emUso.filter(n => n.status === 'ativo');
  const corLivre = (Object.keys(CORES_NUMERO) as CorNumero[]).find(x => !emUso.some(n => n.cor === x));
  const desativados = numeros.filter(n => n.status === 'desativado');
  const noAr = emUso.filter(n => n.whatsapp && n.whatsapp.situacao !== 'desconectado');
  const caidos = ativos.filter(n => n.whatsapp?.situacao === 'desconectado');
  const semSupervisor = ativos.filter(n => n.whatsapp && !n.vinculos.some(v => v.supervisor));
  const semNumero = equipe.filter(p => p.semNumero);
  const soma = (campo: 'esperando' | 'semResponsavel') => emUso.reduce((t, n) => t + (n.whatsapp?.[campo] ?? 0), 0);
  const esperando = soma('esperando'), semDono = soma('semResponsavel');
  const maisAntiga = emUso.map(n => n.whatsapp?.esperaMaisAntiga).filter((x): x is string => !!x).sort()[0] ?? null;

  return (
    <PainelLayout>
      <Head title="Números de WhatsApp" />
      <CabecalhoPagina sobre="Equipe" titulo="Números de WhatsApp" acoes={<BotaoNovo onClick={() => setNovo(true)}>Novo número</BotaoNovo>}>
        Cada pessoa vê, no WhatsApp do painel, só os números a que está ligada. O supervisor vê todas as conversas do número; os outros, as suas.
      </CabecalhoPagina>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(4, 1fr)' }, gap: 1.5, mb: 2 }}>
        <Resumo icone={<PhoneAndroid />} rotulo="Números ativos" valor={ativos.length} detalhe={emUso.length > ativos.length ? plural(emUso.length - ativos.length, 'pausado', 'pausados') : 'Nenhum pausado'} />
        <Resumo icone={<WhatsApp />} rotulo="Conectados ao painel" valor={<>{noAr.length}<Box component="span" sx={{ fontSize: 16, fontWeight: 600, color: 'text.secondary' }}> de {emUso.length}</Box></>} detalhe={!temMotor ? 'Serviço não instalado' : caidos.length ? plural(caidos.length, 'desconectado', 'desconectados') : noAr.length ? 'Recebendo mensagens' : 'Conecte pelo QR code'} alerta={caidos.length > 0} />
        <Resumo icone={<HourglassEmpty />} rotulo="Esperando resposta" valor={esperando} detalhe={esperaDe(maisAntiga)} alerta={esperando > 0} />
        <Resumo icone={<SupervisorAccount />} rotulo="Sem responsável" valor={semDono} detalhe={semDono ? 'A supervisão decide quem atende' : 'Todas têm quem atenda'} alerta={semDono > 0} />
      </Box>

      <Stack sx={{ gap: 1.5, mb: 2, '&:empty': { display: 'none' } }}>
        {(erro || errors.erro) && <Alert severity="error" onClose={erro ? () => setErro(null) : undefined}>{erro ?? errors.erro}</Alert>}
        {flash.sucesso && <Alert severity="info">{flash.sucesso}</Alert>}
        {pendencias.length + caidos.length + semSupervisor.length + semNumero.length > 0 && (
          <Card component="section" aria-label="Precisa de atenção" variant="outlined" sx={{ borderRadius: 1.6, borderLeft: 4, borderLeftColor: '#e2a336' }}>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 1, px: 2, py: 1.25 }}><WarningAmber sx={{ color: '#b26a00' }} /><Typography component="h2" sx={{ fontWeight: 700 }}>Precisa de atenção</Typography></Stack>
            {caidos.map(n => <Atencao key={`c${n.id}`} icone={<LinkOff />} acao={<Button size="small" onClick={() => setConectar(n)}>Conectar</Button>}><strong>{n.apelido}</strong> está desconectado: as mensagens não chegam ao painel.</Atencao>)}
            {semSupervisor.map(n => <Atencao key={`s${n.id}`} icone={<SupervisorAccount />}><strong>{n.apelido}</strong> não tem supervisor: ninguém vê os contatos novos. Marque uma pessoa no cartão dele.</Atencao>)}
            {pendencias.map(p => (
              <Atencao key={p.id} icone={<PhonelinkErase />} acao={<Button size="small" onClick={() => postar(`/painel/numeros/vinculos/${p.id}/conexao`, { estado: 'desconectado' })}>Já desconectei</Button>}>
                <strong>Desconectar {p.nome}</strong> do número {p.numero}, {formatarTelefone(p.telefone)}, em Aparelhos conectados no WhatsApp. Saiu {tempoDesde(p.desde)}.
              </Atencao>
            ))}
            {semNumero.length > 0 && <Atencao icone={<PersonOffOutlined />}><strong>{semNumero.map(p => p.nome.split(' ')[0]).join(', ')}</strong> {semNumero.length === 1 ? 'está' : 'estão'} sem número em uso: as clientes falam com o número padrão da loja.</Atencao>}
          </Card>
        )}
      </Stack>

      <DndContext id="quadro-numeros" sensors={sensores} collisionDetection={ondeSolta} onDragStart={aoComecar} onDragEnd={aoSoltar} onDragCancel={() => setArrastando(null)}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: '16.5rem minmax(0, 1fr)' }, gap: 2, alignItems: 'start' }}>
          {!emUso.length ? <Box sx={{ order: { lg: 2 } }}><Vazio>Nenhum número cadastrado. Comece por <strong>Novo número</strong>.</Vazio></Box> : (
            <Box sx={{ order: { lg: 2 }, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))', gap: 2 }}>
              {emUso.map(n => <CartaoNumero key={n.id} numero={n} numeros={emUso} equipe={equipe} eu={usuario.id} temMotor={temMotor} acoes={acoes} />)}
            </Box>
          )}
          <Solta id="equipe" rotulo="Equipe" sx={{ order: { lg: 1 }, position: { lg: 'sticky' }, top: 88 }}>
            <Box sx={{ p: 2, pb: 1.25 }}><Typography component="h2" variant="h6">Equipe</Typography><Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>Arraste para um número. Solte aqui para tirar a pessoa dele.</Typography></Box>
            {equipe.map(p => {
              const dela = emUso.filter(n => n.vinculos.some(v => v.usuarioId === p.id));
              return (
                <Box key={p.id} sx={{ px: 1.25, py: 1, borderTop: 1, borderColor: 'divider', display: 'flex' }}>
                  <Alca id={`pessoa:${p.id}`} rotulo={`Arrastar ${p.nome}`} nome={p.nome}>
                    <AvatarEquipe nome={p.nome} id={p.id} tamanho={34} />
                    <Box sx={{ minWidth: 0, ml: 0.75 }}>
                      <Typography noWrap sx={{ fontWeight: 600, fontSize: 14 }}>{p.nome}</Typography>
                      <Typography noWrap sx={{ fontSize: 12, color: 'text.secondary' }}>{rotuloPapel(p.papel)}{p.papel !== 'gestor' && ` · ${plural(p.clientes, 'cliente', 'clientes')}`}</Typography>
                      <Typography noWrap title={dela.map(n => n.apelido).join(', ')} sx={{ fontSize: 12, fontWeight: 600, color: dela.length ? 'whatsapp.dark' : '#8a5a00' }}>{dela.length ? dela.map(n => n.apelido).join(', ') : 'Em nenhum número'}</Typography>
                    </Box>
                  </Alca>
                </Box>
              );
            })}
          </Solta>
        </Box>
        <DragOverlay>{arrastando && <Stack direction="row" sx={{ alignItems: 'center', gap: 1, bgcolor: 'marca.marrom-950', color: 'marca.creme', fontSize: 14, fontWeight: 600, pl: 1, pr: 2, py: 0.75, boxShadow: 6, width: 'max-content', borderRadius: 9 }}><AvatarEquipe nome={arrastando} tamanho={26} />{arrastando}</Stack>}</DragOverlay>
      </DndContext>

      {desativados.length > 0 && (
        <Accordion disableGutters elevation={0} sx={{ mt: 2, bgcolor: 'transparent', '&:before': { display: 'none' } }}>
          <AccordionSummary expandIcon={<ExpandMore />} sx={{ px: 0, justifyContent: 'flex-start', '& .MuiAccordionSummary-content': { flexGrow: 0, mr: 1 } }}><Typography variant="body2" color="text.secondary">{plural(desativados.length, 'número desativado', 'números desativados')}</Typography></AccordionSummary>
          <AccordionDetails sx={{ px: 0 }}>{desativados.map(n => <Box key={n.id} sx={{ fontSize: 14, py: 0.25 }}><LinkSimples href={`/painel/numeros/${n.id}`} sx={{ textDecoration: 'underline' }}>{n.apelido}</LinkSimples> <Box component="span" sx={{ color: 'text.secondary' }}>{formatarTelefone(n.telefone)}</Box></Box>)}</AccordionDetails>
        </Accordion>
      )}

      <Dialogo titulo="Cadastrar número" aberto={novo} fechar={() => setNovo(false)}><FormNumero sugerida={corLivre} aoConcluir={() => setNovo(false)} /></Dialogo>
      {conectar && <LerQr numero={conectar} fechar={conectou => { setConectar(null); if (conectou) router.reload(); }} />}
      {perguntaMover && (
        <Dialogo titulo={`${perguntaMover.vinculo.nome} em ${perguntaMover.destino.apelido}`} aberto fechar={() => setPerguntaMover(null)}>
          <Typography variant="body2" color="text.secondary">Mover tira a pessoa de {perguntaMover.origem.apelido}. Adicionar deixa a pessoa nos dois. No número novo ela entra sem ser supervisora.</Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 2 }}>
            <Button variant="contained" onClick={() => { const { origem, destino, vinculo } = perguntaMover; setPerguntaMover(null); postar(`/painel/numeros/${origem.id}/mover`, { usuarioId: vinculo.usuarioId, destinoId: destino.id }); }}>Mover</Button>
            <Button variant="outlined" onClick={() => { const { destino, vinculo } = perguntaMover; setPerguntaMover(null); ligar(destino, vinculo.usuarioId); }}>Adicionar</Button>
            <Button onClick={() => setPerguntaMover(null)}>Voltar</Button>
          </Stack>
        </Dialogo>
      )}
      {remover && (
        <Dialogo titulo={`Tirar ${remover.vinculo.nome} de ${remover.numero.apelido}?`} aberto fechar={() => setRemover(null)}>
          {!remover.impacto ? <Typography variant="body2" color="text.secondary">Conferindo o que muda…</Typography> : (
            <Stack spacing={2}>
              <Box component="ul" sx={{ m: 0, pl: 2.5, fontSize: 14, display: 'grid', gap: 0.5 }}>
                {remover.impacto.conversas > 0 && <li>{plural(remover.impacto.conversas, 'conversa dela fica', 'conversas dela ficam')} sem responsável, com a supervisão do número.</li>}
                {remover.impacto.principal && <li>Este é o número principal desta pessoa.</li>}
                {remover.impacto.ficaSemNumero && <li>As clientes desta pessoa passam a falar com o <strong>número padrão</strong> da loja.</li>}
                {remover.impacto.podeTransferir && <li>Na carteira: {plural(remover.impacto.clientes, 'cliente', 'clientes')} e {plural(remover.impacto.pendentes, 'pedido em aberto', 'pedidos em aberto')}. Tirar do número não muda a carteira.</li>}
                {remover.vinculo.conexao === 'conectado' && <li><strong>O aparelho continua conectado</strong> até você desconectar no WhatsApp. Fica uma pendência no topo desta página.</li>}
              </Box>
              {remover.impacto.podeTransferir && (
                <TextField select label="Carteira" value={transferir} onChange={e => setTransferir(e.target.value)} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
                  <MenuItem value="">Manter com {remover.vinculo.nome.split(' ')[0]}</MenuItem>
                  {remover.impacto.vendedoras.map(v => <MenuItem key={v.id} value={v.id} sx={{ gap: 0.75 }}>Transferir para <PessoaEquipe nome={v.name} id={v.id} /></MenuItem>)}
                </TextField>
              )}
              <TextField label="Motivo (opcional)" value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Férias, troca de função…" slotProps={{ htmlInput: { maxLength: 200 } }} />
              <Stack direction="row" spacing={1}>
                <Button variant="contained" color="error" onClick={() => { const { numero, vinculo } = remover; setRemover(null); postar(`/painel/numeros/${numero.id}/tirar`, { usuarioId: vinculo.usuarioId, motivo, transferirPara: transferir }); }}>Remover do número</Button>
                <Button onClick={() => setRemover(null)}>Voltar</Button>
              </Stack>
            </Stack>
          )}
        </Dialogo>
      )}
    </PainelLayout>
  );
}
