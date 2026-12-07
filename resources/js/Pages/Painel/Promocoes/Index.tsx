import { Head } from '@inertiajs/react';
import { Box, Card, Stack, Typography } from '@mui/material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina, Etiqueta, Vazio, BotaoNovo } from '@/Components/ui/Basicos';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { COR_STATUS, ROTULO_STATUS, percentualTexto, periodoTexto, type ResumoPromocao } from '@/lib/promocoes';

/** Promoções agendadas e reajustes em lote (docs/06): o que está no ar, o que vai começar e o que já passou. */
export default function Promocoes({ promocoes }: { promocoes: ResumoPromocao[] }) {
  return (
    <PainelLayout>
      <Head title="Promoções e reajustes" />
      <CabecalhoPagina sobre="Catálogo" titulo="Promoções e reajustes" acoes={<BotaoNovo href="/painel/promocoes/nova">Nova promoção</BotaoNovo>}>
        Escolha as peças por marca, categoria ou fornecedor e aplique um desconto com data para começar e terminar: o preço volta sozinho no fim. O reajuste muda o preço de várias peças de uma vez.
      </CabecalhoPagina>
      {!promocoes.length ? <Vazio>Nenhuma promoção ainda.</Vazio> : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { md: '1fr 1fr' }, gap: 1.5 }}>
          {promocoes.map(p => (
            <Card key={p.id} variant="outlined" sx={{ p: 2.5, display: 'grid', gap: 1, alignContent: 'start', opacity: p.status === 'encerrada' || p.status === 'cancelada' ? 0.75 : 1 }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                <LinkSimples href={`/painel/promocoes/${p.id}`} sx={{ fontWeight: 800, fontSize: 18 }}>{p.nome}</LinkSimples>
                <Etiqueta cor={p.tipo === 'reajuste' ? 'contorno' : COR_STATUS[p.status]}>{p.tipo === 'reajuste' ? 'Reajuste' : ROTULO_STATUS[p.status]}</Etiqueta>
              </Stack>
              <Typography sx={{ fontWeight: 700 }}>{percentualTexto(p)} · {p.pecas} {p.pecas === 1 ? 'peça' : 'peças'}</Typography>
              <Typography variant="body2" color="text.secondary">{periodoTexto(p)}</Typography>
              <Typography variant="caption" color="text.secondary">{p.filtros}{p.criadoPor ? ` · por ${p.criadoPor}` : ''}</Typography>
            </Card>
          ))}
        </Box>
      )}
    </PainelLayout>
  );
}
