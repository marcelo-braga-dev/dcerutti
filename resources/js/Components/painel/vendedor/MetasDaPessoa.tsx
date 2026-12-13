import { useRef } from 'react';
import { useForm } from '@inertiajs/react';
import { Box, Button, Stack, TextField, Typography } from '@mui/material';
import { Etiqueta } from '@/Components/ui/Basicos';
import { Secao } from '@/Components/painel/vendedor/Secao';
import type { PessoaDaEquipe } from '@/Components/painel/vendedor/tipos';
import { nomeDoMes } from '@/lib/datas';
import { brl } from '@/lib/dinheiro';

const paraCampo = (valor: number) => (valor ? String(valor).replace('.', ',') : '');

/** Metas mensais de quem tem carteira: definir a de um mês e corrigir as já cadastradas. */
export function MetasDaPessoa({ pessoa: v, meta, vendido, mes }: { pessoa: PessoaDaEquipe; meta: number; vendido: number; mes: string }) {
  const form = useForm({ mes, valor: paraCampo(meta) });
  const campoValor = useRef<HTMLInputElement>(null);
  const e = form.errors as Record<string, string>;
  const editar = (m: { mes: string; valor: number }) => { form.clearErrors(); form.setData({ mes: m.mes, valor: paraCampo(m.valor) }); campoValor.current?.focus(); };
  return (
    <Stack spacing={2}>
      <Secao titulo="Definir meta" texto={`Em ${nomeDoMes(mes).toLowerCase()}: ${brl(vendido)} vendidos, ${meta ? `meta de ${brl(meta)}` : 'sem meta'}.`}>
        <Box component="form" noValidate onSubmit={ev => { ev.preventDefault(); form.post(`/painel/vendedores/${v.id}/metas`, { preserveScroll: true }); }}
          sx={{ display: 'grid', gridTemplateColumns: { sm: '1fr 1fr auto' }, gap: 1.5, alignItems: 'start' }}>
          <TextField name="mes" label="Mês" type="month" value={form.data.mes} onChange={ev => form.setData('mes', ev.target.value)} error={!!e.mes} helperText={e.mes} slotProps={{ inputLabel: { shrink: true } }} />
          <TextField name="valor" label="Meta (R$)" placeholder="15000" inputRef={campoValor} value={form.data.valor} onChange={ev => form.setData('valor', ev.target.value)} error={!!e.valor} helperText={e.valor ?? 'Use 0 para ficar sem meta.'} slotProps={{ htmlInput: { inputMode: 'decimal' } }} />
          <Button type="submit" variant="contained" loading={form.processing}>Salvar</Button>
        </Box>
      </Secao>
      <Secao titulo="Metas cadastradas" texto="Mês sem meta própria usa a meta mais recente antes dele.">
        {v.metas.length === 0 ? <Typography variant="body2" color="text.secondary">Nenhuma meta cadastrada.</Typography> : (
          <Box sx={{ '& > * + *': { borderTop: '1px solid', borderColor: 'divider' } }}>
            {v.metas.map(m => (
              <Stack key={m.id} direction="row" sx={{ py: 1, alignItems: 'center', gap: 1.5 }}>
                <Stack direction="row" sx={{ flex: 1, gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>{nomeDoMes(m.mes)}{m.mes === mes && <Etiqueta cor="cinza">Este mês</Etiqueta>}</Stack>
                <Box sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{m.valor ? brl(m.valor) : 'Sem meta'}</Box>
                <Button size="small" onClick={() => editar(m)} aria-label={`Editar a meta de ${nomeDoMes(m.mes)}`}>Editar</Button>
              </Stack>
            ))}
          </Box>
        )}
      </Secao>
    </Stack>
  );
}
