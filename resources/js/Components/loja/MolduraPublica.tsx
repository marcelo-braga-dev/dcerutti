import type { ReactNode } from 'react';
import { usePage } from '@inertiajs/react';
import { Box, Button, Stack } from '@mui/material';
import { ComTema } from '@/tema/ComTema';
import LojaLayout from '@/Layouts/LojaLayout';
import { LinkSimples } from './LinkSimples';
import { LARGURA } from './MenuLoja';
import { MovimentoLoja } from './Movimento';
import { RodapeLegal } from './RodapeLegal';

/**
 * Páginas abertas mesmo com o catálogo privado (Como funciona, Quem somos). Com acesso à loja, o topo e o rodapé de sempre;
 * sem acesso, só a marca, a entrada e os dados legais.
 */
export function MolduraPublica({ children }: { children: ReactNode }) {
  const { props: { loja, identidade, usuario }, url } = usePage();
  if (loja) return <LojaLayout>{children}</LojaLayout>;
  return (
    <ComTema area="loja">
      <MovimentoLoja>
        <Box sx={{ bgcolor: 'background.paper', minHeight: '100dvh' }}>
          <Box sx={{ maxWidth: LARGURA, mx: 'auto', px: 'clamp(20px, 5vw, 72px)' }}>
            <Stack component="header" direction="row" sx={{ height: 80, alignItems: 'center', justifyContent: 'space-between', borderBottom: 1, borderColor: 'divider' }}>
              <LinkSimples href="/" sx={{ display: 'flex' }}><Box component="img" src={identidade.logo.url} alt={identidade.nome} sx={{ height: 44 }} /></LinkSimples>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Button href="/quem-somos" aria-current={url.startsWith('/quem-somos') ? 'page' : undefined} sx={{ display: { xs: usuario ? 'inline-flex' : 'none', sm: 'inline-flex' } }}>Quem somos</Button>
                {!usuario && <Button href="/entrar">Entrar</Button>}
                {!usuario && <Button href="/cadastro" variant="outlined" sx={{ borderRadius: 2.5 }}>Criar conta</Button>}
              </Stack>
            </Stack>
            <main>{children}</main>
            <Box component="footer" sx={{ mt: { xs: 8, sm: 11 }, pb: 4 }}><RodapeLegal /></Box>
          </Box>
        </Box>
      </MovimentoLoja>
    </ComTema>
  );
}
