import type { ReactNode } from 'react';
import { Box, Card, Typography } from '@mui/material';

/** Cartão de ajuste do perfil: o que é, à esquerda, e os campos à direita. */
export function Secao({ titulo, texto, children }: { titulo: string; texto: ReactNode; children: ReactNode }) {
  return (
    <Card variant="outlined" component="section" aria-label={titulo} sx={{ px: { xs: 2, sm: 3 }, py: 3, display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: '280px minmax(0, 1fr)' }, columnGap: 5, rowGap: 2.5, alignItems: 'start' }}>
      <Box>
        <Typography component="h2" variant="h6" sx={{ fontSize: 17, mb: 0.5 }}>{titulo}</Typography>
        <Typography variant="body2" color="text.secondary">{texto}</Typography>
      </Box>
      <Box sx={{ minWidth: 0, maxWidth: 720 }}>{children}</Box>
    </Card>
  );
}
