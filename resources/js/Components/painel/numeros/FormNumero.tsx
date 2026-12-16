import { useForm } from '@inertiajs/react';
import { Box, Button, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { Check } from '@mui/icons-material';
import { CORES_NUMERO, type CorNumero } from '@/lib/cor-numero';
import { formatarTelefone } from '@/lib/telefone';

/** Cadastro e edição de um número da loja (D-31). */
export function FormNumero({ numero, sugerida = 'verde', aoConcluir }: { numero?: { id: number; telefone: string; apelido: string; cor: CorNumero; observacao: string | null }; sugerida?: CorNumero; aoConcluir?: () => void }) {
  const form = useForm({ telefone: numero ? formatarTelefone(numero.telefone) : '', apelido: numero?.apelido ?? '', cor: numero?.cor ?? sugerida, observacao: numero?.observacao ?? '' });
  const e = form.errors as Record<string, string>;
  const enviar = (ev: React.FormEvent) => {
    ev.preventDefault();
    const op = { preserveScroll: true, onSuccess: () => aoConcluir?.() };
    if (numero) form.put(`/painel/numeros/${numero.id}`, op); else form.post('/painel/numeros', op);
  };
  return (
    <Stack component="form" spacing={2} noValidate onSubmit={enviar}>
      <TextField name="telefone" label="WhatsApp" type="tel" placeholder="(49) 99999-9999" value={form.data.telefone} onChange={x => form.setData('telefone', formatarTelefone(x.target.value))} error={!!e.telefone} helperText={e.telefone} />
      <TextField name="apelido" label="Nome do número" placeholder="Loja Centro" value={form.data.apelido} onChange={x => form.setData('apelido', x.target.value)} error={!!e.apelido} helperText={e.apelido ?? 'Como a equipe reconhece este número.'} />
      <Box role="radiogroup" aria-labelledby="cor-do-numero">
        <Typography id="cor-do-numero" sx={{ fontSize: 14, fontWeight: 600 }}>Cor no WhatsApp do painel</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>O chat fica nesta cor quando a equipe usa o número.</Typography>
        <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1 }}>
          {(Object.keys(CORES_NUMERO) as CorNumero[]).map(x => {
            const [nome, hex] = CORES_NUMERO[x];
            const marcada = form.data.cor === x;
            return (
              <Tooltip key={x} title={nome} arrow>
                <Box component="label" sx={{ position: 'relative', width: 40, height: 40, borderRadius: '50%', bgcolor: hex, color: '#fff', display: 'grid', placeItems: 'center', cursor: 'pointer', boxShadow: marcada ? `0 0 0 3px #fffdf9, 0 0 0 5px ${hex}` : 'none', '&:has(:focus-visible)': { outline: '3px solid', outlineColor: 'text.primary', outlineOffset: 6 } }}>
                  <Box component="input" type="radio" name="cor" value={x} checked={marcada} onChange={() => form.setData('cor', x)} aria-label={nome} sx={{ position: 'absolute', inset: 0, m: 0, opacity: 0, cursor: 'pointer' }} />
                  {marcada && <Check fontSize="small" />}
                </Box>
              </Tooltip>
            );
          })}
        </Stack>
        {e.cor && <Box sx={{ color: 'error.main', fontSize: 13, mt: 0.5 }}>{e.cor}</Box>}
      </Box>
      <TextField name="observacao" label="Observação (opcional)" multiline minRows={2} placeholder="Chip na gaveta do caixa, celular da loja…" value={form.data.observacao} onChange={x => form.setData('observacao', x.target.value)} error={!!e.observacao} helperText={e.observacao} />
      {e.erro && <Box sx={{ color: 'error.main', fontSize: 14 }}>{e.erro}</Box>}
      <Box><Button type="submit" variant="contained" loading={form.processing}>{numero ? 'Salvar' : 'Cadastrar número'}</Button></Box>
    </Stack>
  );
}
