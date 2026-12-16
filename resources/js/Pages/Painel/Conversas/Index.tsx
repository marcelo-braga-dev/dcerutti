import { useState } from 'react';
import { Head } from '@inertiajs/react';
import { Box } from '@mui/material';
import PainelLayout from '@/Layouts/PainelLayout';
import Chat, { type DadosDoChat } from '@/Components/painel/conversas/Chat';

/** O WhatsApp da loja em página inteira. O endereço acompanha o número e a conversa aberta, para recarregar ou guardar o link. */
export default function Conversas(dados: DadosDoChat) {
  const [esperando, setEsperando] = useState(() => dados.tela.conexoes.reduce((t, x) => t + x.esperando, 0));
  return (
    <PainelLayout cheia>
      <Head title={esperando ? `(${esperando}) WhatsApp` : 'WhatsApp'} />
      <Box sx={{ height: { xs: 'calc(100dvh - 57px)', sm: 'calc(100dvh - 65px)' }, minHeight: 380 }}>
        <Chat {...dados} contar={setEsperando} mudou={f => {
          const busca = new URLSearchParams(Object.entries({ filtro: f.filtro === 'todas' ? '' : f.filtro, q: f.q, n: f.c ? '' : String(f.n ?? ''), c: String(f.c ?? '') }).filter(([, v]) => v));
          window.history.replaceState(window.history.state, '', `/painel/conversas${busca.size ? `?${busca}` : ''}`);
        }} />
      </Box>
    </PainelLayout>
  );
}
