import { forwardRef, useState, type RefObject } from 'react';
import { Alert, Badge, Box, Button, Chip, IconButton, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { Add, Close, DeleteOutlined, LocalOfferOutlined, PauseCircleOutlined, Remove, ShoppingBagOutlined, VerifiedUserOutlined } from '@mui/icons-material';
import { FotoCheia } from '@/Components/loja/Vitrine';
import { Pessoa } from '@/Components/ui/Basicos';
import type { CalculoVenda, DescontoGeral, ProdutoCaixa, VarianteCaixa } from '@/lib/caixa';
import { brl, lerValor } from '@/lib/dinheiro';
import { BlocoCliente, type ClienteRef } from './Cliente';
import type { ClienteCaixa, ItemVenda, Venda } from './useVenda';

export type Previa = { ok: true; codigo: string; desconto: number; regra: string } | { ok: false; erro: string };
const rotulo = { fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'text.secondary' } as const;
const fmt = (n: number) => n.toFixed(2).replace('.', ',');

/** Venda atual (docs/32): peças, cliente, vendedora, desconto e cupom, totais e o botão de cobrar (F4). */
export function Ticket(p: {
  venda: Venda; porVariante: Map<number, { p: ProdutoCaixa; v: VarianteCaixa }>; calc: CalculoVenda; total: number; descontoCupom: number; previa: Previa | null;
  gestor: boolean; vendedores: { id: string; name: string }[] | null; cupons: boolean; limiteDesconto: number; acimaDoLimite: boolean; autorizado: boolean; precisaVendedor: boolean;
  mudar: (m: Partial<Venda>) => void; alterar: (id: number, delta: number) => void; remover: (id: number) => void; definirPreco: (id: number, preco: number | null) => void;
  limpar: () => void; guardar: () => void; cobrar: () => void; pedirAutorizacao: () => void; podeGuardar: boolean;
  clienteRef: RefObject<ClienteRef | null>; descontoRef: RefObject<HTMLInputElement | null>; fecharCelular?: () => void;
}) {
  const { venda, calc, total } = p;
  const linhas = venda.itens.filter(i => p.porVariante.has(i.varianteId));
  const pecas = linhas.reduce((a, i) => a + i.quantidade, 0);
  const economia = Math.max(0, calc.subtotal - total);
  const bloqueado = !linhas.length || (p.acimaDoLimite && !p.autorizado) || p.precisaVendedor;
  return (
    <Box component="aside" aria-label="Venda atual" sx={{ height: '100%', minHeight: 0, display: 'flex', flexDirection: 'column', bgcolor: 'background.paper' }}>
      <Stack direction="row" sx={{ flexShrink: 0, alignItems: 'center', gap: 1, px: 2, height: 56, borderBottom: 1, borderColor: 'marca.borda' }}>
        <Badge badgeContent={pecas} color="secondary" max={99}><ShoppingBagOutlined /></Badge>
        <Typography component="h2" sx={{ fontWeight: 800, fontSize: 17, flex: 1, ml: 0.5 }}>Venda atual</Typography>
        <Tooltip title={p.podeGuardar ? 'Pôr em espera e atender outra cliente (F7)' : 'Até 5 vendas em espera'}><span><IconButton onClick={p.guardar} disabled={!linhas.length || !p.podeGuardar} aria-label="Pôr a venda em espera"><PauseCircleOutlined /></IconButton></span></Tooltip>
        <Tooltip title="Limpar a venda"><span><IconButton onClick={p.limpar} disabled={!linhas.length} aria-label="Limpar a venda"><DeleteOutlined /></IconButton></span></Tooltip>
        {p.fecharCelular && <IconButton onClick={p.fecharCelular} aria-label="Voltar para as peças"><Close /></IconButton>}
      </Stack>

      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        <Box sx={{ px: 2, pt: 1.5, pb: 1 }}>
          <BlocoCliente ref={p.clienteRef} cliente={venda.cliente} escolher={(c: ClienteCaixa | null) => p.mudar({ cliente: c })} gestor={p.gestor} vendedorId={venda.vendedorId} />
        </Box>
        {linhas.length === 0 ? (
          <Stack spacing={1.25} sx={{ px: 3, py: 6, textAlign: 'center', color: 'text.secondary', alignItems: 'center' }}>
            <Box aria-hidden sx={{ width: 72, height: 72, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'marca.creme', color: 'secondary.main' }}><ShoppingBagOutlined sx={{ fontSize: 34 }} /></Box>
            <Typography sx={{ fontWeight: 700, color: 'marca.marrom-950' }}>Nenhuma peça ainda</Typography>
            <Typography variant="body2" sx={{ maxWidth: 260 }}>Passe o leitor na etiqueta, digite o código ou toque no tamanho de uma peça.</Typography>
          </Stack>
        ) : (
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {linhas.map(i => <LinhaVenda key={i.varianteId} item={i} info={p.porVariante.get(i.varianteId)!} precoFinal={calc.precos.get(i.varianteId) ?? 0} alterar={p.alterar} remover={p.remover} definirPreco={p.definirPreco} />)}
          </Box>
        )}
        {linhas.length > 0 && (
          <Stack spacing={1.5} sx={{ px: 2, py: 1.5 }}>
            {p.gestor && p.vendedores && (
              <TextField select size="small" label="Vendido por" value={venda.vendedorId} onChange={e => p.mudar({ vendedorId: e.target.value })} error={p.precisaVendedor}
                slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }} sx={{ bgcolor: 'background.paper' }}>
                <MenuItem value="">{venda.cliente ? 'Quem atende a cliente' : 'Escolha a vendedora'}</MenuItem>
                {p.vendedores.map(v => <MenuItem key={v.id} value={v.id}><Pessoa nome={v.name} id={v.id} /></MenuItem>)}
              </TextField>
            )}
            <Box sx={{ display: 'grid', gridTemplateColumns: p.cupons ? '1fr 1fr' : '1fr', gap: 1 }}>
              <DescontoGeralCampo key={venda.id} ref={p.descontoRef} geral={venda.geral} mudar={g => p.mudar({ geral: g })} />
              {p.cupons && (
                <TextField size="small" label="Cupom" value={venda.codigoCupom} onChange={e => p.mudar({ codigoCupom: e.target.value.toUpperCase().trim() })} placeholder="Código"
                  slotProps={{ htmlInput: { maxLength: 30 }, input: { startAdornment: <LocalOfferOutlined fontSize="small" sx={{ mr: 0.75, color: 'text.secondary' }} /> } }} sx={{ bgcolor: 'background.paper' }} />
              )}
            </Box>
            {venda.codigoCupom && p.previa && <Typography variant="caption" sx={{ color: p.previa.ok ? 'success.main' : 'error.main' }}>{p.previa.ok ? `Cupom ${p.previa.codigo}: ${p.previa.regra}` : `Cupom não aplicado: ${p.previa.erro}`}</Typography>}
          </Stack>
        )}
      </Box>

      <Stack spacing={0.75} sx={{ flexShrink: 0, borderTop: 1, borderColor: 'marca.borda', px: 2, pt: 1.5, pb: 2, bgcolor: 'marca.creme' }}>
        <Valor rotulo={`Peças (${pecas})`} valor={brl(calc.subtotal)} />
        {calc.desconto > 0 && <Valor rotulo={`Desconto (${String(Math.round(calc.descontoParte * 1000) / 10).replace('.', ',')}%)`} valor={`−${brl(calc.desconto)}`} cor="secondary.main" />}
        {p.descontoCupom > 0 && <Valor rotulo={`Cupom ${p.previa?.ok ? p.previa.codigo : ''}`} valor={`−${brl(p.descontoCupom)}`} cor="success.main" />}
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', pt: 0.75, borderTop: 1, borderColor: 'marca.borda' }}>
          <Box>
            <Typography sx={{ fontWeight: 800, fontSize: 16 }}>Total</Typography>
            {economia > 0 && <Typography sx={{ fontSize: 12, color: 'success.main', fontWeight: 600 }}>A cliente economiza {brl(economia)}</Typography>}
          </Box>
          <Typography sx={{ fontWeight: 800, fontSize: 34, lineHeight: 1, fontVariantNumeric: 'tabular-nums', color: 'marca.marrom-950' }}>{brl(total)}</Typography>
        </Stack>
        {p.acimaDoLimite && !p.autorizado && (
          <Alert severity="warning" sx={{ py: 0, alignItems: 'center' }} action={<Button color="inherit" size="small" startIcon={<VerifiedUserOutlined />} onClick={p.pedirAutorizacao}>Autorizar</Button>}>
            Desconto acima de {p.limiteDesconto}%: precisa do gestor ou do gerente.
          </Alert>
        )}
        {p.autorizado && venda.autorizacao && <Chip icon={<VerifiedUserOutlined />} color="success" variant="outlined" label={`Autorizado por ${venda.autorizacao.gestor} até ${String(Math.round(venda.autorizacao.ate * 1000) / 10).replace('.', ',')}%`} sx={{ alignSelf: 'flex-start' }} />}
        {p.precisaVendedor && linhas.length > 0 && <Typography variant="caption" color="secondary.main">Escolha quem fez a venda.</Typography>}
        <Button variant="contained" size="large" disabled={bloqueado} onClick={p.cobrar}
          sx={{ mt: 0.5, height: 60, fontSize: 18, fontWeight: 800, borderRadius: 3, boxShadow: bloqueado ? 'none' : '0 14px 30px -14px rgba(46,37,32,.8)', justifyContent: 'space-between', px: 3 }}>
          <span>Cobrar</span>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>{linhas.length > 0 && <span style={{ fontVariantNumeric: 'tabular-nums' }}>{brl(total)}</span>}<Box component="kbd" sx={{ fontFamily: 'inherit', fontSize: 12, px: 0.75, py: 0.25, borderRadius: 1, bgcolor: 'rgba(255,255,255,.15)' }}>F4</Box></Stack>
        </Button>
      </Stack>
    </Box>
  );
}

