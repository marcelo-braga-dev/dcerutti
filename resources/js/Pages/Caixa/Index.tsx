import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { Box, Button, Chip, IconButton, InputAdornment, Snackbar, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { Close, QrCodeScanner, Search, TrendingUp } from '@mui/icons-material';
import { ComTema } from '@/tema/ComTema';
import { BotaoWhatsApp, JanelaWhatsApp } from '@/Components/painel/JanelaWhatsApp';
import { SinalEquipe } from '@/Components/painel/SinalEquipe';
import { CardCaixa, FiltrosDoCaixa } from '@/Components/caixa/Produtos';
import { Cobrar, VendaConcluida } from '@/Components/caixa/Cobrar';
import { Ticket, type Previa } from '@/Components/caixa/Ticket';
import { Topo } from '@/Components/caixa/Topo';
import { AbrirTurno, FecharTurno, MovimentoTurno, PainelTurno, type TurnoResumo } from '@/Components/caixa/Turno';
import { PedirAutorizacao } from '@/Components/caixa/Autorizacao';
import { Atalhos } from '@/Components/caixa/Atalhos';
import type { ClienteRef } from '@/Components/caixa/Cliente';
import { bip } from '@/Components/caixa/som';
import { useLeitorCodigo } from '@/Components/caixa/useLeitorCodigo';
import { MAX_ESPERA, novoId, useVenda, type Venda } from '@/Components/caixa/useVenda';
import { agruparModelos, calcularVenda, dentroDoLimite, FILTROS_CAIXA, filtrarCaixa, mensagemComprovante, porCodigo, type FiltrosCaixa, type Pagamento, type ProdutoCaixa, type VarianteCaixa } from '@/lib/caixa';
import { formatarDataHora } from '@/lib/datas';
import { brl } from '@/lib/dinheiro';
import { postJson } from '@/lib/http';
import { confirmar as pedirConfirmacao } from '@/lib/confirmar';

type Concluida = { pedidoId: string; codigo: string; total: number; troco: number; comprovante: string; telefone: string | null; nomeCliente: string | null; autorizadoPor: string | null };
type Props = {
  produtos: ProdutoCaixa[]; vendedores: { id: string; name: string }[] | null; gestores: { id: string; name: string }[]; limiteDesconto: number; parcelasMax: number; cupons: boolean;
  pix: { chave: string; cidade: string }; resumo: { total: number; vendas: number }; turno: TurnoResumo | null; fundoSugerido: number | null;
};
type Janela = 'cobrar' | 'painelTurno' | 'sangria' | 'suprimento' | 'fechar' | 'autorizacao' | 'atalhos' | null;
type Resposta = { ok: true; pedidoId: string; codigo: string; total: number; troco: number; telefone: string | null; nomeCliente: string | null; nomeVendedor: string; subtotal: number; desconto: number; itens: { nome: string; tamanho: string; quantidade: number; preco: number }[]; cupom: { codigo: string; desconto: number } | null; pagamentos: Pagamento[]; autorizadoPor: string | null } | { ok: false; erro: string };

const POR_VEZ = 48;

/**
 * Caixa da loja física (docs/22 e docs/32). O catálogo inteiro vem do servidor e a busca e os filtros rodam aqui, na hora.
 * A venda (e as em espera) ficam no navegador. O turno controla a gaveta; o servidor confere tudo ao registrar.
 */
export default function Caixa({ produtos, vendedores, gestores, limiteDesconto, parcelasMax, cupons, pix, resumo, turno: turnoInicial, fundoSugerido }: Props) {
  const { usuario } = usePage().props;
  const gestor = !!usuario?.permissoes.verTudo;
  const v = useVenda(usuario?.id);
  const venda = v.atual;
  const [turno, setTurno] = useState<TurnoResumo | null>(turnoInicial);
  useEffect(() => setTurno(turnoInicial), [turnoInicial]);
  const [f, setF] = useState<FiltrosCaixa>(FILTROS_CAIXA);
  const busca = useDeferredValue(f.q);
  const [mostrar, setMostrar] = useState(POR_VEZ);
  const [janela, setJanela] = useState<Janela>(null);
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, setPendente] = useState(false);
  const [concluida, setConcluida] = useState<Concluida | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; em: number } | null>(null);
  const [verVenda, setVerVenda] = useState(false);
  const chaveCobranca = useRef<string>('');
  const campo = useRef<HTMLInputElement>(null);
  const clienteRef = useRef<ClienteRef>(null);
  const descontoRef = useRef<HTMLInputElement>(null);
  const avisar = (texto: string) => setAviso({ texto, em: Date.now() });

  const porVariante = useMemo(() => {
    const m = new Map<number, { p: ProdutoCaixa; v: VarianteCaixa }>();
    for (const p of produtos) for (const x of p.variantes) m.set(x.id, { p, v: x });
    return m;
  }, [produtos]);
  const r = useMemo(() => filtrarCaixa(produtos, { ...f, q: busca }), [produtos, f, busca]);
  const modelos = useMemo(() => agruparModelos(r.produtos), [r.produtos]);
  const maisVendidas = useMemo(() => agruparModelos([...produtos].filter(p => p.vendidos > 0 && p.variantes.some(x => x.disponivel > 0)).sort((a, b) => b.vendidos - a.vendidos).slice(0, 24)).slice(0, 9), [produtos]);
  const semFiltro = !busca.trim() && !f.genero && !f.categoria && !f.tamanho && !f.cor && !f.preco && !f.promo;
  const naVenda = useMemo(() => new Map(venda.itens.map(i => [i.varianteId, i.quantidade])), [venda.itens]);
  const linhas = venda.itens.filter(i => porVariante.has(i.varianteId));
  const calc = calcularVenda(linhas.map(i => ({ varianteId: i.varianteId, quantidade: i.quantidade, preco: porVariante.get(i.varianteId)!.p.preco, precoCombinado: i.precoCombinado })), venda.geral);
  const descontoCupom = previa?.ok && venda.codigoCupom ? previa.desconto : 0;
  const total = Math.max(0, Math.round((calc.total - descontoCupom) * 100) / 100);
  const pecas = linhas.reduce((a, i) => a + i.quantidade, 0);
  const acimaDoLimite = !dentroDoLimite(calc.descontoParte, limiteDesconto, !!usuario?.permissoes.desconto);
  const autorizado = !!venda.autorizacao && venda.autorizacao.expira > Date.now() && calc.descontoParte <= venda.autorizacao.ate + 1e-9;
  const precisaVendedor = gestor && !venda.vendedorId && !venda.cliente;
  const podeCobrar = linhas.length > 0 && (!acimaDoLimite || autorizado) && !precisaVendedor;
  const resumir = useCallback((x: Venda) => {
    const ls = x.itens.filter(i => porVariante.has(i.varianteId));
    const c = calcularVenda(ls.map(i => ({ varianteId: i.varianteId, quantidade: i.quantidade, preco: porVariante.get(i.varianteId)!.p.preco, precoCombinado: i.precoCombinado })), x.geral);
    return { pecas: ls.reduce((a, i) => a + i.quantidade, 0), total: c.total };
  }, [porVariante]);

  const adicionar = useCallback((p: ProdutoCaixa, x: VarianteCaixa) => {
    if (!v.adicionar(x.id, x.disponivel)) { bip.erro(); return avisar(`Sem mais estoque de ${p.nome} · ${x.tamanho}`); }
    bip.ok();
    avisar(`+1 ${p.nome} · ${x.tamanho}`);
  }, [v]);
  const porCodigoLido = useCallback((codigo: string) => {
    const achado = porCodigo(produtos, codigo);
    if (achado) return adicionar(achado.produto, achado.variante);
    bip.erro();
    avisar(`Código ${codigo} não encontrado no catálogo`);
  }, [produtos, adicionar]);

  // Prévia do cupom no servidor (preços já com o desconto da vendedora).
  const chaveCupom = cupons && venda.codigoCupom && linhas.length ? JSON.stringify([venda.codigoCupom, venda.cliente?.id, venda.geral, linhas]) : '';
  useEffect(() => {
    if (!chaveCupom) { setPrevia(null); return; }
    let vivo = true;
    const t = setTimeout(() => postJson<Previa>('/caixa/cupom', { codigo: venda.codigoCupom, clienteId: venda.cliente?.id ?? null, linhas, descontoGeral: venda.geral }).then(x => { if (vivo) setPrevia(x); }).catch(() => {}), 300);
    return () => { vivo = false; clearTimeout(t); };
  }, [chaveCupom]); // eslint-disable-line react-hooks/exhaustive-deps

  const abrirCobrar = useCallback(() => {
    if (!podeCobrar || !turno) return;
    chaveCobranca.current = novoId();
    setErro(null);
    setJanela('cobrar');
  }, [podeCobrar, turno]);
  const guardar = useCallback(() => {
    if (!linhas.length) return;
    if (v.guardar()) { avisar('Venda em espera. Retome pelo botão ⏸ no topo.'); setTimeout(() => campo.current?.focus(), 30); }
    else avisar(`Já há ${MAX_ESPERA} vendas em espera.`);
  }, [linhas.length, v]);
  const limpar = async () => { if (await pedirConfirmacao({ titulo: 'Limpar a venda atual?', texto: 'As peças saem da venda (nada foi cobrado ainda).', acao: 'Limpar venda', perigo: true })) v.limpar(); };

  useLeitorCodigo({ ativo: !!turno && !janela && !concluida, aoLer: porCodigoLido, aoDigitar: t => { if (t === '?') { setJanela('atalhos'); return; } campo.current?.focus(); setF(x => ({ ...x, q: t })); setMostrar(POR_VEZ); } });

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (janela || concluida || !turno) return;
      const mapa: Record<string, () => void> = {
        F2: () => { campo.current?.focus(); campo.current?.select(); },
        F3: () => { setVerVenda(true); clienteRef.current?.focar(); },
        F4: abrirCobrar,
        F6: () => { setVerVenda(true); setTimeout(() => descontoRef.current?.focus(), 30); },
        F7: guardar,
        F9: () => setJanela('painelTurno'),
      };
      if (mapa[e.key]) { e.preventDefault(); mapa[e.key](); }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [janela, concluida, turno, abrirCobrar, guardar]);

  const aoEnter = () => {
    const achado = porCodigo(produtos, f.q);
    if (achado) { adicionar(achado.produto, achado.variante); setF(x => ({ ...x, q: '' })); return; }
    const so = r.produtos.length === 1 ? r.produtos[0] : null;
    const tamanhos = so?.variantes.filter(x => x.disponivel > 0) ?? [];
    if (so && tamanhos.length === 1) { adicionar(so, tamanhos[0]); setF(x => ({ ...x, q: '' })); return; }
    if (/^\d{3,14}$/.test(f.q.trim()) && !r.produtos.length) { bip.erro(); avisar(`Código ${f.q.trim()} não encontrado`); }
  };

  const recarregar = () => router.reload({ only: ['produtos', 'resumo', 'turno', 'fundoSugerido'] });
  const confirmar = async (pagamentos: Pagamento[], observacao: string) => {
    setErro(null);
    setPendente(true);
    const res = await postJson<Resposta>('/caixa/vendas', {
      chave: chaveCobranca.current, linhas: linhas.map(i => ({ varianteId: i.varianteId, quantidade: i.quantidade, precoCombinado: i.precoCombinado })),
      descontoGeral: venda.geral, clienteId: venda.cliente?.id ?? null, cupom: previa?.ok && venda.codigoCupom ? previa.codigo : undefined, pagamentos,
      vendedorId: venda.vendedorId || undefined, observacao: observacao || undefined, autorizacao: autorizado ? venda.autorizacao!.token : undefined,
    }).catch(() => ({ ok: false as const, erro: 'Sem conexão com o servidor. Confira a internet e toque em confirmar de novo: a venda não é registrada duas vezes.' }));
    setPendente(false);
    if (!res.ok) {
      bip.erro();
      setErro(res.erro);
      if (/caixa (está|foi) fechado/i.test(res.erro)) recarregar();
      return;
    }
    bip.venda();
    const comprovante = mensagemComprovante({ codigo: res.codigo, nomeCliente: res.nomeCliente, nomeVendedor: res.nomeVendedor, quando: formatarDataHora(new Date()), itens: res.itens, subtotal: res.subtotal, desconto: res.desconto, cupom: res.cupom, total: res.total, pagamentos: res.pagamentos, troco: res.troco }, brl);
    setJanela(null);
    setConcluida({ pedidoId: res.pedidoId, codigo: res.codigo, total: res.total, troco: res.troco, comprovante, telefone: res.telefone, nomeCliente: res.nomeCliente, autorizadoPor: res.autorizadoPor });
    v.limpar();
    setPrevia(null);
    recarregar();
  };
  const novaVenda = () => { setConcluida(null); setVerVenda(false); setTimeout(() => campo.current?.focus(), 50); };

  const categoriasRapidas = r.contagens.categorias.slice(0, 8);

  return (
    <ComTema area="painel">
      <Head title="Caixa" />
      <Box sx={{ height: '100dvh', display: 'flex', flexDirection: 'column', bgcolor: 'marca.creme' }}>
        <Topo turno={turno} resumo={resumo} espera={v.espera} resumir={resumir} retomar={v.retomar} descartar={v.descartar} abrirTurno={() => setJanela('painelTurno')} abrirAtalhos={() => setJanela('atalhos')} />

        <Box sx={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: { lg: 'minmax(0,1fr) 420px', xl: 'minmax(0,1fr) 460px' } }}>
          <Box component="section" aria-label="Peças" sx={{ minHeight: 0, display: 'flex', flexDirection: 'column' }}>
            <Stack spacing={1.25} sx={{ flexShrink: 0, px: { xs: 1.5, lg: 2.5 }, pt: 1.75, pb: 1.25, borderBottom: 1, borderColor: 'marca.borda' }}>
              <TextField name="q" inputRef={campo} autoFocus value={f.q} onChange={e => { setF(x => ({ ...x, q: e.target.value })); setMostrar(POR_VEZ); }}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); aoEnter(); } if (e.key === 'Escape') { setF(x => ({ ...x, q: '' })); campo.current?.blur(); } }}
                placeholder="Passe o leitor, digite o código da etiqueta, nome, referência ou cor…" autoComplete="off"
                slotProps={{
                  htmlInput: { 'aria-label': 'Buscar peça ou digitar o código' },
                  input: {
                    startAdornment: <InputAdornment position="start"><Search /></InputAdornment>,
                    endAdornment: (
                      <InputAdornment position="end">
                        {f.q ? <IconButton aria-label="Limpar a busca" onClick={() => { setF(x => ({ ...x, q: '' })); campo.current?.focus(); }}><Close /></IconButton>
                          : <Tooltip title="O leitor de código funciona em qualquer lugar da tela"><Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', color: 'text.secondary', pr: 0.5 }}><QrCodeScanner fontSize="small" /><Box component="kbd" sx={{ fontFamily: 'inherit', fontSize: 12, px: 0.75, borderRadius: 1, border: 1, borderColor: 'marca.borda-forte' }}>F2</Box></Stack></Tooltip>}
                      </InputAdornment>
                    ),
                    sx: { height: 54, fontSize: 17, bgcolor: 'background.paper', borderRadius: 3 },
                  },
                }} />
              <FiltrosDoCaixa f={f} c={r.contagens} mudar={m => { setF(x => ({ ...x, ...m })); setMostrar(POR_VEZ); }} />
            </Stack>
            <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: { xs: 1.5, lg: 2.5 }, py: 2, pb: { xs: 14, lg: 3 } }}>
              {semFiltro ? (
                <Stack spacing={2.5}>
                  {categoriasRapidas.length > 0 && (
                    <Box>
                      <Typography sx={{ fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: 'text.secondary', mb: 1 }}>Categorias</Typography>
                      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                        {categoriasRapidas.map(c => <Chip key={c.valor} label={`${c.rotulo} · ${c.n}`} clickable onClick={() => { setF(x => ({ ...x, categoria: c.valor })); setMostrar(POR_VEZ); }} sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'marca.borda', fontWeight: 600, height: 36, borderRadius: 99, px: 0.5 }} />)}
                      </Stack>
                    </Box>
                  )}
                  {maisVendidas.length > 0 && (
                    <Box>
                      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', mb: 1 }}><TrendingUp fontSize="small" color="secondary" /><Typography sx={{ fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: 'text.secondary' }}>Mais vendidas · 90 dias</Typography></Stack>
                      <Box sx={{ display: 'grid', gridTemplateColumns: { sm: '1fr 1fr', xl: 'repeat(3, 1fr)' }, gap: 1, alignItems: 'start' }}>
                        {maisVendidas.map(m => <CardCaixa key={m.chave} m={m} naVenda={naVenda} adicionar={adicionar} />)}
                      </Box>
                    </Box>
                  )}
                  {!maisVendidas.length && (
                    <Stack spacing={1} sx={{ py: 8, alignItems: 'center', textAlign: 'center', color: 'text.secondary' }}>
                      <QrCodeScanner sx={{ fontSize: 44, color: 'marca.borda-forte' }} />
                      <Typography sx={{ fontWeight: 700, fontSize: 18, color: 'marca.marrom-950' }}>Passe o leitor ou digite o código da etiqueta</Typography>
                      <Typography variant="body2">ou busque pelo nome, referência ou cor.</Typography>
                    </Stack>
                  )}
                </Stack>
              ) : (
                <>
                  <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 1.25, fontSize: 13, color: 'text.secondary' }}>
                    <span>{modelos.length.toLocaleString('pt-BR')} {modelos.length === 1 ? 'modelo' : 'modelos'} · {r.produtos.length.toLocaleString('pt-BR')} {r.produtos.length === 1 ? 'cor' : 'cores'}</span>
                    <Box component="span" sx={{ display: { xs: 'none', lg: 'inline' } }}>Enter com o código põe direto na venda</Box>
                  </Stack>
                  {r.produtos.length === 0 ? (
                    <Typography sx={{ py: 8, textAlign: 'center', color: 'text.secondary' }}>Nenhuma peça com esses filtros. {f.disponivel && <Button size="small" onClick={() => setF(x => ({ ...x, disponivel: false }))}>Ver também as esgotadas</Button>}</Typography>
                  ) : (
                    <Box sx={{ display: 'grid', gridTemplateColumns: { sm: '1fr 1fr', xl: 'repeat(3, 1fr)' }, gap: 1, alignItems: 'start' }}>
                      {modelos.slice(0, mostrar).map(m => <CardCaixa key={m.chave} m={m} naVenda={naVenda} adicionar={adicionar} />)}
                    </Box>
                  )}
                  {modelos.length > mostrar && <Box sx={{ mt: 3, textAlign: 'center' }}><Button variant="outlined" onClick={() => setMostrar(m => m + POR_VEZ)}>Mostrar mais ({modelos.length - mostrar})</Button></Box>}
                </>
              )}
            </Box>
          </Box>

          <Box sx={{ display: { xs: verVenda ? 'block' : 'none', lg: 'block' }, position: { xs: 'fixed', lg: 'static' }, inset: 0, zIndex: 40, minHeight: 0, borderLeft: { lg: 1 }, borderColor: { lg: 'marca.borda' }, boxShadow: { lg: '-12px 0 30px -24px rgba(46,37,32,.5)' } }}>
            <Ticket venda={venda} porVariante={porVariante} calc={calc} total={total} descontoCupom={descontoCupom} previa={previa} gestor={gestor} vendedores={vendedores} cupons={cupons}
              limiteDesconto={limiteDesconto} acimaDoLimite={acimaDoLimite} autorizado={autorizado} precisaVendedor={precisaVendedor}
              mudar={m => v.mudar(m)} alterar={(id, d) => v.alterar(id, d, porVariante.get(id)?.v.disponivel ?? 0)} remover={v.remover} definirPreco={v.definirPreco}
              limpar={limpar} guardar={guardar} cobrar={abrirCobrar} pedirAutorizacao={() => setJanela('autorizacao')} podeGuardar={v.espera.length < MAX_ESPERA}
              clienteRef={clienteRef} descontoRef={descontoRef} fecharCelular={verVenda ? () => setVerVenda(false) : undefined} />
          </Box>
        </Box>

        {!verVenda && (
          <Button onClick={() => setVerVenda(true)} variant="contained" sx={{ display: { xs: 'flex', lg: 'none' }, position: 'fixed', left: 12, right: 12, bottom: 12, zIndex: 30, height: 58, justifyContent: 'space-between', boxShadow: 8, borderRadius: 3, px: 2.5 }}>
            <span>Venda · {pecas} {pecas === 1 ? 'peça' : 'peças'}</span><Box component="span" sx={{ fontWeight: 800, fontSize: 20, fontVariantNumeric: 'tabular-nums' }}>{brl(total)}</Box>
          </Button>
        )}
        <Snackbar open={!!aviso} key={aviso?.em} autoHideDuration={2000} onClose={() => setAviso(null)} message={aviso?.texto} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} sx={{ bottom: { xs: 96, lg: 32 } }} />

        {!turno && <AbrirTurno sugerido={fundoSugerido ?? 0} aoAbrir={t => { setTurno(t); avisar('Caixa aberto. Boas vendas!'); setTimeout(() => campo.current?.focus(), 50); }} voltar={() => router.visit('/painel')} />}
        {janela === 'cobrar' && <Cobrar total={total} parcelasMax={parcelasMax} pix={pix} pendente={pendente} erro={erro} confirmar={confirmar} fechar={() => setJanela(null)} />}
        {concluida && <VendaConcluida {...concluida} novaVenda={novaVenda} />}
        {janela === 'painelTurno' && turno && <PainelTurno turno={turno} gestor={gestor} acao={a => setJanela(a)} fechar={() => setJanela(null)} />}
        {(janela === 'sangria' || janela === 'suprimento') && <MovimentoTurno tipoInicial={janela} aoSalvar={t => { setTurno(t); setJanela('painelTurno'); avisar('Registrado.'); }} fechar={() => setJanela('painelTurno')} />}
        {janela === 'fechar' && turno && <FecharTurno turno={turno} aoFechar={() => { setJanela(null); setTurno(null); recarregar(); }} fechar={() => setJanela('painelTurno')} />}
        {janela === 'autorizacao' && <PedirAutorizacao gestores={gestores} desconto={calc.descontoParte} limite={limiteDesconto} aoAutorizar={a => { v.mudar({ autorizacao: a }); setJanela(null); bip.ok(); avisar(`Desconto autorizado por ${a.gestor}.`); }} fechar={() => setJanela(null)} />}
        {janela === 'atalhos' && <Atalhos fechar={() => setJanela(null)} />}
        <SinalEquipe />
        <JanelaWhatsApp />
      </Box>
    </ComTema>
  );
}
