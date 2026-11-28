import { usePage } from '@inertiajs/react';
import { alpha, Box, Stack, Typography, useTheme } from '@mui/material';
import { LocalShippingOutlined } from '@mui/icons-material';
import { motion } from 'motion/react';
import { brl } from '@/lib/dinheiro';
import { SUAVE } from './Movimento';

/**
 * Quanto falta para o frete grátis, com a barra enchendo (mini sacola e sacola). Some quando a loja não cobra frete ou
 * não tem frete grátis. `compacta`: versão da mini sacola.
 */
export function BarraFreteGratis({ subtotal, compacta = false }: { subtotal: number; compacta?: boolean }) {
  const { loja } = usePage().props;
  const tema = useTheme();
  const limite = loja?.frete?.gratisAcima ?? 0;
  if (!limite) return null;
  const falta = Math.max(0, limite - subtotal);
  const ganhou = falta <= 0.004;
  const pct = Math.min(100, (subtotal / limite) * 100);
  return (
    <Box sx={{ borderRadius: 3, bgcolor: ganhou ? alpha(tema.palette.success.main, 0.1) : 'background.default', px: compacta ? 1.75 : 2, py: compacta ? 1.25 : 1.75 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <LocalShippingOutlined sx={{ fontSize: compacta ? 18 : 20, color: ganhou ? 'success.main' : 'secondary.main' }} />
        <Typography sx={{ fontSize: compacta ? 13 : 14, fontWeight: 500, color: ganhou ? 'success.main' : 'marca.marrom-900' }}>
          {ganhou ? <>Você ganhou <strong>frete grátis</strong>.</> : <>Faltam <strong>{brl(falta)}</strong> para o frete grátis.</>}
        </Typography>
      </Stack>
      <Box sx={{ mt: 1, height: 6, borderRadius: 2.5, bgcolor: 'marca.bege', overflow: 'hidden' }} role="progressbar" aria-label="Caminho até o frete grátis" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: SUAVE }} style={{ height: '100%', borderRadius: 2.5, background: `linear-gradient(90deg, ${alpha(tema.palette.success.main, 0.65)}, ${tema.palette.success.main})` }} />
      </Box>
    </Box>
  );
}
