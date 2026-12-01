import { useState } from 'react';
import { Box, IconButton, Tooltip, Typography } from '@mui/material';
import { KeyboardDoubleArrowLeft, KeyboardDoubleArrowRight } from '@mui/icons-material';

type Cor = { fundo: string; texto: string; forte: string };

/**
 * Coluna do quadro recolhida ou aberta. Por padrão a coluna vazia fica recolhida e a que tem cartões, aberta; quando
 * a pessoa abre ou fecha uma, vale a escolha dela (até recarregar a página).
 */
export function useRecolhida(vazia: boolean) {
  const [escolha, setEscolha] = useState<boolean | null>(null);
  const recolhida = escolha ?? vazia;
  return { recolhida, abrir: () => setEscolha(false), recolher: () => setEscolha(true) };
}

/** Botão do cabeçalho da coluna aberta para recolhê-la. */
export function BotaoRecolher({ rotulo, cor, recolher }: { rotulo: string; cor: string; recolher: () => void }) {
  return (
    <Tooltip title="Recolher a coluna" arrow>
      <IconButton size="small" onClick={recolher} aria-label={`Recolher ${rotulo}`} aria-expanded sx={{ p: 0.25, mr: -0.5, color: cor, opacity: 0.7, '&:hover': { opacity: 1 } }}>
        <KeyboardDoubleArrowLeft sx={{ fontSize: 18 }} />
      </IconButton>
    </Tooltip>
  );
}

/**
 * Coluna recolhida: faixa estreita com a cor da etapa, a quantidade e o nome na vertical. Tocar abre. Continua
 * recebendo cartões arrastados (`refAlvo`), com a borda acesa quando é um destino possível.
 */
export function ColunaFechada({ id, rotulo, n, cor, abrir, refAlvo, alvo = false, sobre = false, tracejada = false }: {
  id: string; rotulo: string; n: number; cor: Cor; abrir: () => void; refAlvo?: (el: HTMLElement | null) => void; alvo?: boolean; sobre?: boolean; tracejada?: boolean;
}) {
  return (
    <Box component="section" id={`coluna-${id}`} aria-label={rotulo} sx={{ flex: '0 0 44px', scrollMarginLeft: 16, display: 'flex', borderRadius: 3, bgcolor: cor.fundo,
      border: tracejada ? '2px dashed' : 2, borderColor: sobre ? cor.forte : alvo ? `${cor.forte}88` : tracejada ? `${cor.forte}44` : 'transparent', transition: 'border-color .15s' }}>
      <Tooltip title={`${rotulo}: ${n} · abrir a coluna`} placement="right" arrow>
        <Box ref={refAlvo} component="button" type="button" onClick={abrir} aria-label={`Abrir ${rotulo} (${n})`} aria-expanded={false}
          sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1, pt: 1, pb: 1.5, border: 0, bgcolor: 'transparent', cursor: 'pointer', fontFamily: 'inherit', color: cor.texto, borderRadius: 2.5, '&:hover': { bgcolor: `${cor.forte}14` } }}>
          <KeyboardDoubleArrowRight sx={{ fontSize: 18, opacity: 0.7 }} />
          <Box sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: cor.forte, flexShrink: 0 }} />
          <Box sx={{ minWidth: 22, px: 0.5, height: 20, borderRadius: 99, bgcolor: 'background.paper', fontSize: 11, fontWeight: 700, display: 'grid', placeItems: 'center' }}>{n}</Box>
          <Typography component="h2" sx={{ writingMode: 'vertical-rl', fontWeight: 700, fontSize: 13, whiteSpace: 'nowrap', letterSpacing: 0.3 }}>
            {alvo ? `Solte em ${rotulo}` : rotulo}
          </Typography>
        </Box>
      </Tooltip>
    </Box>
  );
}
