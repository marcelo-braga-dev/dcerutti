import { Head, router } from '@inertiajs/react';
import { Box, Button, Card, Chip, Stack, Typography } from '@mui/material';
import { WhatsApp } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina, Foto, Vazio, Pessoa } from '@/Components/ui/Basicos';
import { tempoDesde } from '@/lib/atividade';
import { linkWhatsApp } from '@/lib/whatsapp';

type Linha = {
  id: number; criadoEm: string; disponivel: number;
  cliente: { id: string; nome: string; telefone: string; vendedor: string | null };
  peca: { nome: string; referencia: string; cor: string | null; imagem: string | null; tamanho: string };
};
type Props = { prontos: Linha[]; esperando: Linha[]; gestor: boolean };

function Item({ a, gestor, pronto }: { a: Linha; gestor: boolean; pronto: boolean }) {
  const nome = a.cliente.nome.split(' ')[0];
  const url = typeof window === 'undefined' ? '' : `${window.location.origin}/produto/${encodeURIComponent(a.peca.referencia)}`;
  const texto = `Oi, ${nome}! A peça que você pediu para avisar chegou: ${a.peca.nome}, tamanho ${a.peca.tamanho}. Separo para você? ${url}`;
  return (
    <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 1.25, borderBottom: 1, borderColor: 'divider', '&:last-of-type': { borderBottom: 0 } }}>
      <Foto src={a.peca.imagem} alt={a.peca.nome} largura={44} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontWeight: 700 }}>{a.peca.nome} <Chip size="small" label={`Tam. ${a.peca.tamanho}`} sx={{ ml: 0.5, fontWeight: 700 }} /></Typography>
        <Typography variant="body2" color="text.secondary" noWrap>
          <Box component="a" href={`/painel/clientes/${a.cliente.id}`} sx={{ color: 'inherit' }}>{a.cliente.nome}</Box>
          {gestor && a.cliente.vendedor && <> · atende: <Pessoa nome={a.cliente.vendedor} curto tamanho={16} /></>} · pediu {tempoDesde(a.criadoEm)}{pronto ? ` · ${a.disponivel} em estoque` : ''}
        </Typography>
      </Box>
      {pronto && (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <Button size="small" variant="contained" color="success" startIcon={<WhatsApp />} href={linkWhatsApp(a.cliente.telefone, texto)} target="_blank" rel="noopener">Chamar</Button>
          <Button size="small" onClick={() => router.post(`/painel/avise-me/${a.id}/avisado`, {}, { preserveScroll: true })}>Avisei</Button>
        </Stack>
      )}
    </Stack>
  );
}

/** "Avise-me quando chegar" (docs/31, L4): quem pediu aviso de tamanho esgotado; os que já voltaram ficam no alto. */
export default function AvisosEstoque({ prontos, esperando, gestor }: Props) {
  // Procura por peça e tamanho ainda esgotados: ajuda a decidir a reposição.
  const procura = Object.values(esperando.reduce<Record<string, { peca: Linha['peca']; n: number }>>((acc, a) => {
    const k = `${a.peca.referencia}|${a.peca.tamanho}`;
    (acc[k] ??= { peca: a.peca, n: 0 }).n++;
    return acc;
  }, {})).sort((a, b) => b.n - a.n);
  return (
    <PainelLayout>
      <Head title="Avise-me quando chegar" />
      <CabecalhoPagina sobre="Clientes" titulo="Avise-me quando chegar" />
      <Typography color="text.secondary" sx={{ mb: 3, maxWidth: 720 }}>
        Na página da peça, a cliente marca o tamanho esgotado. Quando ele volta ao estoque, aparece aqui em cima: chame no WhatsApp e marque como avisado.
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { lg: '1.5fr 1fr' }, gap: 3, alignItems: 'start' }}>
        <Card variant="outlined" sx={{ p: 2 }}>
          <Typography variant="h6" sx={{ mb: 1 }}>Chegou: avise a cliente ({prontos.length})</Typography>
          {prontos.length ? prontos.map(a => <Item key={a.id} a={a} gestor={gestor} pronto />) : <Vazio>Nenhuma peça pedida voltou ao estoque ainda.</Vazio>}
        </Card>
        <Card variant="outlined" sx={{ p: 2 }}>
          <Typography variant="h6" sx={{ mb: 1 }}>Esperando a reposição ({esperando.length})</Typography>
          {procura.length ? procura.map(g => (
            <Stack key={`${g.peca.referencia}|${g.peca.tamanho}`} direction="row" spacing={1.5} sx={{ alignItems: 'center', py: 1 }}>
              <Foto src={g.peca.imagem} alt={g.peca.nome} largura={36} />
              <Typography sx={{ flex: 1, minWidth: 0 }} noWrap>{g.peca.nome} · <strong>{g.peca.tamanho}</strong></Typography>
              <Chip size="small" color="warning" label={`${g.n} ${g.n === 1 ? 'cliente' : 'clientes'}`} />
            </Stack>
          )) : <Vazio>Ninguém esperando peça esgotada.</Vazio>}
        </Card>
      </Box>
    </PainelLayout>
  );
}
