import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePage } from '@inertiajs/react';
import QRCode from 'qrcode';
import { Alert, Box, Button, ButtonBase, Chip, Dialog, IconButton, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { Check, Close, ContentCopy, CreditCard, DeleteOutlined, Payments, Pix, Print, QrCode2, WhatsApp } from '@mui/icons-material';
import { conferirPagamentos, FORMAS, type FormaPagamento, type Pagamento } from '@/lib/caixa';
import { brl } from '@/lib/dinheiro';
import { imprimirComprovante } from '@/lib/imprimir';
import { payloadPix } from '@/lib/pix';
import { formatarTelefone } from '@/lib/telefone';
import { linkWhatsApp } from '@/lib/whatsapp';
import { digitar, Teclado, Visor } from './Teclado';

const ICONE: Record<FormaPagamento, ReactNode> = { pix: <Pix />, debito: <CreditCard />, credito: <CreditCard />, dinheiro: <Payments /> };
const COR: Record<FormaPagamento, string> = { pix: '#16917a', debito: '#2f6fc4', credito: '#8250c4', dinheiro: '#5e8a35' };
type Linha = { forma: FormaPagamento; valor: number; parcelas: number; recebido: number };
type Alvo = { i: number; campo: 'valor' | 'recebido'; novo: boolean } | null;

/** Cédulas que fazem sentido para o valor: a próxima de 5, 10, 20, 50, 100 e 200 acima dele (em centavos). */
function cedulasPara(centavos: number): number[] {
  const opcoes = new Set<number>();
  for (const passo of [500, 1000, 2000, 5000, 10000, 20000]) {
    const v = Math.ceil(centavos / passo) * passo;
    if (v > centavos) opcoes.add(v);
  }
  return [...opcoes].sort((a, b) => a - b).slice(0, 4);
}

/**
 * Cobrar (docs/32): formas grandes (Alt+1…4), teclado numérico, parcelas em botões, cédulas rápidas com o troco e o QR
 * do Pix com o valor. Dividir em até 4 formas. Confirma (Enter) só quando a soma bate com o total.
 */
export function Cobrar({ total, parcelasMax, pix, pendente, erro, confirmar, fechar }: {
  total: number; parcelasMax: number; pix: { chave: string; cidade: string }; pendente: boolean; erro: string | null;
  confirmar: (pagamentos: Pagamento[], observacao: string) => void; fechar: () => void;
}) {
  const { identidade } = usePage().props;
  const totalC = Math.round(total * 100);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [alvo, setAlvo] = useState<Alvo>(null);
  const [observacao, setObservacao] = useState('');
  const confirmarRef = useRef<HTMLButtonElement>(null);
  const pagamentos: Pagamento[] = linhas.map(l => ({ forma: l.forma, valor: l.valor / 100, parcelas: l.forma === 'credito' ? l.parcelas : null, recebido: l.forma === 'dinheiro' ? l.recebido / 100 : null }));
  const c = conferirPagamentos(pagamentos, total);
  const faltaC = Math.round(c.falta * 100);
  const dinheiroCurto = linhas.some(l => l.forma === 'dinheiro' && l.recebido < l.valor);
  const motivo = !linhas.length ? 'Escolha a forma de pagamento' : dinheiroCurto ? 'O recebido em dinheiro é menor que o valor' : c.sobra > 0 ? `Passou ${brl(c.sobra)} do total` : c.falta > 0 ? `Falta lançar ${brl(c.falta)}` : 'Confira os valores';

  const adicionar = useCallback((forma: FormaPagamento) => {
    if (linhas.length >= 4) return;
    const valor = linhas.length ? faltaC : totalC;
    if (valor <= 0) return;
    setLinhas(ls => [...ls, { forma, valor, parcelas: 1, recebido: valor }]);
    // Dinheiro: o próximo passo é dizer quanto a cliente entregou.
    setAlvo(forma === 'dinheiro' ? { i: linhas.length, campo: 'recebido', novo: true } : null);
  }, [linhas.length, faltaC, totalC]);
  const mudar = (i: number, m: Partial<Linha>) => setLinhas(ls => ls.map((l, j) => (j === i ? { ...l, ...m } : l)));
  const remover = (i: number) => { setLinhas(ls => ls.filter((_, j) => j !== i)); setAlvo(null); };
  const teclar = useCallback((t: string) => {
    if (!alvo) return;
    setLinhas(ls => ls.map((l, j) => {
      if (j !== alvo.i) return l;
      const novo = digitar(l[alvo.campo], t, alvo.novo);
      // O recebido acompanha o valor enquanto ninguém mexeu nele.
      return alvo.campo === 'valor' && l.forma === 'dinheiro' && l.recebido === l.valor ? { ...l, valor: novo, recebido: novo } : { ...l, [alvo.campo]: novo };
    }));
    if (alvo.novo) setAlvo(a => (a ? { ...a, novo: false } : a));
  }, [alvo]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.altKey && /^[1-4]$/.test(e.key)) { e.preventDefault(); adicionar(FORMAS[Number(e.key) - 1].valor); return; }
      const emTexto = (e.target as HTMLElement | null)?.tagName === 'TEXTAREA' || (e.target as HTMLElement | null)?.tagName === 'INPUT';
      if (e.key === 'Enter' && (!emTexto || e.ctrlKey || e.metaKey) && c.ok && !pendente) { e.preventDefault(); confirmarRef.current?.click(); }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [adicionar, c.ok, pendente]);

  const linhaAlvo = alvo ? linhas[alvo.i] : null;
  const linhaPix = linhas.find(l => l.forma === 'pix');
  const rotuloAlvo = linhaAlvo ? (alvo!.campo === 'recebido' ? 'Recebido em dinheiro' : `Valor no ${FORMAS.find(f => f.valor === linhaAlvo.forma)?.rotulo}`) : '';

  return (
    <Dialog open onClose={() => !pendente && fechar()} fullWidth maxWidth="lg" aria-label="Cobrar"
      slotProps={{ paper: { sx: { bgcolor: 'marca.creme', m: { xs: 0, sm: 3 }, height: { xs: '100%', sm: 'auto' }, maxHeight: { xs: '100%', sm: '94dvh' }, borderRadius: { xs: 0, sm: 4 }, overflow: 'hidden' } } }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 2, px: { xs: 2, sm: 3 }, py: 1.5, bgcolor: 'marca.marrom-950', color: 'marca.creme', flexShrink: 0 }}>
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontSize: 11, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: 'marca.areia' }}>Cobrar</Typography>
          <Typography sx={{ fontWeight: 800, fontSize: { xs: 28, sm: 34 }, lineHeight: 1.05, fontVariantNumeric: 'tabular-nums' }}>{brl(total)}</Typography>
        </Box>
        <Situacao c={c} vazio={!linhas.length} />
        <IconButton onClick={fechar} disabled={pendente} aria-label="Voltar para a venda (Esc)" sx={{ color: 'marca.creme' }}><Close /></IconButton>
      </Stack>

      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'grid', gridTemplateColumns: { md: 'minmax(0,1.15fr) minmax(320px,1fr)' } }}>
        <Stack spacing={2} sx={{ p: { xs: 2, sm: 3 } }}>
          <Box>
            <Typography sx={{ fontSize: 13, color: 'text.secondary', mb: 1 }}>{linhas.length ? 'Dividir: outra forma lança o que falta' : 'Como a cliente vai pagar?'}</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1 }}>
              {FORMAS.map((f, k) => (
                <Tooltip key={f.valor} title={`Alt+${k + 1}`} arrow>
                  <span>
                    <ButtonBase onClick={() => adicionar(f.valor)} disabled={(linhas.length > 0 && faltaC <= 0) || linhas.length >= 4} focusRipple
                      sx={{ width: '100%', height: { xs: 76, sm: 92 }, borderRadius: 3, flexDirection: 'column', gap: 0.75, bgcolor: 'background.paper', border: 2, borderColor: 'marca.borda', color: 'marca.marrom-950', fontWeight: 700, fontSize: 14, transition: 'all .15s',
                        '& svg': { fontSize: 30, color: COR[f.valor] }, '&:hover': { borderColor: COR[f.valor], transform: 'translateY(-1px)', boxShadow: `0 10px 22px -14px ${COR[f.valor]}` }, '&.Mui-disabled': { opacity: 0.45 } }}>
                      {ICONE[f.valor]}{f.rotulo}
                    </ButtonBase>
                  </span>
                </Tooltip>
              ))}
            </Box>
          </Box>

          {linhas.map((l, i) => {
            const troco = l.forma === 'dinheiro' ? Math.max(0, l.recebido - l.valor) : 0;
            const ativo = (campo: 'valor' | 'recebido') => alvo?.i === i && alvo.campo === campo;
            return (
              <Box key={i} sx={{ bgcolor: 'background.paper', borderRadius: 3, border: 1, borderColor: 'marca.borda', borderLeft: `5px solid ${COR[l.forma]}`, p: 1.5 }}>
                <Stack direction="row" sx={{ alignItems: 'center', gap: 1, mb: 1 }}>
                  <Box sx={{ color: COR[l.forma], display: 'flex' }}>{ICONE[l.forma]}</Box>
                  <Typography sx={{ fontWeight: 700, flex: 1 }}>{FORMAS.find(f => f.valor === l.forma)?.rotulo}</Typography>
                  <IconButton size="small" onClick={() => remover(i)} aria-label="Tirar esta forma"><DeleteOutlined fontSize="small" /></IconButton>
                </Stack>
                <Box sx={{ display: 'grid', gridTemplateColumns: l.forma === 'dinheiro' ? '1fr 1fr' : '1fr', gap: 1 }}>
                  <Visor rotulo="Valor" centavos={l.valor} ativo={ativo('valor')} onClick={() => setAlvo({ i, campo: 'valor', novo: true })} />
                  {l.forma === 'dinheiro' && <Visor rotulo="Recebido" centavos={l.recebido} ativo={ativo('recebido')} cor={l.recebido < l.valor ? 'error.main' : undefined} onClick={() => setAlvo({ i, campo: 'recebido', novo: true })} />}
                </Box>
                {l.forma === 'credito' && (
                  <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.75, mt: 1 }} role="radiogroup" aria-label="Parcelas">
                    {Array.from({ length: parcelasMax }, (_, k) => k + 1).map(n => (
                      <Chip key={n} role="radio" aria-checked={l.parcelas === n} clickable onClick={() => mudar(i, { parcelas: n })} color={l.parcelas === n ? 'primary' : 'default'} variant={l.parcelas === n ? 'filled' : 'outlined'}
                        label={n === 1 ? 'À vista' : `${n}x ${brl(l.valor / 100 / n)}`} sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }} />
                    ))}
                  </Stack>
                )}
                {troco > 0 && (
                  <Stack direction="row" sx={{ mt: 1, alignItems: 'baseline', justifyContent: 'space-between', bgcolor: 'rgba(94,138,53,.1)', borderRadius: 2, px: 1.5, py: 0.75 }}>
                    <Typography sx={{ fontWeight: 700, color: 'success.main' }}>Troco</Typography>
                    <Typography sx={{ fontWeight: 800, fontSize: 26, color: 'success.main', fontVariantNumeric: 'tabular-nums' }}>{brl(troco / 100)}</Typography>
                  </Stack>
                )}
              </Box>
            );
          })}

          <TextField size="small" label="Observação (opcional)" value={observacao} onChange={e => setObservacao(e.target.value)} placeholder="Ex.: troca combinada, presente…" slotProps={{ htmlInput: { maxLength: 200 } }} sx={{ bgcolor: 'background.paper' }} />
          {erro && <Alert severity="error" role="alert">{erro}</Alert>}
        </Stack>

        <Stack spacing={1.5} sx={{ p: { xs: 2, sm: 3 }, bgcolor: { md: 'rgba(46,37,32,.035)' }, borderLeft: { md: 1 }, borderColor: { md: 'marca.borda' } }}>
          {linhaAlvo ? (
            <>
              <Visor rotulo={rotuloAlvo} centavos={linhaAlvo[alvo!.campo]} />
              {alvo!.campo === 'recebido' && (
                <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                  <Button size="small" variant="outlined" onClick={() => { mudar(alvo!.i, { recebido: linhaAlvo.valor }); setAlvo(a => (a ? { ...a, novo: true } : a)); }} sx={{ bgcolor: 'background.paper' }}>Exato</Button>
                  {cedulasPara(linhaAlvo.valor).map(v => <Button key={v} size="small" variant="outlined" onClick={() => { mudar(alvo!.i, { recebido: v }); setAlvo(a => (a ? { ...a, novo: true } : a)); }} sx={{ bgcolor: 'background.paper', fontVariantNumeric: 'tabular-nums' }}>{brl(v / 100)}</Button>)}
                </Stack>
              )}
              <Teclado aoTeclar={teclar} />
            </>
          ) : linhaPix ? (
            <QrPix chave={pix.chave} cidade={pix.cidade} nome={identidade.nome} valor={linhaPix.valor / 100} />
          ) : (
            <Stack spacing={1} sx={{ flex: 1, alignItems: 'center', justifyContent: 'center', textAlign: 'center', color: 'text.secondary', py: 4 }}>
              <Payments sx={{ fontSize: 40, color: 'marca.borda-forte' }} />
              <Typography sx={{ fontWeight: 600, color: 'marca.marrom-950' }}>{linhas.length ? 'Toque num valor para mudar' : 'Escolha a forma ao lado'}</Typography>
              <Typography variant="body2">Dinheiro abre o teclado para o valor recebido e calcula o troco. Pix mostra o QR com o valor.</Typography>
            </Stack>
          )}
          {linhaAlvo && linhaPix && <QrPix chave={pix.chave} cidade={pix.cidade} nome={identidade.nome} valor={linhaPix.valor / 100} compacto />}
        </Stack>
      </Box>

      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ flexShrink: 0, alignItems: { sm: 'center' }, gap: 2, borderTop: 1, borderColor: 'marca.borda', bgcolor: 'background.paper', px: { xs: 2, sm: 3 }, py: 1.75 }}>
        <Stack direction="row" sx={{ gap: 3, flex: 1, justifyContent: { xs: 'space-between', sm: 'flex-start' } }}>
          <Numero rotulo="Total" valor={brl(total)} />
          <Numero rotulo="Pago" valor={brl(c.pago)} />
          <Numero rotulo={c.sobra > 0 ? 'Passou' : c.troco > 0 ? 'Troco' : 'Falta'} valor={brl(c.sobra || c.falta || c.troco)} cor={c.sobra > 0 ? 'error.main' : c.falta > 0 ? 'secondary.main' : 'success.main'} />
        </Stack>
        <Button ref={confirmarRef} variant="contained" color="success" size="large" disabled={!c.ok || pendente} loading={pendente} loadingPosition="start" startIcon={<Check />} onClick={() => confirmar(pagamentos, observacao)}
          sx={{ height: 58, px: 4, fontSize: 17, fontWeight: 800, borderRadius: 3, minWidth: { sm: 320 } }}>
          {pendente ? 'Registrando…' : c.ok ? `Confirmar ${brl(total)} · Enter` : motivo}
        </Button>
      </Stack>
    </Dialog>
  );
}

