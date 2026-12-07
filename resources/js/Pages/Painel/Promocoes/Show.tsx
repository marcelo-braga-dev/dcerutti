import { useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { Alert, Box, Button, Card, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina, Etiqueta } from '@/Components/ui/Basicos';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { brl } from '@/lib/dinheiro';
import { COR_STATUS, ROTULO_STATUS, percentualTexto, periodoTexto, type ResumoPromocao } from '@/lib/promocoes';

type Item = { produtoId: number; referencia: string | null; nome: string | null; de: number; por: number; atual: number | null; situacao: 'pendente' | 'aplicado' | 'voltou' | 'mantido' | 'pulado' };
const SITUACAO: Record<Item['situacao'], string> = { pendente: 'Aguardando o início', aplicado: 'No preço da promoção', voltou: 'Voltou ao preço de antes', mantido: 'Preço mudado durante a promoção: ficou como estava', pulado: 'Ficou de fora no início' };

/** Uma promoção ou reajuste: as peças, de → por, o preço de agora e o botão de encerrar ou cancelar. */
export default function Promocao({ promocao: p, itens }: { promocao: ResumoPromocao; itens: Item[] }) {
  const { flash, errors } = usePage().props as unknown as { flash: { sucesso: string | null }; errors: Record<string, string> };
  const [confirmar, setConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const pode = p.tipo === 'promocao' && (p.status === 'ativa' || p.status === 'agendada');
  const encerrar = () => router.post(`/painel/promocoes/${p.id}/encerrar`, {}, { preserveScroll: true, onStart: () => setEnviando(true), onFinish: () => { setEnviando(false); setConfirmar(false); } });

  return (
    <PainelLayout>
      <Head title={p.nome} />
      <CabecalhoPagina sobre="Promoções e reajustes" titulo={p.nome} acoes={pode ? <Button color="error" variant="outlined" onClick={() => setConfirmar(true)}>{p.status === 'agendada' ? 'Cancelar' : 'Encerrar agora'}</Button> : undefined} />
      {flash?.sucesso && <Alert severity="success" sx={{ mb: 2 }}>{flash.sucesso}</Alert>}
      {errors.erro && <Alert severity="error" sx={{ mb: 2 }}>{errors.erro}</Alert>}
      <Card variant="outlined" sx={{ p: 2.5, mb: 2, display: 'grid', gap: 0.75 }}>
        <Stack direction="row" sx={{ gap: 1, alignItems: 'center' }}>
          <Etiqueta cor={p.tipo === 'reajuste' ? 'contorno' : COR_STATUS[p.status]}>{p.tipo === 'reajuste' ? 'Reajuste' : ROTULO_STATUS[p.status]}</Etiqueta>
          <Typography sx={{ fontWeight: 700 }}>{percentualTexto(p)}{p.final90 ? ' · preços terminados em ,90' : ''} · {p.pecas} {p.pecas === 1 ? 'peça' : 'peças'}</Typography>
        </Stack>
        <Typography variant="body2">{periodoTexto(p)}</Typography>
        <Typography variant="caption" color="text.secondary">{p.filtros}{p.criadoPor ? ` · criada por ${p.criadoPor}` : ''}</Typography>
      </Card>
      <Card variant="outlined" sx={{ p: 2.5 }}>
        {itens.map(i => (
          <Stack key={i.produtoId} direction={{ xs: 'column', sm: 'row' }} sx={{ gap: { sm: 2 }, py: 0.75, borderBottom: 1, borderColor: 'divider', alignItems: { sm: 'center' } }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <LinkSimples href={`/painel/produtos/${i.produtoId}`} sx={{ fontSize: 14, fontWeight: 600 }}>{i.referencia} · {i.nome}</LinkSimples>
              <Typography variant="caption" color="text.secondary" component="div">{SITUACAO[i.situacao]}</Typography>
            </Box>
            <Typography sx={{ fontSize: 14, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
              <Box component="span" sx={{ color: 'text.secondary' }}>{brl(i.de)}</Box> → <strong>{brl(i.por)}</strong>
              {i.atual !== null && <Box component="span" sx={{ color: 'text.secondary' }}> · agora {brl(i.atual)}</Box>}
            </Typography>
          </Stack>
        ))}
      </Card>
      <Dialog open={confirmar} onClose={() => setConfirmar(false)}>
        <DialogTitle>{p.status === 'agendada' ? 'Cancelar a promoção?' : 'Encerrar a promoção agora?'}</DialogTitle>
        <DialogContent><Typography>{p.status === 'agendada' ? 'Ela ainda não começou: nenhum preço muda.' : 'As peças voltam ao preço de antes da promoção (as que tiveram o preço mudado no meio tempo ficam como estão).'}</Typography></DialogContent>
        <DialogActions><Button onClick={() => setConfirmar(false)}>Voltar</Button><Button color="error" variant="contained" onClick={encerrar} loading={enviando}>{p.status === 'agendada' ? 'Cancelar promoção' : 'Encerrar'}</Button></DialogActions>
      </Dialog>
    </PainelLayout>
  );
}
