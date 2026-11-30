import { useSyncExternalStore } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { WarningAmberRounded } from '@mui/icons-material';

/**
 * Confirmação própria (docs/31, P2), no lugar do `window.confirm` do navegador: diz o que vai acontecer, com o botão
 * da ação em vermelho quando ela é perigosa. `await confirmar({...})` devolve true se a pessoa confirmou.
 */
export type PedidoConfirmacao = { titulo: string; texto?: string; acao?: string; perigo?: boolean; cancelar?: string };

type Estado = (PedidoConfirmacao & { responder: (sim: boolean) => void }) | null;
let estado: Estado = null;
const ouvintes = new Set<() => void>();
const mudar = (novo: Estado) => { estado = novo; ouvintes.forEach(o => o()); };

export function confirmar(p: PedidoConfirmacao): Promise<boolean> {
  estado?.responder(false);
  return new Promise(resolve => mudar({ ...p, responder: (sim: boolean) => { mudar(null); resolve(sim); } }));
}

/** Montado uma vez (ComTema), mostra a confirmação pedida. */
export function DialogoConfirmacao() {
  const p = useSyncExternalStore(cb => { ouvintes.add(cb); return () => { ouvintes.delete(cb); }; }, () => estado, () => null);
  return (
    <Dialog open={!!p} onClose={() => p?.responder(false)} maxWidth="xs" fullWidth role="alertdialog" aria-labelledby="confirmacao-titulo"
      slotProps={{ paper: { sx: { borderRadius: 3, p: 0.5 } } }}>
      {p && (
        <>
          <DialogTitle id="confirmacao-titulo" sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start', pb: 1 }}>
            {p.perigo && <Box sx={{ width: 40, height: 40, flexShrink: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'rgba(184,70,47,.1)', color: 'error.main' }}><WarningAmberRounded /></Box>}
            <Box sx={{ pt: p.perigo ? 0.75 : 0, fontSize: 18, fontWeight: 700, lineHeight: 1.3 }}>{p.titulo}</Box>
          </DialogTitle>
          {p.texto && <DialogContent sx={{ pl: p.perigo ? 9.5 : 3 }}><Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-line', lineHeight: 1.6 }}>{p.texto}</Typography></DialogContent>}
          <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
            <Button onClick={() => p.responder(false)} sx={{ color: 'text.secondary' }}>{p.cancelar ?? 'Voltar'}</Button>
            <Button autoFocus variant="contained" color={p.perigo ? 'error' : 'primary'} data-confirmar onClick={() => p.responder(true)} sx={{ px: 2.5 }}>{p.acao ?? 'Confirmar'}</Button>
          </DialogActions>
        </>
      )}
    </Dialog>
  );
}