function Situacao({ c, vazio }: { c: ReturnType<typeof conferirPagamentos>; vazio: boolean }) {
  if (vazio) return null;
  const [texto, cor] = c.ok ? [c.troco > 0 ? `Troco ${brl(c.troco)}` : 'Pagamento fechado', '#7fc35a'] : c.sobra > 0 ? [`Passou ${brl(c.sobra)}`, '#ff8a75'] : [`Falta ${brl(c.falta)}`, '#f2c26b'];
  return <Box sx={{ display: { xs: 'none', sm: 'block' }, px: 1.5, py: 0.75, borderRadius: 99, border: `1px solid ${cor}`, color: cor, fontWeight: 700, fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>{texto}</Box>;
}

function Numero({ rotulo, valor, cor }: { rotulo: string; valor: string; cor?: string }) {
  return (
    <Box>
      <Typography sx={{ fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'text.secondary' }}>{rotulo}</Typography>
      <Typography sx={{ fontWeight: 800, fontSize: 20, color: cor, fontVariantNumeric: 'tabular-nums' }}>{valor}</Typography>
    </Box>
  );
}

/** QR do Pix com o valor (BR Code estático). Sem chave em Configurações, explica onde cadastrar. */
function QrPix({ chave, cidade, nome, valor, compacto = false }: { chave: string; cidade: string; nome: string; valor: number; compacto?: boolean }) {
  const [imagem, setImagem] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  const codigo = useMemo(() => (chave ? payloadPix({ chave, nome, cidade, valor }) : ''), [chave, nome, cidade, valor]);
  useEffect(() => {
    if (!codigo) return;
    let vivo = true;
    QRCode.toDataURL(codigo, { margin: 1, width: compacto ? 180 : 260, errorCorrectionLevel: 'M', color: { dark: '#2e2520', light: '#ffffff' } }).then(u => { if (vivo) setImagem(u); }).catch(() => {});
    return () => { vivo = false; };
  }, [codigo, compacto]);
  if (!chave) {
    return (
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', bgcolor: 'background.paper', border: 1, borderColor: 'marca.borda', borderRadius: 3, p: 1.5 }}>
        <QrCode2 sx={{ color: 'text.secondary' }} />
        <Typography variant="body2" color="text.secondary">Para mostrar o QR do Pix com o valor, o gestor cadastra a chave Pix em Configurações → Pagamentos e caixa.</Typography>
      </Stack>
    );
  }
  return (
    <Stack spacing={1} sx={{ alignItems: 'center', bgcolor: 'background.paper', border: 1, borderColor: 'marca.borda', borderRadius: 3, p: compacto ? 1.5 : 2.5, textAlign: 'center' }}>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', color: '#16917a' }}><Pix fontSize="small" /><Typography sx={{ fontWeight: 700 }}>Pix de {brl(valor)}</Typography></Stack>
      {imagem ? <Box component="img" src={imagem} alt={`QR do Pix de ${brl(valor)}`} sx={{ width: compacto ? 160 : 230, height: compacto ? 160 : 230, borderRadius: 2 }} /> : <Box sx={{ width: compacto ? 160 : 230, height: compacto ? 160 : 230, bgcolor: 'marca.bege', borderRadius: 2 }} />}
      {!compacto && <Typography variant="caption" color="text.secondary">A cliente aponta a câmera do app do banco. Confira o Pix recebido antes de confirmar.</Typography>}
      <Button size="small" startIcon={<ContentCopy />} onClick={() => navigator.clipboard?.writeText(codigo).then(() => setCopiado(true), () => {})}>{copiado ? 'Copiado ✓' : 'Copiar Pix copia e cola'}</Button>
    </Stack>
  );
}

/** Venda registrada: troco em destaque, comprovante (WhatsApp, impressora de 80 mm, copiar) e nova venda (Enter). */
export function VendaConcluida({ codigo, total, troco, comprovante, telefone, nomeCliente, pedidoId, autorizadoPor, novaVenda }: {
  codigo: string; total: number; troco: number; comprovante: string; telefone: string | null; nomeCliente: string | null; pedidoId: string; autorizadoPor?: string | null; novaVenda: () => void;
}) {
  const { identidade } = usePage().props;
  const [fone, setFone] = useState(telefone ? formatarTelefone(telefone) : '');
  const [copiado, setCopiado] = useState(false);
  const valido = fone.replace(/\D/g, '').length >= 10;
  return (
    <Dialog open onClose={novaVenda} fullWidth maxWidth="xs" slotProps={{ paper: { 'aria-label': 'Venda registrada', sx: { bgcolor: 'marca.creme', borderRadius: 4, overflow: 'hidden' } } }}>
      <Box sx={{ bgcolor: 'success.main', color: '#fff', textAlign: 'center', pt: 3.5, pb: 3, px: 3 }}>
        <Box sx={{ mx: 'auto', width: 68, height: 68, borderRadius: '50%', bgcolor: 'rgba(255,255,255,.18)', display: 'grid', placeItems: 'center', animation: 'surgir .45s cubic-bezier(.2,1.4,.4,1)', '@keyframes surgir': { from: { transform: 'scale(.3)', opacity: 0 }, to: { transform: 'scale(1)', opacity: 1 } } }}><Check sx={{ fontSize: 40 }} /></Box>
        <Typography sx={{ mt: 1.5, fontSize: 12, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', opacity: 0.85 }}>Venda registrada · {codigo}</Typography>
        <Typography sx={{ fontWeight: 800, fontSize: 38, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>{brl(total)}</Typography>
        {nomeCliente && <Typography sx={{ opacity: 0.9 }}>{nomeCliente}</Typography>}
        {autorizadoPor && <Chip size="small" label={`Desconto autorizado por ${autorizadoPor}`} sx={{ mt: 1, bgcolor: 'rgba(255,255,255,.2)', color: '#fff' }} />}
      </Box>
      <Stack spacing={2.5} sx={{ p: 3 }}>
        {troco > 0 && (
          <Box sx={{ textAlign: 'center', border: 2, borderColor: 'success.main', borderRadius: 3, py: 1.5 }}>
            <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: '.14em', textTransform: 'uppercase', color: 'success.main' }}>Troco</Typography>
            <Typography sx={{ fontWeight: 800, fontSize: 42, lineHeight: 1.1, color: 'success.main', fontVariantNumeric: 'tabular-nums' }}>{brl(troco)}</Typography>
          </Box>
        )}
        <Stack spacing={1}>
          <Typography variant="body2" color="text.secondary">Comprovante para a cliente</Typography>
          <Stack direction="row" spacing={1}>
            <TextField size="small" value={fone} onChange={e => setFone(formatarTelefone(e.target.value))} placeholder="WhatsApp da cliente" slotProps={{ htmlInput: { inputMode: 'tel', 'aria-label': 'WhatsApp da cliente' } }} sx={{ flex: 1, bgcolor: 'background.paper' }} />
            <Button data-acao="comprovante" component="a" href={valido ? linkWhatsApp(fone, comprovante) : undefined} target="_blank" rel="noopener" disabled={!valido} variant="contained" color="whatsapp" startIcon={<WhatsApp />}>Enviar</Button>
          </Stack>
          <Stack direction="row" spacing={1}>
            <Button size="small" startIcon={<Print />} onClick={() => imprimirComprovante(comprovante, identidade.nome, identidade.empresa)}>Imprimir (80 mm)</Button>
            <Button size="small" startIcon={<ContentCopy />} onClick={() => { navigator.clipboard?.writeText(comprovante).then(() => setCopiado(true), () => {}); }}>{copiado ? 'Copiado ✓' : 'Copiar'}</Button>
          </Stack>
        </Stack>
        <Stack spacing={1}>
          <Button autoFocus variant="contained" size="large" onClick={novaVenda} sx={{ height: 56, fontSize: 16, fontWeight: 800, borderRadius: 3 }}>Nova venda · Enter</Button>
          <Button href={`/painel/pedidos/${pedidoId}`} size="small" sx={{ color: 'text.secondary' }}>Ver a venda no painel</Button>
        </Stack>
      </Stack>
    </Dialog>
  );
}
