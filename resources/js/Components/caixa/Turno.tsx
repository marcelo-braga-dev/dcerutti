import { useCallback, useState } from 'react';
import { Alert, Box, Button, Chip, Dialog, Divider, IconButton, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { AddCircleOutlined, Close, LockOpenOutlined, LockOutlined, Print, RemoveCircleOutlined, WhatsApp } from '@mui/icons-material';
import { usePage } from '@inertiajs/react';
import { rotuloForma } from '@/lib/caixa';
import { brl } from '@/lib/dinheiro';
import { TZ } from '@/lib/datas';
import { postJson } from '@/lib/http';
import { imprimirComprovante } from '@/lib/imprimir';
import { linkCompartilharWhatsApp } from '@/lib/whatsapp';
import { digitar, Teclado, Visor } from './Teclado';

export type Movimento = { id: number; tipo: 'sangria' | 'suprimento'; valor: number; motivo: string; usuario: string | null; criadoEm: string };
export type TurnoResumo = {
  id: number; aberto: boolean; abertoEm: string; abertoPor: string | null; fechadoEm: string | null; fechadoPor: string | null; fundo: number;
  vendas: number; pecas: number; total: number; porForma: { forma: string; valor: number; n: number }[]; troco: number; suprimentos: number; sangrias: number;
  dinheiro: number | null; esperado: number | null; contado: number | null; diferenca: number | null; observacao: string | null; movimentos: Movimento[];
};

type Resposta = { ok: true; turno: TurnoResumo } | { ok: false; erro: string };

export const hora = (iso: string) => new Date(iso).toLocaleTimeString('pt-BR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
export const diaHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: TZ, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const rotulo = { fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'text.secondary' } as const;

/** Texto do turno para o WhatsApp e a impressora (fechamento ou conferência no meio do dia). */
export function relatorioTurno(t: TurnoResumo, loja: string): string {
  const linhas = [
    `*${t.aberto ? 'Caixa aberto' : 'Fechamento do caixa'} · ${loja}*`,
    `Aberto ${diaHora(t.abertoEm)}${t.abertoPor ? ` por ${t.abertoPor}` : ''}`,
    ...(t.fechadoEm ? [`Fechado ${diaHora(t.fechadoEm)}${t.fechadoPor ? ` por ${t.fechadoPor}` : ''}`] : []),
    '',
    `${t.vendas} ${t.vendas === 1 ? 'venda' : 'vendas'} · ${t.pecas} ${t.pecas === 1 ? 'peça' : 'peças'} · *${brl(t.total)}*`,
    ...t.porForma.map(f => `${rotuloForma(f.forma)}: ${brl(f.valor)} (${f.n})`),
    ...(t.troco > 0 ? [`Troco dado: ${brl(t.troco)}`] : []),
    '',
    '*Gaveta (dinheiro)*',
    `Fundo de troco: ${brl(t.fundo)}`,
    ...(t.dinheiro != null ? [`Vendas em dinheiro: ${brl(t.dinheiro)}`] : []),
    ...(t.suprimentos > 0 ? [`Suprimentos: +${brl(t.suprimentos)}`] : []),
    ...(t.sangrias > 0 ? [`Sangrias: −${brl(t.sangrias)}`] : []),
    ...t.movimentos.map(m => `  ${hora(m.criadoEm)} ${m.tipo === 'sangria' ? 'Sangria' : 'Suprimento'} ${brl(m.valor)} · ${m.motivo}`),
    ...(t.esperado != null ? [`Esperado: ${brl(t.esperado)}`] : []),
    ...(t.contado != null ? [`Contado: ${brl(t.contado)}`] : []),
    ...(t.diferenca != null ? [`*${Math.abs(t.diferenca) < 0.005 ? 'Conferido, sem diferença' : t.diferenca > 0 ? `Sobra de ${brl(t.diferenca)}` : `Falta de ${brl(-t.diferenca)}`}*`] : []),
    ...(t.observacao ? ['', `Obs.: ${t.observacao}`] : []),
  ];
  return linhas.join('\n');
}

/** Valor com o teclado numérico na tela e atalhos (fundo, sangria, suprimento). */
function CampoDinheiro({ rotulo: r, centavos, mudar, atalhos = [] }: { rotulo: string; centavos: number; mudar: (c: number) => void; atalhos?: { rotulo: string; centavos: number }[] }) {
  const [novo, setNovo] = useState(true);
  const teclar = useCallback((t: string) => { mudar(digitar(centavos, t, novo)); setNovo(false); }, [centavos, novo, mudar]);
  return (
    <Stack spacing={1.25}>
      <Visor rotulo={r} centavos={centavos} />
      {atalhos.length > 0 && (
        <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.75 }}>
          {atalhos.map(a => <Button key={a.rotulo} size="small" variant="outlined" onClick={() => { mudar(a.centavos); setNovo(true); }} sx={{ bgcolor: 'background.paper' }}>{a.rotulo}</Button>)}
        </Stack>
      )}
      <Teclado aoTeclar={teclar} compacto />
    </Stack>
  );
}