function LinhaVenda({ item, info, precoFinal, alterar, remover, definirPreco }: {
  item: ItemVenda; info: { p: ProdutoCaixa; v: VarianteCaixa }; precoFinal: number; alterar: (id: number, d: number) => void; remover: (id: number) => void; definirPreco: (id: number, preco: number | null) => void;
}) {
  const { p, v } = info;
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState('');
  const [pct, setPct] = useState('');
  const porPct = (t: string) => { setPct(t); const n = lerValor(t); if (n >= 0 && n <= 100) setTexto(fmt(Math.round(p.preco * (100 - n)) / 100)); };
  const porPreco = (t: string) => { setTexto(t); const n = lerValor(t); if (n >= 0 && n <= p.preco) setPct(String(Math.round((1 - n / p.preco) * 1000) / 10).replace('.', ',')); };
  const combinado = item.precoCombinado != null && item.precoCombinado < p.preco;
  const aplicar = (preco: number | null) => { definirPreco(v.id, preco); setEditando(false); };
  const valorTexto = () => (lerValor(texto) >= 0 ? lerValor(texto) : null);
  const abrir = () => { const atual = item.precoCombinado ?? p.preco; setTexto(fmt(atual)); setPct(String(Math.round((1 - atual / p.preco) * 1000) / 10).replace('.', ',')); setEditando(e => !e); };
  return (
    <Box component="li" sx={{ px: 2, py: 1.25, borderTop: 1, borderColor: 'marca.borda', animation: 'entrar .25s ease', '@keyframes entrar': { from: { backgroundColor: 'rgba(94,138,53,.18)' }, to: { backgroundColor: 'transparent' } } }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: '46px 1fr auto', gap: 1.25, alignItems: 'center' }}>
        <Box sx={{ position: 'relative', aspectRatio: '3 / 4', bgcolor: 'marca.bege', borderRadius: 1.5, overflow: 'hidden' }}><FotoCheia src={p.imagem} /></Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography noWrap title={p.nome} sx={{ fontSize: 14, fontWeight: 600, color: 'marca.marrom-950' }}>{p.nome}</Typography>
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mt: 0.25 }}>
            <Chip size="small" label={v.tamanho} sx={{ height: 20, fontSize: 11, fontWeight: 800, bgcolor: 'marca.marrom-950', color: 'marca.creme' }} />
            {p.corNome && <Typography noWrap variant="caption" color="text.secondary">{p.corNome}</Typography>}
          </Stack>
          <Button size="small" onClick={abrir} sx={{ p: 0, mt: 0.25, minWidth: 0, fontSize: 12, color: combinado ? 'secondary.main' : 'text.secondary', textTransform: 'none' }}>
            {combinado ? <><s style={{ opacity: 0.6 }}>{brl(p.preco)}</s>&nbsp;{brl(item.precoCombinado!)} · mudar</> : <>{brl(p.preco)} · desconto</>}
          </Button>
        </Box>
        <Stack spacing={0.5} sx={{ alignItems: 'flex-end' }}>
          <Stack direction="row" aria-label="Quantidade" sx={{ alignItems: 'center', border: 1, borderColor: 'marca.borda-forte', borderRadius: 99, bgcolor: 'background.paper' }}>
            <IconButton size="small" onClick={() => (item.quantidade > 1 ? alterar(v.id, -1) : remover(v.id))} aria-label={item.quantidade > 1 ? 'Diminuir' : 'Tirar da venda'}>{item.quantidade > 1 ? <Remove fontSize="small" /> : <DeleteOutlined fontSize="small" />}</IconButton>
            <Box sx={{ minWidth: 22, textAlign: 'center', fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{item.quantidade}</Box>
            <IconButton size="small" disabled={item.quantidade >= v.disponivel} onClick={() => alterar(v.id, 1)} aria-label="Aumentar"><Add fontSize="small" /></IconButton>
          </Stack>
          <Typography sx={{ fontWeight: 800, fontSize: 15, fontVariantNumeric: 'tabular-nums' }}>{brl(precoFinal * item.quantidade)}</Typography>
        </Stack>
      </Box>
      {editando && (
        <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center', gap: 1, mt: 1, bgcolor: 'marca.creme', border: 1, borderColor: 'marca.borda', borderRadius: 2, p: 1 }}>
          <TextField size="small" autoFocus label="Desconto %" value={pct} onChange={e => porPct(e.target.value)} onKeyDown={e => e.key === 'Enter' && aplicar(valorTexto())} slotProps={{ htmlInput: { inputMode: 'decimal', 'aria-label': 'Desconto da peça em %' } }} sx={{ width: 104, bgcolor: 'background.paper' }} />
          <TextField size="small" label="ou preço R$" value={texto} onChange={e => porPreco(e.target.value)} onKeyDown={e => e.key === 'Enter' && aplicar(valorTexto())} slotProps={{ htmlInput: { inputMode: 'decimal', 'aria-label': 'Novo preço por peça' } }} sx={{ width: 120, bgcolor: 'background.paper' }} />
          <Button size="small" variant="contained" onClick={() => aplicar(valorTexto())}>Aplicar</Button>
          {combinado && <Button size="small" onClick={() => aplicar(null)} sx={{ color: 'text.secondary' }}>Voltar ao preço</Button>}
        </Stack>
      )}
    </Box>
  );
}

