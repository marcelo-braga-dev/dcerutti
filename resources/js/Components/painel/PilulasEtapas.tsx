import { Box, Stack } from '@mui/material';

export type Pilula = { chave: string; rotulo: string; n: number; cor: { fundo: string; texto: string; forte: string }; destaque?: boolean };

/** Rola até a coluna do quadro (e a destaca um instante). */
function irParaColuna(chave: string) {
  const el = document.getElementById(`coluna-${chave}`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
  el.animate?.([{ outline: '3px solid currentColor' }, { outline: '3px solid transparent' }], { duration: 900 });
}

/**
 * Resumo do quadro em pílulas, uma por etapa, com a quantidade (docs/31). As que pedem ação já (pedidos novos, fila de
 * hoje) ficam cheias na cor da etapa e pulsando enquanto houver; as outras, claras. Etapa vazia não aparece. Tocar leva à coluna.
 */
export function PilulasEtapas({ itens, rotulo }: { itens: Pilula[]; rotulo: string }) {
  return (
    <Stack component="nav" aria-label={rotulo} direction="row" useFlexGap sx={{ gap: 0.5, flexWrap: 'wrap' }}>
      {itens.filter(p => p.n > 0).map(p => {
        const chama = !!p.destaque && p.n > 0;
        return (
          <Box key={p.chave} component="button" type="button" onClick={() => irParaColuna(p.chave)} aria-label={`${p.rotulo}: ${p.n}`}
            sx={{
              display: 'inline-flex', alignItems: 'center', gap: 0.6, height: 26, pl: 1, pr: 0.4, borderRadius: 99, cursor: 'pointer', fontFamily: 'inherit',
              fontSize: 12, fontWeight: 700, border: chama ? 2 : 1, borderColor: p.cor.forte, color: chama ? '#fff' : p.cor.texto, bgcolor: chama ? p.cor.forte : p.cor.fundo,
              transition: 'transform .15s', '&:hover': { transform: 'translateY(-1px)' },
              ...(chama ? {
                boxShadow: `0 0 0 0 ${p.cor.forte}`, animation: 'pilulaChama 1.8s ease-out infinite',
                '@keyframes pilulaChama': { '0%': { boxShadow: `0 0 0 0 ${p.cor.forte}aa` }, '70%': { boxShadow: `0 0 0 6px ${p.cor.forte}00` }, '100%': { boxShadow: `0 0 0 0 ${p.cor.forte}00` } },
                '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
              } : {}),
            }}>
            {!chama && <Box component="span" sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: p.cor.forte }} />}
            {p.rotulo}
            <Box component="span" sx={{ minWidth: 18, height: 18, px: 0.5, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 11, fontVariantNumeric: 'tabular-nums', bgcolor: chama ? '#fff' : 'background.paper', color: chama ? p.cor.forte : p.cor.texto }}>{p.n}</Box>
          </Box>
        );
      })}
    </Stack>
  );
}
