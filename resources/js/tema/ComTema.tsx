import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { usePage } from '@inertiajs/react';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { criarTema } from './tema';
import { lembrarLoja } from '@/lib/loja';
import { DialogoConfirmacao } from '@/lib/confirmar';

const Aninhado = createContext(false);

/**
 * Tema MUI com as cores da loja; usado pelos layouts. A loja e a conta usam as fontes da loja, o painel e o caixa as do
 * sistema. Um tema dentro de outro (a loja dentro do editor) não monta de novo a janela de confirmação.
 */
export function ComTema({ area, children }: { area: 'painel' | 'loja'; children: ReactNode }) {
  const aninhado = useContext(Aninhado);
  const { identidade } = usePage().props;
  lembrarLoja({ nome: identidade.nome, slogan: identidade.slogan });
  const tema = useMemo(() => criarTema(identidade.cores, area), [identidade.cores, area]);
  return (
    <ThemeProvider theme={tema}>
      <CssBaseline />
      <Aninhado value>{children}</Aninhado>
      {!aninhado && <DialogoConfirmacao />}
    </ThemeProvider>
  );
}
