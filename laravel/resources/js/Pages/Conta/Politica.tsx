import { Fragment } from 'react';
import { Head, usePage } from '@inertiajs/react';
import { Box, Container, Link, Stack, Typography } from '@mui/material';
import { ComTema } from '@/tema/ComTema';
import { FONTE_TITULO } from '@/tema/tema';
import { RodapeLegal } from '@/Components/loja/RodapeLegal';

/** Trocas e devoluções e Termos de uso (docs/31, L2). "## " abre um título; linha em branco separa parágrafos. */
export default function Politica({ titulo, texto }: { titulo: string; texto: string; proprio: boolean }) {
  const { identidade } = usePage().props;
  const blocos = texto.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
  return (
    <ComTema area="loja">
      <Head title={titulo} />
      <Box sx={{ bgcolor: 'background.paper', minHeight: '100dvh' }}>
        <Container maxWidth="md" sx={{ py: { xs: 4, sm: 7 }, display: 'grid', gap: 3, lineHeight: 1.75 }}>
          <Link href="/" underline="none" sx={{ width: 'fit-content' }}><Box component="img" src={identidade.logo.url} alt={identidade.nome} sx={{ height: 44 }} /></Link>
          <Box>
            <Typography sx={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'secondary.main' }}>{identidade.nome}</Typography>
            <Typography component="h1" sx={{ fontFamily: FONTE_TITULO, fontSize: { xs: 34, sm: 44 }, color: 'marca.marrom-950', mt: 0.5, lineHeight: 1.05 }}>{titulo}</Typography>
          </Box>
          <Stack spacing={1.75}>
            {blocos.map((b, i) => (
              <Fragment key={i}>
                {b.split('\n').map((linha, j) => linha.startsWith('## ')
                  ? <Typography key={j} component="h2" sx={{ fontFamily: FONTE_TITULO, fontSize: 22, color: 'marca.marrom-950', mt: i ? 2 : 0 }}>{linha.slice(3)}</Typography>
                  : <Typography key={j} sx={{ color: 'marca.marrom-900' }}>{linha}</Typography>)}
              </Fragment>
            ))}
          </Stack>
          <RodapeLegal />
        </Container>
      </Box>
    </ComTema>
  );
}
