import { useState } from 'react';
import { Alert, Box, Button, Dialog, IconButton, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { Close, VerifiedUserOutlined } from '@mui/icons-material';
import { Pessoa } from '@/Components/ui/Basicos';
import { postJson } from '@/lib/http';
import type { Autorizacao } from './useVenda';

type Resposta = { ok: true; token: string; gestor: string; minutos: number } | { ok: false; erro: string };

/**
 * Autorização do gestor ou do gerente (docs/32): desconto acima do limite da vendedora. Quem autoriza escolhe o nome e digita a senha no
 * próprio caixa; a autorização vale para esta venda, até o desconto pedido, por alguns minutos.
 */
export function PedirAutorizacao({ gestores, desconto, limite, aoAutorizar, fechar }: {
  gestores: { id: string; name: string }[]; desconto: number; limite: number; aoAutorizar: (a: Autorizacao) => void; fechar: () => void;
}) {
  const [gestorId, setGestorId] = useState(gestores.length === 1 ? gestores[0].id : '');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, setPendente] = useState(false);
  const pct = Math.round(desconto * 1000) / 10;
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setPendente(true); setErro(null);
    const r = await postJson<Resposta>('/caixa/autorizacao', { gestorId, senha, desconto }).catch(() => ({ ok: false as const, erro: 'Sem conexão. Tente de novo.' }));
    setPendente(false);
    setSenha('');
    if (!r.ok) return setErro(r.erro);
    aoAutorizar({ token: r.token, gestor: r.gestor, ate: desconto, expira: Date.now() + r.minutos * 60_000 });
  };
  return (
    <Dialog open onClose={fechar} fullWidth maxWidth="xs" aria-label="Autorização de desconto" slotProps={{ paper: { component: 'form', onSubmit: enviar, sx: { bgcolor: 'marca.creme', borderRadius: 4, overflow: 'hidden' } } as object }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, px: 3, py: 2, bgcolor: 'marca.marrom-950', color: 'marca.creme' }}>
        <VerifiedUserOutlined />
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontWeight: 800, fontSize: 20 }}>Autorização de desconto</Typography>
          <Typography sx={{ fontSize: 13, color: 'marca.areia' }}>Desconto de {String(pct).replace('.', ',')}% · o limite é {limite}%</Typography>
        </Box>
        <IconButton onClick={fechar} aria-label="Fechar" sx={{ color: 'marca.creme' }}><Close /></IconButton>
      </Stack>
      <Stack spacing={2} sx={{ p: 3 }}>
        {gestores.length === 0 ? <Alert severity="warning">Nenhum gestor ou gerente ativo para autorizar.</Alert> : (
          <TextField select label="Quem autoriza" value={gestorId} onChange={e => setGestorId(e.target.value)} sx={{ bgcolor: 'background.paper' }}>
            {gestores.map(g => <MenuItem key={g.id} value={g.id}><Pessoa nome={g.name} id={g.id} /></MenuItem>)}
          </TextField>
        )}
        <TextField type="password" label="Senha de quem autoriza" value={senha} onChange={e => setSenha(e.target.value)} autoFocus autoComplete="off" slotProps={{ htmlInput: { 'aria-label': 'Senha de quem autoriza' } }} sx={{ bgcolor: 'background.paper' }} />
        <Typography variant="caption" color="text.secondary">Quem autoriza digita a própria senha. A autorização vale só para esta venda e fica registrada no acompanhamento da equipe.</Typography>
        {erro && <Alert severity="error">{erro}</Alert>}
        <Button type="submit" variant="contained" size="large" loading={pendente} disabled={!gestorId || !senha} sx={{ height: 52, fontWeight: 800, borderRadius: 3 }}>Autorizar</Button>
      </Stack>
    </Dialog>
  );
}
