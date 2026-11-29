import { useState } from 'react';
import { router } from '@inertiajs/react';
import { Button, IconButton, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { ChevronLeft, ChevronRight } from '@mui/icons-material';

export type Periodo = { tipo: 'dia' | 'mes' | 'ano' | 'intervalo' | 'tudo'; mes: string | null; data: string | null; ano: string | null; de: string | null; ate: string | null; rotulo: string };

const hojeIso = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const somarDia = (d: string, n: number) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const somarMes = (m: string, n: number) => { const [a, b] = m.split('-').map(Number); const x = new Date(a, b - 1 + n, 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; };

/**
 * Filtro de período dos relatórios (docs/31): Dia, Mês, Ano, Intervalo e (onde vale) Tudo, com setas para o anterior
 * e o próximo. Mantém os outros filtros da página (`extra`, ex.: vendedor).
 */
export function SeletorPeriodo({ base, p, extra = {}, comTudo = false }: { base: string; p: Periodo; extra?: Record<string, string | null | undefined>; comTudo?: boolean }) {
  const hoje = hojeIso();
  const [de, setDe] = useState(p.de ?? `${hoje.slice(0, 8)}01`);
  const [ate, setAte] = useState(p.ate ?? hoje);
  const ir = (params: Record<string, string>) => {
    const q = Object.fromEntries(Object.entries({ ...extra, ...params }).filter(([, v]) => v != null && v !== '')) as Record<string, string>;
    router.get(base, q, { preserveScroll: true });
  };
  const trocarTipo = (t: Periodo['tipo']) => {
    if (t === 'dia') ir({ periodo: 'dia', data: hoje });
    else if (t === 'mes') ir({});
    else if (t === 'ano') ir({ periodo: 'ano', ano: hoje.slice(0, 4) });
    else if (t === 'intervalo') ir({ periodo: 'intervalo', de, ate });
    else ir({ periodo: 'tudo' });
  };
  const andar = (n: number) => {
    if (p.tipo === 'dia' && p.data) ir({ periodo: 'dia', data: somarDia(p.data, n) });
    if (p.tipo === 'mes' && p.mes) ir({ mes: somarMes(p.mes, n) });
    if (p.tipo === 'ano' && p.ano) ir({ periodo: 'ano', ano: String(Number(p.ano) + n) });
  };
  const noFim = (p.tipo === 'dia' && p.data === hoje) || (p.tipo === 'mes' && p.mes === hoje.slice(0, 7)) || (p.tipo === 'ano' && p.ano === hoje.slice(0, 4));
  const setas = p.tipo === 'dia' || p.tipo === 'mes' || p.tipo === 'ano';
  return (
    <Stack spacing={1} sx={{ alignItems: { xs: 'stretch', sm: 'flex-end' } }}>
      <ToggleButtonGroup exclusive size="small" value={p.tipo} onChange={(_, v) => v && trocarTipo(v)} aria-label="Período">
        <ToggleButton value="dia">Dia</ToggleButton>
        <ToggleButton value="mes">Mês</ToggleButton>
        <ToggleButton value="ano">Ano</ToggleButton>
        <ToggleButton value="intervalo">Intervalo</ToggleButton>
        {comTudo && <ToggleButton value="tudo">Tudo</ToggleButton>}
      </ToggleButtonGroup>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', justifyContent: { xs: 'space-between', sm: 'flex-end' }, flexWrap: p.tipo === 'intervalo' ? 'wrap' : 'nowrap', rowGap: 1 }}>
        {setas && <IconButton size="small" onClick={() => andar(-1)} aria-label="Período anterior" sx={{ border: 1, borderColor: 'divider' }}><ChevronLeft /></IconButton>}
        {p.tipo === 'dia' && <TextField type="date" size="small" value={p.data ?? hoje} onChange={e => e.target.value && ir({ periodo: 'dia', data: e.target.value })} slotProps={{ htmlInput: { max: hoje, 'aria-label': 'Dia' } }} sx={{ width: 170 }} />}
        {p.tipo === 'mes' && <TextField type="month" size="small" value={p.mes ?? hoje.slice(0, 7)} onChange={e => e.target.value && ir({ mes: e.target.value })} slotProps={{ htmlInput: { max: hoje.slice(0, 7), 'aria-label': 'Mês' } }} sx={{ width: 190 }} />}
        {p.tipo === 'ano' && <Typography sx={{ fontWeight: 700, minWidth: 64, textAlign: 'center' }}>{p.ano}</Typography>}
        {p.tipo === 'intervalo' && (
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
            <TextField type="date" size="small" label="De" value={de} onChange={e => setDe(e.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoje } }} />
            <TextField type="date" size="small" label="Até" value={ate} onChange={e => setAte(e.target.value)} slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: hoje } }} />
            <Button variant="contained" size="small" onClick={() => ir({ periodo: 'intervalo', de, ate })} disabled={!de || !ate}>Aplicar</Button>
          </Stack>
        )}
        {p.tipo === 'tudo' && <Typography variant="body2" color="text.secondary">Desde o início</Typography>}
        {setas && <IconButton size="small" onClick={() => andar(1)} disabled={noFim} aria-label="Próximo período" sx={{ border: 1, borderColor: 'divider' }}><ChevronRight /></IconButton>}
      </Stack>
    </Stack>
  );
}