function Cabeca({ titulo, sobre, fechar, icone }: { titulo: string; sobre?: string; fechar?: () => void; icone?: React.ReactNode }) {
  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, px: 3, py: 2, bgcolor: 'marca.marrom-950', color: 'marca.creme' }}>
      {icone}
      <Box sx={{ flex: 1 }}>
        <Typography sx={{ fontWeight: 800, fontSize: 20 }}>{titulo}</Typography>
        {sobre && <Typography sx={{ fontSize: 13, color: 'marca.areia' }}>{sobre}</Typography>}
      </Box>
      {fechar && <IconButton onClick={fechar} aria-label="Fechar" sx={{ color: 'marca.creme' }}><Close /></IconButton>}
    </Stack>
  );
}

/** Abrir o caixa: o fundo de troco que está na gaveta. Sem turno aberto, o caixa não vende. */
export function AbrirTurno({ sugerido, aoAbrir, voltar }: { sugerido: number; aoAbrir: (t: TurnoResumo) => void; voltar: () => void }) {
  const [centavos, setCentavos] = useState(Math.round(sugerido * 100));
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, setPendente] = useState(false);
  const abrir = async () => {
    setPendente(true); setErro(null);
    const r = await postJson<Resposta>('/caixa/turno', { fundo: centavos / 100 }).catch(() => ({ ok: false as const, erro: 'Sem conexão. Tente de novo.' }));
    setPendente(false);
    if (!r.ok) return setErro(r.erro);
    aoAbrir(r.turno);
  };
  return (
    <Dialog open fullWidth maxWidth="xs" aria-label="Abrir o caixa" slotProps={{ paper: { sx: { bgcolor: 'marca.creme', borderRadius: 4, overflow: 'hidden' } } }}>
      <Cabeca titulo="Abrir o caixa" sobre="Conte o dinheiro que está na gaveta para começar." icone={<LockOpenOutlined />} />
      <Stack spacing={2} sx={{ p: 3 }}>
        <CampoDinheiro rotulo="Fundo de troco" centavos={centavos} mudar={setCentavos}
          atalhos={[...(sugerido > 0 ? [{ rotulo: `Último fechamento ${brl(sugerido)}`, centavos: Math.round(sugerido * 100) }] : []), { rotulo: 'R$ 0', centavos: 0 }, { rotulo: 'R$ 100', centavos: 10000 }, { rotulo: 'R$ 200', centavos: 20000 }]} />
        {erro && <Alert severity="error">{erro}</Alert>}
        <Button variant="contained" size="large" onClick={abrir} loading={pendente} sx={{ height: 54, fontWeight: 800, borderRadius: 3 }}>Abrir o caixa com {brl(centavos / 100)}</Button>
        <Button size="small" onClick={voltar} sx={{ color: 'text.secondary' }}>Voltar ao painel</Button>
      </Stack>
    </Dialog>
  );
}

const MOTIVOS = { sangria: ['Depósito no banco', 'Pagamento de fornecedor', 'Retirada do gestor', 'Despesa da loja'], suprimento: ['Troco do dia', 'Reforço de troco', 'Devolução de despesa'] };

