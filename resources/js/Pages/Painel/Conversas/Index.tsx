import { useState } from 'react';
import { Head } from '@inertiajs/react';
import { Box } from '@mui/material';
import PainelLayout from '@/Layouts/PainelLayout';
import { buscaDe } from '@/Components/painel/conversas/tipos';
import Chat, { type DadosDoChat } from '@/Components/painel/conversas/Chat';

/** O WhatsApp da loja em página inteira. O endereço acompanha o número e a conversa aberta, para recarregar ou guardar o link. */
export default function Conversas(dados: DadosDoChat) {
  const [esperando, setEsperando] = useState(() => dados.tela.conexoes.reduce((t, x) => t + x.esperando, 0));
  return (
    <PainelLayout cheia>
      <Head title={esperando ? `(${esperando}) WhatsApp` : 'WhatsApp'} />
      {/* No celular, a tela toda; daí em diante, um quadro com margens e largura máxima. */}
      <Box sx={{ height: { xs: 'calc(100dvh - 57px)', sm: 'calc(100dvh - 65px)' }, minHeight: 380, p: { md: 2.5, lg: 3, xl: 4 } }}>
        <Box sx={{ height: '100%', maxWidth: 1480, mx: 'auto', overflow: 'hidden', bgcolor: 'background.paper', borderRadius: { md: 2 }, border: { md: 1 }, borderColor: { md: 'divider' }, boxShadow: { md: '0 24px 60px -34px rgba(58,46,39,.5)' } }}>
        <Chat {...dados} contar={setEsperando} mudou={f => {
          const busca = buscaDe({ ...f, n: f.c ? null : f.n, ate: 80 });
          window.history.replaceState(window.history.state, '', `/painel/conversas${busca.size ? `?${busca}` : ''}`);
        }} />
        </Box>
      </Box>
    </PainelLayout>
  );
}
