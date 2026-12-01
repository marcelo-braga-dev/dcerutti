import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Avatar, Box, Button, Chip, IconButton, InputAdornment, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { Close, PersonAddAlt1, PersonSearch } from '@mui/icons-material';
import { formatarCpf } from '@/lib/cpf';
import { brl } from '@/lib/dinheiro';
import { getJson, postJson } from '@/lib/http';
import { formatarTelefone } from '@/lib/telefone';
import type { ClienteCaixa } from './useVenda';

type Resumo = { compras: number; gasto: number; ticketMedio: number; ultimaEm: string | null; tamanhos: string[] };
export type ClienteRef = { focar: () => void };

const iniciais = (n: string) => n.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase()).join('');
const haQuanto = (iso: string) => {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return d <= 0 ? 'hoje' : d === 1 ? 'ontem' : d < 30 ? `há ${d} dias` : d < 365 ? `há ${Math.round(d / 30)} ${Math.round(d / 30) === 1 ? 'mês' : 'meses'}` : `há ${Math.round(d / 365)} ${Math.round(d / 365) === 1 ? 'ano' : 'anos'}`;
};

/**
 * Cliente da venda (docs/32): buscar por nome, WhatsApp ou CPF; cadastro rápido; ou sem identificar (consumidor final).
 * Escolhida, mostra quantas compras, quanto gasta, a última compra e os tamanhos que mais leva.
 */