/** Sangria (dinheiro sai da gaveta) ou suprimento (troco entra), com o motivo. */
export function MovimentoTurno({ tipoInicial, aoSalvar, fechar }: { tipoInicial: 'sangria' | 'suprimento'; aoSalvar: (t: TurnoResumo) => void; fechar: () => void }) {
  const [tipo, setTipo] = useState(tipoInicial);
  const [centavos, setCentavos] = useState(0);
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, setPendente] = useState(false);
  const salvar = async () => {
    setPendente(true); setErro(null);
    const r = await postJson<Resposta>('/caixa/turno/movimento', { tipo, valor: centavos / 100, motivo }).catch(() => ({ ok: false as const, erro: 'Sem conexão. Tente de novo.' }));
    setPendente(false);
    if (!r.ok) return setErro(r.erro);
    aoSalvar(r.turno);
  };
  return (
    <Dialog open onClose={fechar} fullWidth maxWidth="xs" aria-label="Sangria ou suprimento" slotProps={{ paper: { sx: { bgcolor: 'marca.creme', borderRadius: 4, overflow: 'hidden' } } }}>
      <Cabeca titulo={tipo === 'sangria' ? 'Sangria' : 'Suprimento'} sobre={tipo === 'sangria' ? 'Dinheiro que sai da gaveta' : 'Troco que entra na gaveta'} fechar={fechar} icone={tipo === 'sangria' ? <RemoveCircleOutlined /> : <AddCircleOutlined />} />
      <Stack spacing={2} sx={{ p: 3 }}>
        <ToggleButtonGroup exclusive fullWidth size="small" value={tipo} onChange={(_, v) => v && setTipo(v)} sx={{ bgcolor: 'background.paper' }}>
          <ToggleButton value="sangria"><RemoveCircleOutlined fontSize="small" sx={{ mr: 0.75 }} />Sangria</ToggleButton>
          <ToggleButton value="suprimento"><AddCircleOutlined fontSize="small" sx={{ mr: 0.75 }} />Suprimento</ToggleButton>
        </ToggleButtonGroup>
        <CampoDinheiro rotulo="Valor" centavos={centavos} mudar={setCentavos} />
        <Box>
          <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.75, mb: 1 }}>
            {MOTIVOS[tipo].map(m => <Chip key={m} label={m} clickable onClick={() => setMotivo(m)} color={motivo === m ? 'primary' : 'default'} variant={motivo === m ? 'filled' : 'outlined'} />)}
          </Stack>
          <TextField fullWidth size="small" label="Motivo" value={motivo} onChange={e => setMotivo(e.target.value)} slotProps={{ htmlInput: { maxLength: 120 } }} sx={{ bgcolor: 'background.paper' }} />
        </Box>
        {erro && <Alert severity="error">{erro}</Alert>}
        <Button variant="contained" size="large" onClick={salvar} loading={pendente} disabled={centavos <= 0 || motivo.trim().length < 3} sx={{ height: 52, fontWeight: 800, borderRadius: 3 }}>
          Registrar {tipo === 'sangria' ? 'sangria' : 'suprimento'} de {brl(centavos / 100)}
        </Button>
      </Stack>
    </Dialog>
  );
}

const CEDULAS = [20000, 10000, 5000, 2000, 1000, 500, 200];
const MOEDAS = [100, 50, 25, 10, 5];

/**
 * Fechar o caixa: conta-se o dinheiro da gaveta (calculadora de cédulas e moedas, ou o valor direto) sem ver o esperado.
 * Depois de fechar aparecem o esperado e a diferença, com o relatório para o WhatsApp ou a impressora.
 */
