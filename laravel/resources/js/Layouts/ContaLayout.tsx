import type { ReactNode } from 'react';
import { usePage } from '@inertiajs/react';
import { motion } from 'motion/react';
import { Box, Stack, Typography } from '@mui/material';
import { ChatBubbleOutlined, HomeOutlined, LocalOfferOutlined } from '@mui/icons-material';
import { ComTema } from '@/tema/ComTema';
import { FONTE_TITULO } from '@/tema/tema';
import { MovimentoLoja, SUAVE } from '@/Components/loja/Movimento';

const VANTAGENS = [
  { icone: <LocalOfferOutlined />, titulo: 'Preços de quem é de casa', texto: 'Veja os preços e monte a sua sacola.' },
  { icone: <HomeOutlined />, titulo: 'Prove em casa', texto: 'Receba, experimente e pague só o que ficar.' },
  { icone: <ChatBubbleOutlined />, titulo: 'Gente de verdade', texto: 'Seu pedido vai direto para quem te atende no WhatsApp.' },
];

/**
 * Entrar, cadastro e senha (docs/30): no computador, a tela dividida, com a marca e as vantagens à esquerda e o
 * formulário à direita; no celular, a logo em cima e o formulário.
 */
export default function ContaLayout({ children }: { children: ReactNode }) {
  const { identidade } = usePage().props;
  return (
    <ComTema area="loja">
      <MovimentoLoja>
        <Box sx={{ minHeight: '100dvh', display: 'grid', gridTemplateColumns: { md: 'minmax(0, 1fr) minmax(0, 1fr)', xl: '1.1fr 1fr' }, bgcolor: 'background.paper' }}>
          <Box className="loja-grao" sx={{ position: 'relative', overflow: 'hidden', bgcolor: 'primary.main', color: 'marca.creme', px: { xs: 3, sm: 6, xl: 10 }, py: { xs: 4, md: 8 }, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 6, minHeight: { md: '100dvh' } }}>
            <Box aria-hidden sx={{ position: 'absolute', right: '-20%', top: '-15%', width: '80%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(circle, rgba(109,64,42,.7), rgba(109,64,42,0) 65%)', filter: 'blur(10px)' }} />
            <Box component="img" src={identidade.logoClara.url} alt={identidade.nome} sx={{ position: 'relative', width: { xs: 150, md: 190 }, height: 'auto', mx: { xs: 'auto', md: 0 } }} />
            <Box sx={{ position: 'relative', display: { xs: 'none', md: 'block' } }}>
              <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: SUAVE }}>
                <Typography sx={{ fontFamily: FONTE_TITULO, fontSize: 'clamp(2.75rem, 1.5rem + 3.4vw, 5rem)', lineHeight: 0.95, letterSpacing: '-0.03em', color: 'marca.creme' }}>
                  {identidade.slogan || identidade.nome}
                </Typography>
              </motion.div>
              <Stack spacing={2.5} sx={{ mt: 6, maxWidth: 440 }}>
                {VANTAGENS.map((v, i) => (
                  <motion.div key={v.titulo} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6, ease: SUAVE, delay: 0.25 + i * 0.1 }}>
                    <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                      <Box sx={{ width: 46, height: 46, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'rgba(246,242,236,.1)', color: 'marca.areia', flexShrink: 0 }}>{v.icone}</Box>
                      <Box>
                        <Typography sx={{ fontWeight: 600, color: 'marca.creme' }}>{v.titulo}</Typography>
                        <Typography sx={{ fontSize: 14, color: 'marca.areia' }}>{v.texto}</Typography>
                      </Box>
                    </Stack>
                  </motion.div>
                ))}
              </Stack>
            </Box>
            <Typography sx={{ position: 'relative', display: { xs: 'none', md: 'block' }, fontSize: 12, color: 'marca.areia' }}>© {new Date().getFullYear()} {identidade.nome}</Typography>
          </Box>
          <Box sx={{ display: 'flex', alignItems: { md: 'center' }, justifyContent: 'center', px: { xs: 2, sm: 4 }, py: { xs: 4, md: 8 } }}>
            <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: SUAVE, delay: 0.1 }} style={{ width: '100%', maxWidth: 460 }}>
              {children}
            </motion.div>
          </Box>
        </Box>
      </MovimentoLoja>
    </ComTema>
  );
}
