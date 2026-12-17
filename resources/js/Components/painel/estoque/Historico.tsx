import { useState } from 'react';
import { router } from '@inertiajs/react';
import { Alert, Box, Button, Card, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { DownloadRounded, UndoRounded } from '@mui/icons-material';
import { Etiqueta, Vazio } from '@/Components/ui/Basicos';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { formatarDataHora } from '@/lib/datas';
import { plural } from '@/lib/pedido';
import { desfazerImportacao } from './desfazer';
import { MODOS, numero, type Contagens, type Importacao, type Totais } from './tipos';

export type LinhaHistorico = Importacao & { contagens: Contagens; totais: Totais };

function oQueMudou(c: Contagens): string {
  return [
    c.estoqueAlterado && plural(c.estoqueAlterado, 'estoque', 'estoques'), c.precosAlterados && plural(c.precosAlterados, 'preço', 'preços'),
    c.produtosNovos && plural(c.produtosNovos, 'produto novo', 'produtos novos'), c.custos && plural(c.custos, 'custo', 'custos'), c.marcasTrocadas && plural(c.marcasTrocadas, 'marca corrigida', 'marcas corrigidas'), c.desativados && plural(c.desativados, 'desativado', 'desativados'), c.reativados && plural(c.reativados, 'reativado', 'reativados'),
  ].filter(Boolean).join(' · ') || 'Nada mudou';
}

function Acoes({ h, desfazer, ocupado }: { h: LinhaHistorico; desfazer: (h: LinhaHistorico) => void; ocupado: boolean }) {
  return (
    <Stack direction="row" sx={{ gap: 0.5, justifyContent: { md: 'flex-end' }, alignItems: 'center' }}>
      {h.podeDesfazer && <Button size="small" startIcon={<UndoRounded />} disabled={ocupado} onClick={() => desfazer(h)} sx={{ whiteSpace: 'nowrap' }}>Desfazer</Button>}
      {h.temArquivo && (
        <Button size="small" variant="outlined" component="a" href={`/painel/produtos/importar/${h.id}/arquivo`} download startIcon={<DownloadRounded />} aria-label={`Baixar a planilha ${h.nomeOriginal}`}>Baixar</Button>
      )}
      {h.podeVer && <Button size="small" variant="outlined" href={`/painel/produtos/importar/${h.id}`} aria-label={`Ver detalhes de ${h.nomeOriginal}`}>Detalhes</Button>}
    </Stack>
  );
}

const Situacao = ({ h }: { h: LinhaHistorico }) => (h.desfeitaEm ? <Etiqueta cor="cinza">Desfeita</Etiqueta> : null);

/** As últimas importações: o que cada uma mudou, a planilha enviada para baixar e o desfazer da mais recente. */
export function Historico({ linhas }: { linhas: LinhaHistorico[] }) {
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const desfazer = async (h: LinhaHistorico) => {
    setOcupado(true);
    const r = await desfazerImportacao(h);
    setOcupado(false);
    if (!r) return;
    setAviso(r);
    if (r.ok) router.reload({ only: ['historico'] });
  };
  return (
    <Box component="section" aria-labelledby="historico-titulo">
      <Typography id="historico-titulo" component="h2" variant="h5" sx={{ mb: 1.5 }}>Importações feitas</Typography>
      {aviso && <Alert severity={aviso.ok ? 'success' : 'error'} onClose={() => setAviso(null)} sx={{ mb: 1.5 }}>{aviso.texto}</Alert>}
      {linhas.length === 0 ? <Vazio>Nenhuma importação ainda.</Vazio> : (
        <>
          <Card variant="outlined" sx={{ display: { xs: 'none', md: 'block' }, overflowX: 'auto' }}>
            <Table>
              <TableHead><TableRow><TableCell>Planilha</TableCell><TableCell>Tipo</TableCell><TableCell>O que mudou</TableCell><TableCell align="right">Peças no site</TableCell><TableCell align="right">Ações</TableCell></TableRow></TableHead>
              <TableBody>
                {linhas.map(h => (
                  <TableRow key={h.id} hover sx={{ '& td': { opacity: h.desfeitaEm ? 0.65 : 1 }, '& td:last-child': { opacity: 1 }, '&:last-child td': { borderBottom: 0 } }}>
                    <TableCell sx={{ maxWidth: 300 }}>
                      <Box sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{h.nomeOriginal}</Box>
                      <Typography variant="caption" color="text.secondary">{formatarDataHora(h.criadoEm)} · {h.usuario ?? 'linha de comando'}</Typography>
                    </TableCell>
                    <TableCell><Stack direction="row" sx={{ gap: 0.75, flexWrap: 'wrap' }}><Etiqueta>{MODOS[h.modo].curto}</Etiqueta><Situacao h={h} /></Stack></TableCell>
                    <TableCell sx={{ fontSize: 13.5 }}>{oQueMudou(h.contagens)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{numero(h.totais.pecasSiteAntes)} → <strong>{numero(h.totais.pecasSiteDepois)}</strong></TableCell>
                    <TableCell align="right"><Acoes h={h} desfazer={desfazer} ocupado={ocupado} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
          <Stack sx={{ display: { md: 'none' }, gap: 1.25 }}>
            {linhas.map(h => (
              <Card key={h.id} variant="outlined" sx={{ p: 2, display: 'grid', gap: 1 }}>
                <Box>{h.podeVer ? <LinkSimples href={`/painel/produtos/importar/${h.id}`} style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{h.nomeOriginal}</LinkSimples> : <Box sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{h.nomeOriginal}</Box>}
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{formatarDataHora(h.criadoEm)} · {h.usuario ?? 'linha de comando'}</Typography></Box>
                <Stack direction="row" sx={{ gap: 0.75 }}><Etiqueta>{MODOS[h.modo].curto}</Etiqueta><Situacao h={h} /></Stack>
                <Typography variant="body2">{oQueMudou(h.contagens)}<br />{numero(h.totais.pecasSiteAntes)} → <strong>{numero(h.totais.pecasSiteDepois)}</strong> peças no site</Typography>
                <Acoes h={h} desfazer={desfazer} ocupado={ocupado} />
              </Card>
            ))}
          </Stack>
        </>
      )}
    </Box>
  );
}