export function FecharTurno({ turno, aoFechar, fechar }: { turno: TurnoResumo; aoFechar: (t: TurnoResumo) => void; fechar: () => void }) {
  const { identidade } = usePage().props;
  const [modo, setModo] = useState<'notas' | 'valor'>('notas');
  const [qtd, setQtd] = useState<Record<number, number>>({});
  const [direto, setDireto] = useState(0);
  const [observacao, setObservacao] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, setPendente] = useState(false);
  const [fechado, setFechado] = useState<TurnoResumo | null>(null);
  const somaNotas = [...CEDULAS, ...MOEDAS].reduce((a, v) => a + v * (qtd[v] ?? 0), 0);
  const contado = modo === 'notas' ? somaNotas : direto;
  const confirmar = async () => {
    setPendente(true); setErro(null);
    const r = await postJson<Resposta>('/caixa/turno/fechar', { contado: contado / 100, observacao: observacao || undefined }).catch(() => ({ ok: false as const, erro: 'Sem conexão. Tente de novo.' }));
    setPendente(false);
    if (!r.ok) return setErro(r.erro);
    setFechado(r.turno);
  };
  const linha = (v: number) => (
    <Stack key={v} direction="row" sx={{ alignItems: 'center', gap: 1, py: 0.25 }}>
      <Typography sx={{ width: 74, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{brl(v / 100)}</Typography>
      <IconButton size="small" onClick={() => setQtd(q => ({ ...q, [v]: Math.max(0, (q[v] ?? 0) - 1) }))} aria-label={`Menos uma de ${brl(v / 100)}`}><RemoveCircleOutlined fontSize="small" /></IconButton>
      <TextField size="small" value={qtd[v] ?? ''} placeholder="0" onChange={e => setQtd(q => ({ ...q, [v]: Math.min(9999, Number(e.target.value.replace(/\D/g, '')) || 0) }))}
        slotProps={{ htmlInput: { inputMode: 'numeric', 'aria-label': `Quantidade de ${brl(v / 100)}`, style: { textAlign: 'center' } } }} sx={{ width: 64, bgcolor: 'background.paper' }} />
      <IconButton size="small" onClick={() => setQtd(q => ({ ...q, [v]: (q[v] ?? 0) + 1 }))} aria-label={`Mais uma de ${brl(v / 100)}`}><AddCircleOutlined fontSize="small" /></IconButton>
      <Typography sx={{ ml: 'auto', color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>{(qtd[v] ?? 0) > 0 ? brl((v * (qtd[v] ?? 0)) / 100) : ''}</Typography>
    </Stack>
  );

  if (fechado) {
    const dif = fechado.diferenca ?? 0;
    const ok = Math.abs(dif) < 0.005;
    const texto = relatorioTurno(fechado, identidade.nome);
    return (
      <Dialog open onClose={() => aoFechar(fechado)} fullWidth maxWidth="sm" aria-label="Caixa fechado" slotProps={{ paper: { sx: { bgcolor: 'marca.creme', borderRadius: 4, overflow: 'hidden' } } }}>
        <Box sx={{ bgcolor: ok ? 'success.main' : dif > 0 ? '#d98a0b' : 'error.main', color: '#fff', textAlign: 'center', py: 3, px: 3 }}>
          <LockOutlined sx={{ fontSize: 36 }} />
          <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', opacity: 0.9 }}>Caixa fechado</Typography>
          <Typography sx={{ fontWeight: 800, fontSize: 30 }}>{ok ? 'Conferido, sem diferença' : dif > 0 ? `Sobra de ${brl(dif)}` : `Falta de ${brl(-dif)}`}</Typography>
        </Box>
        <Stack spacing={2} sx={{ p: 3 }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, textAlign: 'center' }}>
            <Quadro rotulo="Esperado" valor={brl(fechado.esperado ?? 0)} />
            <Quadro rotulo="Contado" valor={brl(fechado.contado ?? 0)} />
            <Quadro rotulo="Vendido" valor={brl(fechado.total)} />
          </Box>
          <Box component="pre" sx={{ m: 0, p: 1.5, whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13, bgcolor: 'background.paper', border: 1, borderColor: 'marca.borda', borderRadius: 2, maxHeight: 220, overflowY: 'auto' }}>{texto.replace(/\*/g, '')}</Box>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <Button component="a" href={linkCompartilharWhatsApp(texto)} target="_blank" rel="noopener" data-acao="fechamento" variant="contained" color="whatsapp" startIcon={<WhatsApp />} sx={{ flex: 1 }}>Enviar no WhatsApp</Button>
            <Button variant="outlined" startIcon={<Print />} onClick={() => imprimirComprovante(texto, identidade.nome, identidade.empresa)} sx={{ flex: 1, bgcolor: 'background.paper' }}>Imprimir (80 mm)</Button>
          </Stack>
          <Button variant="contained" size="large" onClick={() => aoFechar(fechado)} sx={{ height: 52, fontWeight: 800, borderRadius: 3 }}>Concluir</Button>
        </Stack>
      </Dialog>
    );
  }

  return (
    <Dialog open onClose={() => !pendente && fechar()} fullWidth maxWidth="sm" aria-label="Fechar o caixa" slotProps={{ paper: { sx: { bgcolor: 'marca.creme', borderRadius: 4, overflow: 'hidden', maxHeight: '94dvh' } } }}>
      <Cabeca titulo="Fechar o caixa" sobre="Conte o dinheiro da gaveta. O sistema mostra a diferença depois." fechar={fechar} icone={<LockOutlined />} />
      <Stack spacing={2} sx={{ p: 3, overflowY: 'auto' }}>
        <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'marca.borda', borderRadius: 3, p: 1.5 }}>
          <Typography sx={rotulo}>Para conferir nas maquininhas</Typography>
          {turno.porForma.filter(f => f.forma !== 'dinheiro').length === 0 ? <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Nenhuma venda em Pix ou cartão neste turno.</Typography>
            : turno.porForma.filter(f => f.forma !== 'dinheiro').map(f => (
              <Stack key={f.forma} direction="row" sx={{ justifyContent: 'space-between', mt: 0.5 }}><span>{rotuloForma(f.forma)} <Box component="span" sx={{ color: 'text.secondary', fontSize: 13 }}>· {f.n}</Box></span><strong>{brl(f.valor)}</strong></Stack>
            ))}
        </Box>
        <ToggleButtonGroup exclusive fullWidth size="small" value={modo} onChange={(_, v) => v && setModo(v)} sx={{ bgcolor: 'background.paper' }}>
          <ToggleButton value="notas">Contar cédulas e moedas</ToggleButton>
          <ToggleButton value="valor">Digitar o total</ToggleButton>
        </ToggleButtonGroup>
        {modo === 'notas' ? (
          <Box sx={{ display: 'grid', gridTemplateColumns: { sm: '1fr 1fr' }, columnGap: 3 }}>
            <Box><Typography sx={{ ...rotulo, mb: 0.5 }}>Cédulas</Typography>{CEDULAS.map(linha)}</Box>
            <Box><Typography sx={{ ...rotulo, mb: 0.5, mt: { xs: 1.5, sm: 0 } }}>Moedas</Typography>{MOEDAS.map(linha)}</Box>
          </Box>
        ) : <CampoDinheiro rotulo="Dinheiro na gaveta" centavos={direto} mudar={setDireto} />}
        <Divider />
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Typography sx={{ fontWeight: 700 }}>Dinheiro contado</Typography>
          <Typography sx={{ fontWeight: 800, fontSize: 28, fontVariantNumeric: 'tabular-nums' }}>{brl(contado / 100)}</Typography>
        </Stack>
        <TextField size="small" label="Observação (opcional)" value={observacao} onChange={e => setObservacao(e.target.value)} slotProps={{ htmlInput: { maxLength: 200 } }} sx={{ bgcolor: 'background.paper' }} />
        {erro && <Alert severity="error">{erro}</Alert>}
        <Button variant="contained" size="large" color="primary" onClick={confirmar} loading={pendente} sx={{ height: 54, fontWeight: 800, borderRadius: 3 }}>Fechar o caixa com {brl(contado / 100)}</Button>
      </Stack>
    </Dialog>
  );
}

