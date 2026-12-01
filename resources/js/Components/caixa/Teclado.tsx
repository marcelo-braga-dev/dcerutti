import { useEffect } from 'react';
import { Box, ButtonBase, Typography } from '@mui/material';
import { BackspaceOutlined } from '@mui/icons-material';
import { brl } from '@/lib/dinheiro';

/**
 * Digitação de valor como na maquininha (docs/32): os dígitos entram pelos centavos — 1, 5, 0, 0 = R$ 15,00. `centavos`
 * é o valor atual; `substituir` faz o próximo dígito começar do zero (campo recém-escolhido).
 */
export function digitar(centavos: number, tecla: string, substituir: boolean): number {
  const base = substituir ? 0 : centavos;
  if (tecla === '⌫') return Math.floor(base / 10);
  if (tecla === 'C') return 0;
  const n = Number(`${base}${tecla}`);
  return Number.isFinite(n) && n <= 99_999_999 ? n : base;
}

const TECLAS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '00', '0', '⌫'];

/** Teclado numérico na tela. Com `fisico`, as teclas do teclado de verdade também valem (fora de campos de texto). */
export function Teclado({ aoTeclar, fisico = true, compacto = false }: { aoTeclar: (tecla: string) => void; fisico?: boolean; compacto?: boolean }) {
  useEffect(() => {
    if (!fisico) return;
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null;
      if (alvo && ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); aoTeclar(e.key); }
      else if (e.key === 'Backspace') { e.preventDefault(); aoTeclar('⌫'); }
      else if (e.key === 'Delete') { e.preventDefault(); aoTeclar('C'); }
    };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [aoTeclar, fisico]);
  return (
    <Box role="group" aria-label="Teclado numérico" sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 0.75 }}>
      {TECLAS.map(t => (
        <ButtonBase key={t} onClick={() => aoTeclar(t)} aria-label={t === '⌫' ? 'Apagar' : t} focusRipple
          sx={{ height: compacto ? 44 : 54, borderRadius: 2, bgcolor: t === '⌫' ? 'marca.bege' : 'background.paper', border: 1, borderColor: 'marca.borda', fontSize: compacto ? 18 : 22, fontWeight: 700, color: 'marca.marrom-950', fontVariantNumeric: 'tabular-nums', transition: 'transform .06s, background-color .15s', '&:hover': { bgcolor: 'marca.bege' }, '&:active': { transform: 'scale(.96)' } }}>
          {t === '⌫' ? <BackspaceOutlined /> : t}
        </ButtonBase>
      ))}
    </Box>
  );
}

/** Visor do valor que está sendo digitado. */
export function Visor({ rotulo, centavos, ativo = true, cor, onClick }: { rotulo: string; centavos: number; ativo?: boolean; cor?: string; onClick?: () => void }) {
  return (
    <ButtonBase onClick={onClick} disabled={!onClick} sx={{ width: '100%', display: 'block', textAlign: 'left', borderRadius: 2, px: 2, py: 1.25, bgcolor: ativo ? 'background.paper' : 'transparent', border: 2, borderColor: ativo ? 'secondary.main' : 'marca.borda', transition: 'border-color .15s' }}>
      <Typography sx={{ fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'text.secondary' }}>{rotulo}</Typography>
      <Typography sx={{ fontSize: 30, fontWeight: 800, lineHeight: 1.15, color: cor ?? 'marca.marrom-950', fontVariantNumeric: 'tabular-nums' }}>
        {brl(centavos / 100)}{ativo && <Box component="span" sx={{ display: 'inline-block', width: 2, height: 26, ml: 0.5, bgcolor: 'secondary.main', verticalAlign: 'middle', animation: 'piscar 1s steps(1) infinite', '@keyframes piscar': { '50%': { opacity: 0 } } }} />}
      </Typography>
    </ButtonBase>
  );
}
