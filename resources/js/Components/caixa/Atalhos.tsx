import { Box, Dialog, IconButton, Stack, Typography } from '@mui/material';
import { Close, Keyboard } from '@mui/icons-material';

const ATALHOS: [string, string][] = [
  ['F2', 'Buscar peça (ou só começar a digitar)'],
  ['Leitor / código + Enter', 'Põe a peça direto na venda'],
  ['F3', 'Cliente'],
  ['F4', 'Cobrar'],
  ['F6', 'Desconto na venda'],
  ['F7', 'Pôr a venda em espera'],
  ['F9', 'Turno do caixa (sangria, suprimento, fechar)'],
  ['Alt + 1 … 4', 'No cobrar: Pix, Débito, Crédito, Dinheiro'],
  ['Enter', 'No cobrar: confirmar · na venda concluída: nova venda'],
  ['Esc', 'Fecha a janela aberta ou limpa a busca'],
  ['?', 'Esta ajuda'],
];

export function Atalhos({ fechar }: { fechar: () => void }) {
  return (
    <Dialog open onClose={fechar} fullWidth maxWidth="sm" aria-label="Atalhos do teclado" slotProps={{ paper: { sx: { bgcolor: 'marca.creme', borderRadius: 4 } } }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, px: 3, pt: 2.5, pb: 1 }}>
        <Keyboard color="secondary" />
        <Typography sx={{ fontWeight: 800, fontSize: 20, flex: 1 }}>Atalhos do caixa</Typography>
        <IconButton onClick={fechar} aria-label="Fechar"><Close /></IconButton>
      </Stack>
      <Box component="dl" sx={{ m: 0, px: 3, pb: 3, display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 2, rowGap: 1.25, alignItems: 'center' }}>
        {ATALHOS.map(([k, d]) => (
          <Box key={k} sx={{ display: 'contents' }}>
            <Box component="dt" sx={{ justifySelf: 'start' }}>
              {k.split(' + ').map((p, i) => <Box key={p} component="span">{i > 0 && ' + '}<Box component="kbd" sx={{ px: 1, py: 0.25, borderRadius: 1, border: 1, borderBottomWidth: 3, borderColor: 'marca.borda-forte', bgcolor: 'background.paper', fontFamily: 'inherit', fontSize: 13, fontWeight: 700 }}>{p}</Box></Box>)}
            </Box>
            <Box component="dd" sx={{ m: 0, fontSize: 14 }}>{d}</Box>
          </Box>
        ))}
      </Box>
    </Dialog>
  );
}
