import { useState, type ReactNode } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { Alert, Box, Button, Card, Chip, FormControlLabel, LinearProgress, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography } from '@mui/material';
import { AccessTime, CheckCircle, GroupAdd, PersonSearch, ReceiptLong, ShoppingBag, SkipNext, WarningAmberRounded } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { AvatarEquipe, CabecalhoPagina, Pessoa, Vazio } from '@/Components/ui/Basicos';
import { SeletorPeriodo, type Periodo } from '@/Components/ui/SeletorPeriodo';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { tempoDesde } from '@/lib/atividade';
import { formatarData, formatarDataHora } from '@/lib/datas';
import { brl } from '@/lib/dinheiro';

type Fila = { id: string; nome: string | null; ativo: boolean; participa: boolean; pausadoAte: string | null; ultimoEm: string | null; recebidos: number; podeReceber: boolean };
type Desempenho = { id: string; nome: string | null; recebidos: number; peloRodizio: number; contatados: number; comPedido: number; compraram: number; valor: number; medianaMinutos: number | null };
type Enc = { id: number; criadoEm: string; nome: string; clienteId: string | null; atendimentoId: string | null; origem: string; motivo: string; vendedor: { id: string; nome: string | null }; contatoEm: string | null; minutosAteContato: number | null; pedido: boolean; comprou: boolean; valor: number };
type Props = {
  periodo: Periodo; ligado: boolean; fila: Fila[]; porVendedor: Desempenho[]; encaminhamentos: Enc[];
  totais: { recebidos: number; peloRodizio: number; contatados: number; comPedido: number; compraram: number; valor: number; semContato24h: number };
  motivos: Record<string, string>; origens: Record<string, string>;
};

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const duracao = (min: number | null) => (min == null ? '—' : min < 60 ? `${min} min` : min < 1440 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} d`);
const hoje = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

function Indicador({ icone, rotulo, valor, detalhe, alerta = false }: { icone: ReactNode; rotulo: string; valor: string; detalhe: string; alerta?: boolean }) {
  return (
    <Card sx={{ p: 2, display: 'grid', gap: 0.5, borderColor: alerta ? 'warning.main' : undefined }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, color: alerta ? 'warning.dark' : 'text.secondary' }}>
        <Box sx={{ width: 30, height: 30, borderRadius: 2, display: 'grid', placeItems: 'center', bgcolor: alerta ? 'rgba(217,138,11,.12)' : 'marca.bege', color: alerta ? 'warning.dark' : 'secondary.main' }}>{icone}</Box>
        <Typography variant="body2" sx={{ fontWeight: 600 }}>{rotulo}</Typography>
      </Stack>
      <Typography sx={{ fontSize: 26, fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{valor}</Typography>
      <Typography variant="caption" color="text.secondary">{detalhe}</Typography>
    </Card>
  );
}

function LinhaFila({ f, posicao, proxima }: { f: Fila; posicao: number; proxima: boolean }) {
  const [pausa, setPausa] = useState(f.pausadoAte ? f.pausadoAte.slice(0, 10) : '');
  const pausada = !!f.pausadoAte && new Date(f.pausadoAte) > new Date();
  const enviar = (dados: Record<string, unknown>) => router.post(`/painel/rodizio/${f.id}`, dados as never, { preserveScroll: true });
  return (
    <Stack sx={{ gap: 1.25, p: 1.5, borderRadius: 2, border: 1, borderColor: proxima ? 'secondary.main' : 'divider', bgcolor: proxima ? 'marca.bege' : 'background.paper', opacity: f.podeReceber ? 1 : 0.65 }}>
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', width: '100%', minWidth: 0 }}>
        <Box sx={{ width: 28, textAlign: 'center', fontWeight: 800, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>{f.podeReceber ? `${posicao}º` : '—'}</Box>
        <AvatarEquipe nome={f.nome ?? '?'} id={f.id} tamanho={38} />
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography sx={{ fontWeight: 700, fontSize: 15 }}>{f.nome}</Typography>
            {proxima && <Chip size="small" color="secondary" label="Próxima da vez" sx={{ fontWeight: 700 }} />}
            {!f.participa && <Chip size="small" label="Fora do rodízio" />}
            {pausada && <Chip size="small" color="warning" label={`Pausada até ${formatarData(new Date(new Date(f.pausadoAte!).getTime() - 86400000).toISOString())}`} />}
          </Stack>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}><strong>{f.recebidos}</strong> {f.recebidos === 1 ? 'cliente recebida' : 'clientes recebidas'} no total · {f.ultimoEm ? `última ${tempoDesde(f.ultimoEm)}` : 'ainda não recebeu'}</Typography>
        </Box>
      </Stack>
      <Stack direction="row" useFlexGap sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap', pl: { sm: '86px' }, pt: 1.25, borderTop: 1, borderColor: 'divider' }}>
        <FormControlLabel control={<Switch size="small" checked={f.participa} onChange={e => enviar({ participa: e.target.checked })} />} label="Participa" sx={{ mr: 0.5 }} />
        <TextField type="date" size="small" label="Pausar até" value={pausa} onChange={e => setPausa(e.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: hoje() } }} sx={{ width: 160 }} />
        {pausada ? <Button size="small" onClick={() => { setPausa(''); enviar({ pausar: false }); }}>Tirar pausa</Button>
          : <Button size="small" disabled={!pausa} onClick={() => enviar({ pausar: true, pausadoAte: pausa })}>Pausar</Button>}
        {f.podeReceber && <Tooltip title="Vai para o fim da fila sem receber"><Button size="small" startIcon={<SkipNext />} onClick={() => router.post(`/painel/rodizio/${f.id}/passar`, {}, { preserveScroll: true })}>Passar a vez</Button></Tooltip>}
      </Stack>
    </Stack>
  );
}

/**
 * Rodízio de clientes (docs/31), para o gestor: a fila justa (recebe quem está há mais tempo sem receber), as regras,
 * e o que cada vendedora fez com as clientes que recebeu, do primeiro contato até a compra.
 */
export default function Rodizio({ periodo, ligado, fila, porVendedor, encaminhamentos, totais, motivos, origens }: Props) {
  const { flash } = usePage().props;
  const proximaId = fila.find(f => f.podeReceber)?.id;
  let posicao = 0;
  const maxValor = Math.max(1, ...porVendedor.map(v => v.valor));
  return (
    <PainelLayout>
      <Head title="Rodízio de clientes" />
      <CabecalhoPagina sobre={`Equipe · ${periodo.rotulo}`} titulo="Rodízio de clientes" acoes={<SeletorPeriodo base="/painel/rodizio" p={periodo} />}>
        Cliente que se cadastra sozinha na loja (ou chega pelo link da peça ou pela vitrine, sem dona) vai para a vendedora da vez. Assim ninguém é beneficiada: recebe quem está há mais tempo sem receber.
      </CabecalhoPagina>
      {flash.sucesso && <Alert severity="success" sx={{ mb: 2 }}>{flash.sucesso}</Alert>}

      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(6, 1fr)' }, mb: 3 }}>
        <Indicador icone={<GroupAdd fontSize="small" />} rotulo="Clientes novas" valor={String(totais.recebidos)} detalhe={`${totais.peloRodizio} pelo rodízio`} />
        <Indicador icone={<PersonSearch fontSize="small" />} rotulo="Contatadas" valor={`${pct(totais.contatados, totais.recebidos)}%`} detalhe={`${totais.contatados} de ${totais.recebidos}`} />
        <Indicador icone={<WarningAmberRounded fontSize="small" />} rotulo="Sem contato" valor={String(totais.semContato24h)} detalhe="Há mais de 24 h" alerta={totais.semContato24h > 0} />
        <Indicador icone={<ReceiptLong fontSize="small" />} rotulo="Com pedido" valor={`${pct(totais.comPedido, totais.recebidos)}%`} detalhe={`${totais.comPedido} clientes`} />
        <Indicador icone={<ShoppingBag fontSize="small" />} rotulo="Compraram" valor={`${pct(totais.compraram, totais.recebidos)}%`} detalhe={`${totais.compraram} clientes · conversão`} />
        <Indicador icone={<CheckCircle fontSize="small" />} rotulo="Vendido" valor={brl(totais.valor)} detalhe="Para as clientes novas" />
      </Box>

      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', xl: '1fr 1fr' }, alignItems: 'start', mb: 3 }}>
        <Card sx={{ p: 2.25 }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1.5, gap: 1, flexWrap: 'wrap' }}>
            <Typography variant="h6">Fila do rodízio</Typography>
            <FormControlLabel control={<Switch checked={ligado} onChange={e => router.post('/painel/rodizio', { ligado: e.target.checked }, { preserveScroll: true })} />} label={ligado ? 'Rodízio ligado' : 'Rodízio desligado'} />
          </Stack>
          {!ligado && <Alert severity="info" sx={{ mb: 1.5 }}>Desligado: as clientes novas vão para a vendedora padrão (Configurações).</Alert>}
          <Stack sx={{ gap: 1 }}>
            {fila.map(f => { if (f.podeReceber) posicao++; return <LinhaFila key={f.id} f={f} posicao={posicao} proxima={ligado && f.id === proximaId} />; })}
            {!fila.length && <Vazio>Nenhuma vendedora ativa.</Vazio>}
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>Convite da vendedora, link da peça dela e telefone já conhecido continuam indo para quem já atende. Vendedora nova entra na próxima vez.</Typography>
        </Card>

        <Card sx={{ p: 2.25 }}>
          <Typography variant="h6" sx={{ mb: 1.5 }}>Desempenho com as clientes recebidas</Typography>
          {!porVendedor.length ? <Vazio>Nenhuma cliente nova no período.</Vazio> : (
            <TableContainer>
              <Table size="small">
                <TableHead><TableRow><TableCell>Vendedora</TableCell><TableCell align="right">Recebidas</TableCell><TableCell align="right">Contato</TableCell><TableCell align="right">1º contato</TableCell><TableCell align="right">Compraram</TableCell><TableCell align="right">Vendido</TableCell></TableRow></TableHead>
                <TableBody>
                  {porVendedor.map(v => (
                    <TableRow key={v.id} hover>
                      <TableCell><Pessoa nome={v.nome} id={v.id} /><Typography variant="caption" color="text.secondary" component="div">{v.peloRodizio} pelo rodízio</Typography></TableCell>
                      <TableCell align="right" sx={{ fontWeight: 700 }}>{v.recebidos}</TableCell>
                      <TableCell align="right">{pct(v.contatados, v.recebidos)}%</TableCell>
                      <TableCell align="right"><Tooltip title="Tempo mediano até o primeiro contato"><span>{duracao(v.medianaMinutos)}</span></Tooltip></TableCell>
                      <TableCell align="right"><strong>{pct(v.compraram, v.recebidos)}%</strong><Typography variant="caption" color="text.secondary" component="div">{v.compraram} de {v.recebidos}</Typography></TableCell>
                      <TableCell align="right" sx={{ minWidth: 120 }}>
                        <Box sx={{ fontWeight: 700 }}>{brl(v.valor)}</Box>
                        <LinearProgress variant="determinate" value={(v.valor / maxValor) * 100} color="secondary" sx={{ mt: 0.5, height: 5, borderRadius: 3 }} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Card>
      </Box>

      <Typography variant="h6" sx={{ mb: 1.5 }}>Clientes encaminhadas <Typography component="span" color="text.secondary">({encaminhamentos.length})</Typography></Typography>
      {!encaminhamentos.length ? <Vazio>Nenhuma cliente nova no período.</Vazio> : (
        <Card sx={{ overflow: 'hidden' }}>
          <Stack divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
            {encaminhamentos.map(e => (
              <Stack key={e.id} direction={{ xs: 'column', md: 'row' }} sx={{ gap: 1, px: 2, py: 1.25, alignItems: { md: 'center' } }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  {e.clienteId ? <LinkSimples href={`/painel/clientes/${e.clienteId}`} sx={{ fontWeight: 700 }}>{e.nome}</LinkSimples> : e.atendimentoId ? <LinkSimples href={`/painel/atendimento/${e.atendimentoId}`} sx={{ fontWeight: 700 }}>{e.nome}</LinkSimples> : <strong>{e.nome}</strong>}
                  <Typography variant="caption" color="text.secondary" component="div" sx={{ display: 'flex', gap: 0.75, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span>{formatarDataHora(e.criadoEm)}</span>· <span>{origens[e.origem] ?? e.origem}</span>·
                    <Chip size="small" label={motivos[e.motivo] ?? e.motivo} color={e.motivo === 'rodizio' ? 'secondary' : 'default'} variant={e.motivo === 'rodizio' ? 'filled' : 'outlined'} sx={{ height: 20, fontSize: 11 }} />
                    → <Pessoa nome={e.vendedor.nome} id={e.vendedor.id} curto tamanho={18} />
                  </Typography>
                </Box>
                <Stack direction="row" useFlexGap sx={{ gap: 0.75, flexWrap: 'wrap' }}>
                  {e.contatoEm ? <Chip size="small" icon={<AccessTime />} label={`Contato em ${duracao(e.minutosAteContato)}`} sx={{ bgcolor: 'rgba(94,138,53,.12)', color: 'success.dark', fontWeight: 600 }} />
                    : <Chip size="small" icon={<WarningAmberRounded />} label={`Sem contato · ${tempoDesde(e.criadoEm)}`} color={Date.now() - new Date(e.criadoEm).getTime() > 86400000 ? 'warning' : 'default'} variant="outlined" />}
                  {e.pedido && <Chip size="small" label="Fez pedido" variant="outlined" color="primary" />}
                  {e.comprou && <Chip size="small" icon={<CheckCircle />} label={`Comprou ${brl(e.valor)}`} color="success" />}
                </Stack>
              </Stack>
            ))}
          </Stack>
        </Card>
      )}
    </PainelLayout>
  );
}
