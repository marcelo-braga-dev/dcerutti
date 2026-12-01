import type { ReactNode } from 'react';
import { router } from '@inertiajs/react';
import { Box, Button, Chip, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';

export type Opcao = { rotulo: string; href: string; ativo: boolean; n?: number };

/** Caixa de filtros do painel (src/components/painel/filtros.tsx): linhas de opções e o "limpar". */
export function PainelFiltros({ limpar, children }: { limpar?: string | null; children: ReactNode }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, mb: 2, display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'flex-end' }}>
      {children}
      {limpar && <Button href={limpar} size="small" sx={{ ml: 'auto' }}>Limpar filtros</Button>}
    </Paper>
  );
}

export function LinhaFiltro({ rotulo, opcoes }: { rotulo: string; opcoes: Opcao[] }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5, fontWeight: 600 }}>{rotulo}</Typography>
      <Stack direction="row" sx={{ gap: 0.75, flexWrap: 'wrap' }}>
        {opcoes.map(o => (
          <Chip key={o.href} component="a" href={o.href} clickable label={o.n != null ? `${o.rotulo} · ${o.n}` : o.rotulo} color={o.ativo ? 'primary' : 'default'} variant={o.ativo ? 'filled' : 'outlined'} size="small" />
        ))}
      </Stack>
    </Box>
  );
}

/**
 * O mesmo filtro em lista suspensa (ocupa uma linha só): cada opção é um endereço, como nos chips de `LinhaFiltro`.
 * Destacado quando a opção escolhida não é a primeira (o "todos").
 */
export function SeletorFiltro({ rotulo, opcoes, largura = 190, compacto = false }: { rotulo: string; opcoes: Opcao[]; largura?: number; compacto?: boolean }) {
  const atual = opcoes.find(o => o.ativo) ?? opcoes[0];
  const mexido = atual !== opcoes[0];
  return (
    <TextField select size="small" label={rotulo} value={atual?.href ?? ''} onChange={e => router.visit(e.target.value, { preserveScroll: true })}
      sx={{ width: largura, bgcolor: 'background.paper', borderRadius: compacto ? 2 : undefined, ...(compacto ? { '& .MuiInputBase-root': { height: 38, fontSize: 14, borderRadius: 2 } } : {}), '& .MuiOutlinedInput-notchedOutline': mexido ? { borderColor: 'primary.main', borderWidth: 2 } : {} }}>
      {opcoes.map(o => <MenuItem key={o.href} value={o.href}>{o.rotulo}{o.n != null && <Box component="span" sx={{ ml: 'auto', pl: 1.5, color: 'text.secondary', fontSize: 13 }}>{o.n}</Box>}</MenuItem>)}
    </TextField>
  );
}