const DescontoGeralCampo = forwardRef<HTMLInputElement, { geral: DescontoGeral; mudar: (g: DescontoGeral) => void }>(function DescontoGeralCampo({ geral, mudar }, ref) {
  const [tipo, setTipo] = useState<'percentual' | 'valor'>(geral?.tipo ?? 'percentual');
  const [texto, setTexto] = useState(geral ? String(geral.valor).replace('.', ',') : '');
  const aplicar = (t: string, ti = tipo) => { setTexto(t); const n = lerValor(t); mudar(n > 0 ? { tipo: ti, valor: n } : null); };
  return (
    <TextField size="small" label="Desconto (F6)" inputRef={ref} value={texto} onChange={e => aplicar(e.target.value)} placeholder="0"
      slotProps={{ htmlInput: { inputMode: 'decimal', 'aria-label': 'Desconto na venda' }, input: { endAdornment: <Button size="small" onClick={() => { const t = tipo === 'percentual' ? 'valor' : 'percentual'; setTipo(t); aplicar(texto, t); }} aria-label="Trocar entre % e R$" sx={{ minWidth: 40, fontWeight: 800 }}>{tipo === 'percentual' ? '%' : 'R$'}</Button> } }}
      sx={{ bgcolor: 'background.paper' }} />
  );
});

function Valor({ rotulo: r, valor, cor }: { rotulo: string; valor: string; cor?: string }) {
  return <Stack direction="row" sx={{ justifyContent: 'space-between', fontSize: 14, color: cor ?? 'text.secondary' }}><span>{r}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{valor}</span></Stack>;
}

export { rotulo as rotuloCaixa };