function Quadro({ rotulo: r, valor }: { rotulo: string; valor: string }) {
  return <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'marca.borda', borderRadius: 2, py: 1 }}><Typography sx={rotulo}>{r}</Typography><Typography sx={{ fontWeight: 800, fontSize: 17, fontVariantNumeric: 'tabular-nums' }}>{valor}</Typography></Box>;
}

/** Painel do turno aberto: números do turno, movimentos e as ações (sangria, suprimento, fechar). */
export function PainelTurno({ turno, gestor, acao, fechar }: { turno: TurnoResumo; gestor: boolean; acao: (a: 'sangria' | 'suprimento' | 'fechar') => void; fechar: () => void }) {
  const { identidade } = usePage().props;
  const texto = relatorioTurno(turno, identidade.nome);
  return (
    <Dialog open onClose={fechar} fullWidth maxWidth="sm" aria-label="Turno do caixa" slotProps={{ paper: { sx: { bgcolor: 'marca.creme', borderRadius: 4, overflow: 'hidden', maxHeight: '94dvh' } } }}>
      <Cabeca titulo="Caixa aberto" sobre={`Desde ${diaHora(turno.abertoEm)}${turno.abertoPor ? ` · ${turno.abertoPor}` : ''}`} fechar={fechar} icone={<LockOpenOutlined />} />
      <Stack spacing={2} sx={{ p: 3, overflowY: 'auto' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, textAlign: 'center' }}>
          <Quadro rotulo="Vendido" valor={brl(turno.total)} />
          <Quadro rotulo="Vendas" valor={String(turno.vendas)} />
          <Quadro rotulo="Fundo" valor={brl(turno.fundo)} />
        </Box>
        <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'marca.borda', borderRadius: 3, p: 1.5 }}>
          <Typography sx={rotulo}>Por forma</Typography>
          {turno.porForma.length === 0 ? <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Nenhuma venda ainda.</Typography>
            : turno.porForma.map(f => <Stack key={f.forma} direction="row" sx={{ justifyContent: 'space-between', mt: 0.5 }}><span>{rotuloForma(f.forma)} <Box component="span" sx={{ color: 'text.secondary', fontSize: 13 }}>· {f.n}</Box></span><strong>{brl(f.valor)}</strong></Stack>)}
          {gestor && turno.esperado != null && <><Divider sx={{ my: 1 }} /><Stack direction="row" sx={{ justifyContent: 'space-between' }}><span>Dinheiro esperado na gaveta</span><strong>{brl(turno.esperado)}</strong></Stack></>}
        </Box>
        {turno.movimentos.length > 0 && (
          <Box sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'marca.borda', borderRadius: 3, p: 1.5 }}>
            <Typography sx={rotulo}>Sangrias e suprimentos</Typography>
            {turno.movimentos.map(m => (
              <Stack key={m.id} direction="row" sx={{ gap: 1, mt: 0.75, alignItems: 'baseline' }}>
                <Typography sx={{ fontSize: 13, color: 'text.secondary', width: 44, fontVariantNumeric: 'tabular-nums' }}>{hora(m.criadoEm)}</Typography>
                <Box sx={{ flex: 1, minWidth: 0 }}><Typography noWrap sx={{ fontSize: 14 }}>{m.motivo}</Typography><Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{m.usuario}</Typography></Box>
                <Typography sx={{ fontWeight: 700, color: m.tipo === 'sangria' ? 'error.main' : 'success.main', fontVariantNumeric: 'tabular-nums' }}>{m.tipo === 'sangria' ? '−' : '+'}{brl(m.valor)}</Typography>
              </Stack>
            ))}
          </Box>
        )}
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1 }}>
          <Button variant="outlined" startIcon={<RemoveCircleOutlined />} onClick={() => acao('sangria')} sx={{ height: 48, bgcolor: 'background.paper' }}>Sangria</Button>
          <Button variant="outlined" startIcon={<AddCircleOutlined />} onClick={() => acao('suprimento')} sx={{ height: 48, bgcolor: 'background.paper' }}>Suprimento</Button>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button size="small" startIcon={<Print />} onClick={() => imprimirComprovante(texto, identidade.nome, identidade.empresa)}>Imprimir parcial</Button>
          <Button size="small" href="/caixa/vendas">Vendas do dia</Button>
        </Stack>
        <Button variant="contained" size="large" startIcon={<LockOutlined />} onClick={() => acao('fechar')} sx={{ height: 54, fontWeight: 800, borderRadius: 3 }}>Fechar o caixa</Button>
      </Stack>
    </Dialog>
  );
}
