import { Head, router } from '@inertiajs/react';
import { Alert, Box, Button, Card, Stack, Table, TableBody, TableCell, TableHead, TableRow, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina, Pessoa } from '@/Components/ui/Basicos';
import { ha } from '@/Components/painel/conversas/tipos';

type Linha = { id: string; nome: string | null; conversas: number; enviadas: number; minutosResposta: number | null; esperando: number; compraram: number };
type Resumo = {
  conversas: number; novas: number; recebidas: number; enviadas: number; minutosResposta: number | null; esperando: number; semResponsavel: number; esperaMaisAntiga: string | null; compraram: number; automaticas: number; equipe: Linha[];
};
const tempo = (m: number | null) => (m == null ? '—' : m < 1 ? 'menos de 1 min' : m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${Math.round(m / 1440)} dias`);

/** Só o gestor: quanto a cliente espera, quem responde e quantas compraram. */
export default function IndicadoresDasConversas({ dias, r }: { dias: number; r: Resumo }) {
  const numero = (rotulo: string, valor: string | number, detalhe: string) => (
    <Card variant="outlined" sx={{ p: 2 }}>
      <Typography variant="body2" color="text.secondary">{rotulo}</Typography>
      <Typography sx={{ fontSize: 26, fontWeight: 800, lineHeight: 1.25 }}>{valor}</Typography>
      <Typography variant="caption" color="text.secondary">{detalhe}</Typography>
    </Card>
  );
  return (
    <PainelLayout>
      <Head title="Indicadores das conversas" />
      <CabecalhoPagina sobre="WhatsApp" titulo="Indicadores">Quanto a cliente espera, quem responde e quantas compraram.</CabecalhoPagina>
      <Stack spacing={2.5}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <ToggleButtonGroup exclusive size="small" value={dias} aria-label="Período" onChange={(_, d: number | null) => d && router.get('/painel/conversas/indicadores', { dias: d }, { preserveState: true, preserveScroll: true })}>
            {[7, 30, 90].map(d => <ToggleButton key={d} value={d} sx={{ textTransform: 'none' }}>{d} dias</ToggleButton>)}
          </ToggleButtonGroup>
          <Button href="/painel/conversas">Voltar para as conversas</Button>
        </Stack>
        {r.semResponsavel > 0 && <Alert severity="warning" action={<Button color="inherit" size="small" href="/painel/conversas?filtro=novas">Ver</Button>}>{r.semResponsavel === 1 ? '1 conversa espera resposta e não tem responsável.' : `${r.semResponsavel} conversas esperam resposta e não têm responsável.`}</Alert>}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(4, 1fr)' }, gap: 1.5 }}>
          {numero('Tempo até responder', tempo(r.minutosResposta), 'Mediana, dentro do horário da loja')}
          {numero('Esperando agora', r.esperando, r.esperaMaisAntiga ? `A mais antiga há ${ha(r.esperaMaisAntiga)}` : 'Ninguém esperando')}
          {numero('Pessoas que escreveram', r.conversas, `${r.novas} ${r.novas === 1 ? 'conversa nova' : 'conversas novas'}`)}
          {numero('Compraram no período', r.compraram, r.conversas ? `${Math.round((r.compraram / r.conversas) * 100)}% de quem escreveu` : 'De quem escreveu')}
        </Box>
        <Card variant="outlined" sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{ minWidth: 620 }}>
            <TableHead><TableRow>{['Pessoa', 'Conversas atendidas', 'Mensagens enviadas', 'Tempo até responder', 'Esperando agora', 'Compraram'].map((t, i) => <TableCell key={t} align={i ? 'right' : 'left'}>{t}</TableCell>)}</TableRow></TableHead>
            <TableBody>
              {r.equipe.map(l => (
                <TableRow key={l.id}>
                  <TableCell>{l.nome ? <Pessoa nome={l.nome} id={l.id} /> : 'Pelo celular da loja'}</TableCell>
                  <TableCell align="right">{l.conversas}</TableCell><TableCell align="right">{l.enviadas}</TableCell><TableCell align="right">{tempo(l.minutosResposta)}</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600, color: l.esperando ? 'error.main' : undefined }}>{l.nome ? l.esperando : '—'}</TableCell><TableCell align="right">{l.nome ? l.compraram : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
        <Typography variant="body2" color="text.secondary">
          Recebidas: {r.recebidas}. Enviadas pela equipe: {r.enviadas}. Automáticas: {r.automaticas}. "Compraram" conta clientes com ficha que escreveram e têm venda registrada no período; não prova que a venda veio da conversa.
        </Typography>
      </Stack>
    </PainelLayout>
  );
}