export const BlocoCliente = forwardRef<ClienteRef, { cliente: ClienteCaixa | null; escolher: (c: ClienteCaixa | null) => void; gestor: boolean; vendedorId: string }>(
  function BlocoCliente({ cliente, escolher, gestor, vendedorId }, ref) {
    const [q, setQ] = useState('');
    const [achados, setAchados] = useState<ClienteCaixa[]>([]);
    const [novo, setNovo] = useState(false);
    const [nome, setNome] = useState('');
    const [fone, setFone] = useState('');
    const [cpf, setCpf] = useState('');
    const [erro, setErro] = useState<string | null>(null);
    const [pendente, setPendente] = useState(false);
    const [resumo, setResumo] = useState<Resumo | null>(null);
    const campo = useRef<HTMLInputElement>(null);
    useImperativeHandle(ref, () => ({ focar: () => { if (cliente) escolher(null); setTimeout(() => campo.current?.focus(), 30); } }), [cliente, escolher]);

    useEffect(() => {
      if (q.trim().length < 2) return;
      let vivo = true;
      const t = setTimeout(() => getJson<ClienteCaixa[]>(`/caixa/clientes?q=${encodeURIComponent(q)}`).then(r => { if (vivo) setAchados(r); }).catch(() => {}), 220);
      return () => { vivo = false; clearTimeout(t); };
    }, [q]);
    useEffect(() => {
      setResumo(null);
      if (!cliente) return;
      let vivo = true;
      getJson<Resumo>(`/caixa/clientes/${cliente.id}`).then(r => { if (vivo && 'compras' in r) setResumo(r); }).catch(() => {});
      return () => { vivo = false; };
    }, [cliente]);

    if (cliente) {
      return (
        <Box sx={{ borderRadius: 3, border: 1, borderColor: 'rgba(94,107,67,.35)', bgcolor: 'rgba(94,107,67,.07)', p: 1.25 }}>
          <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
            <Avatar sx={{ width: 38, height: 38, bgcolor: 'success.main', fontSize: 15, fontWeight: 700 }}>{iniciais(cliente.nome)}</Avatar>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography noWrap sx={{ fontWeight: 700, fontSize: 15 }}>{cliente.nome}</Typography>
              <Typography noWrap variant="caption" color="text.secondary" component="div">{cliente.telefone}{gestor && cliente.vendedor ? ` · ${cliente.vendedor}` : ''}</Typography>
            </Box>
            <Tooltip title="Trocar a cliente (F3)"><IconButton size="small" onClick={() => escolher(null)} aria-label="Trocar a cliente"><Close fontSize="small" /></IconButton></Tooltip>
          </Stack>
          {resumo && (
            <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.75, mt: 1 }}>
              {resumo.compras === 0 ? <Chip size="small" label="Primeira compra" color="success" /> : <>
                <Chip size="small" label={`${resumo.compras} ${resumo.compras === 1 ? 'compra' : 'compras'} · ${brl(resumo.gasto)}`} sx={{ bgcolor: 'background.paper' }} />
                <Chip size="small" label={`Ticket ${brl(resumo.ticketMedio)}`} sx={{ bgcolor: 'background.paper' }} />
                {resumo.ultimaEm && <Chip size="small" label={`Última ${haQuanto(resumo.ultimaEm)}`} sx={{ bgcolor: 'background.paper' }} />}
                {resumo.tamanhos.length > 0 && <Chip size="small" label={`Veste ${resumo.tamanhos.join(' · ')}`} sx={{ bgcolor: 'background.paper', fontWeight: 700 }} />}
              </>}
            </Stack>
          )}
        </Box>
      );
    }
    if (novo) {
      return (
        <Paper component="form" variant="outlined" sx={{ p: 1.5, display: 'grid', gap: 1, bgcolor: 'marca.creme', borderRadius: 3 }} onSubmit={async (e: React.FormEvent) => {
          e.preventDefault();
          setErro(null); setPendente(true);
          const r = await postJson<{ ok: true; cliente: ClienteCaixa } | { ok: false; erro: string }>('/caixa/clientes', { nome, telefone: fone, cpf, vendedorId: gestor ? vendedorId || undefined : undefined })
            .catch(() => ({ ok: false as const, erro: 'Sem conexão. Tente de novo.' }));
          setPendente(false);
          if (!r.ok) return setErro(r.erro);
          escolher(r.cliente);
          setNovo(false); setNome(''); setFone(''); setCpf('');
        }}>
          <Typography sx={{ fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'text.secondary' }}>Cadastro rápido</Typography>
          <TextField size="small" autoFocus value={nome} onChange={e => setNome(e.target.value)} placeholder="Nome" sx={{ bgcolor: 'background.paper' }} />
          <TextField size="small" value={fone} onChange={e => setFone(formatarTelefone(e.target.value))} placeholder="WhatsApp (49) 99999-9999" slotProps={{ htmlInput: { inputMode: 'tel' } }} sx={{ bgcolor: 'background.paper' }} />
          <TextField size="small" value={cpf} onChange={e => setCpf(formatarCpf(e.target.value))} placeholder="CPF (opcional)" slotProps={{ htmlInput: { inputMode: 'numeric', 'aria-label': 'CPF (opcional)' } }} sx={{ bgcolor: 'background.paper' }} />
          {erro && <Typography variant="caption" color="error.main">{erro}</Typography>}
          <Stack direction="row" spacing={1}><Button type="submit" variant="contained" loading={pendente} sx={{ flex: 1 }}>Cadastrar e usar</Button><Button onClick={() => setNovo(false)}>Cancelar</Button></Stack>
        </Paper>
      );
    }
    return (
      <Box sx={{ position: 'relative' }}>
        <TextField size="small" fullWidth inputRef={campo} value={q} onChange={e => setQ(e.target.value)} placeholder="Cliente: nome, WhatsApp ou CPF (F3)"
          onKeyDown={e => { if (e.key === 'Enter' && achados.length === 1) { escolher(achados[0]); setQ(''); setAchados([]); } if (e.key === 'Escape') setQ(''); }}
          slotProps={{ htmlInput: { 'aria-label': 'Buscar cliente' }, input: { startAdornment: <InputAdornment position="start"><PersonSearch fontSize="small" /></InputAdornment>, endAdornment: <InputAdornment position="end"><Tooltip title="Cadastrar cliente nova"><IconButton size="small" onClick={() => setNovo(true)} aria-label="Cadastrar cliente nova"><PersonAddAlt1 fontSize="small" /></IconButton></Tooltip></InputAdornment> } }}
          sx={{ bgcolor: 'background.paper' }} />
        {q.trim().length < 2 && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5, ml: 0.5 }}>Sem escolher, a venda vai para o consumidor final.</Typography>}
        {q.trim().length >= 2 && (
          <Paper elevation={8} sx={{ position: 'absolute', zIndex: 10, left: 0, right: 0, top: '100%', mt: 0.5, maxHeight: 280, overflowY: 'auto', borderRadius: 2 }}>
            {achados.map(c => (
              <Box key={c.id} component="button" type="button" onClick={() => { escolher(c); setQ(''); setAchados([]); }} sx={{ display: 'flex', gap: 1.25, alignItems: 'center', width: '100%', textAlign: 'left', px: 1.5, py: 1, border: 0, bgcolor: 'transparent', cursor: 'pointer', fontFamily: 'inherit', '&:hover, &:focus-visible': { bgcolor: 'marca.creme' } }}>
                <Avatar sx={{ width: 30, height: 30, fontSize: 12, bgcolor: 'marca.bege', color: 'marca.marrom-950' }}>{iniciais(c.nome)}</Avatar>
                <Box sx={{ minWidth: 0 }}><Typography noWrap sx={{ fontSize: 14 }}>{c.nome}</Typography><Typography variant="caption" color="text.secondary">{c.telefone}{gestor ? ` · ${c.vendedor}` : ''}</Typography></Box>
              </Box>
            ))}
            <Button fullWidth startIcon={<PersonAddAlt1 />} onClick={() => { setNovo(true); setNome(/\d/.test(q) ? '' : q); setFone(/\d/.test(q) ? formatarTelefone(q) : ''); setQ(''); }} sx={{ justifyContent: 'flex-start', px: 1.5, py: 1.25, borderTop: 1, borderColor: 'divider', borderRadius: 0, color: 'secondary.main' }}>Cadastrar “{q.trim()}”</Button>
          </Paper>
        )}
      </Box>
    );
  },
);
