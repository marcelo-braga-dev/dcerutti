import type { ReactNode } from 'react';
import { Alert, Box, Button, Card, FormControlLabel, LinearProgress, Radio, Stack, Switch, Typography } from '@mui/material';
import { FactCheckOutlined, LocalShippingOutlined, SellOutlined, SyncAltRounded } from '@mui/icons-material';
import { plural } from '@/lib/pedido';
import { MODOS, MODOS_DE_ESTOQUE, numero, type Modo, type Opcoes, type Resumo } from './tipos';

const ICONES: Record<Modo, ReactNode> = { atualizacao: <SyncAltRounded />, fornecedores: <LocalShippingOutlined />, completa: <FactCheckOutlined />, cadastro: <SellOutlined /> };
/** Abaixo disso, a planilha dificilmente é o estoque inteiro. */
const COBERTURA_BAIXA = 0.8;

export function EscolhaModo({ modo, mudar, desligado }: { modo: Modo; mudar: (m: Modo) => void; desligado: boolean }) {
  return (
    <Box role="radiogroup" aria-label="O que esta planilha traz?" sx={{ display: 'grid', gridTemplateColumns: { md: 'repeat(3, 1fr)' }, gap: 1.5 }}>
      {MODOS_DE_ESTOQUE.map(m => {
        const x = MODOS[m], ativo = m === modo;
        return (
          <Box key={m} component="label" sx={{ position: 'relative', display: 'flex', gap: 1.5, p: 2, borderRadius: 1.6, border: 2, borderColor: ativo ? 'primary.main' : 'divider', bgcolor: 'background.paper', cursor: desligado ? 'default' : 'pointer', opacity: desligado && !ativo ? 0.6 : 1, '&:hover': desligado || ativo ? {} : { borderColor: 'marca.borda-forte' }, '&:focus-within': { boxShadow: '0 0 0 3px rgba(109,64,42,.25)' } }}>
            <Box aria-hidden sx={{ width: 42, height: 42, flexShrink: 0, borderRadius: 1.2, display: 'grid', placeItems: 'center', bgcolor: ativo ? 'primary.main' : 'marca.bege', color: ativo ? 'primary.contrastText' : 'secondary.main' }}>{ICONES[m]}</Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Stack direction="row" sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
                <Box id={`modo-${m}`} sx={{ fontWeight: 800, fontSize: 16 }}>{x.titulo}</Box>
                <Radio size="small" name="modo" value={m} checked={ativo} disabled={desligado} onChange={() => mudar(m)} slotProps={{ input: { 'aria-labelledby': `modo-${m}`, 'aria-describedby': `modo-${m}-texto` } }} sx={{ p: 0.25, mt: -0.25 }} />
              </Stack>
              <Box id={`modo-${m}-texto`} sx={{ fontSize: 13.5, lineHeight: 1.45 }}>
                <Box sx={{ color: 'text.secondary' }}>{x.para}</Box>
                <Box sx={{ mt: 0.75, fontWeight: 600, color: m === 'atualizacao' ? 'success.main' : 'error.main' }}>{x.fora}</Box>
              </Box>
            </Box>
          </Box>
        );
      })}
    </Box>
  );
}

/** O que acontece com as peças que não estão na planilha, e quanto do estoque ela cobre. */
export function Alcance({ modo, resumo: r, trocar, ocupado }: { modo: Modo; resumo: Resumo; trocar: () => void; ocupado: boolean }) {
  const c = r.contagens, k = r.cobertura!;
  const parte = k.pecas ? k.naPlanilha / k.pecas : 1;
  const onde = modo === 'fornecedores' ? 'do estoque desses fornecedores' : 'do estoque do site';
  const pct = `${parte > 0 && parte < 0.01 ? 'menos de 1' : Math.floor(parte * 100)}%`;
  const baixa = (modo === 'fornecedores' || modo === 'completa') && parte < COBERTURA_BAIXA;
  return (
    <Card variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, display: 'grid', gap: 2, borderColor: baixa ? 'error.main' : undefined }}>
      <Box sx={{ display: 'grid', gridTemplateColumns: { sm: 'auto 1fr' }, gap: { xs: 1.5, sm: 4 }, alignItems: 'center' }}>
        <Box>
          <Typography variant="body2" color="text.secondary">Peças à venda no site</Typography>
          <Box sx={{ fontSize: { xs: 26, sm: 32 }, fontWeight: 800, lineHeight: 1.2, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{numero(r.totais.pecasSiteAntes)} → {numero(r.totais.pecasSiteDepois)}</Box>
        </Box>
        <Box>
          <Typography variant="body2" sx={{ mb: 0.75 }}>A planilha cobre <strong>{pct}</strong> {onde}</Typography>
          <LinearProgress variant="determinate" value={Math.round(parte * 100)} color={baixa ? 'error' : 'success'} aria-label={`A planilha cobre ${pct} ${onde}`} sx={{ height: 8, borderRadius: 9 }} />
          {(modo === 'atualizacao' || modo === 'cadastro') && k.produtosFora > 0 && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>{plural(k.produtosFora, 'produto fora dela fica como está', 'produtos fora dela ficam como estão')}.</Typography>}
        </Box>
      </Box>
      {(c.desativados > 0 || (c.zerados ?? 0) > 0) && (
        <Alert severity={baixa ? 'error' : 'warning'} action={<Button color="inherit" size="small" disabled={ocupado} onClick={trocar} sx={{ whiteSpace: 'nowrap' }}>Mudar para Atualizar</Button>} sx={{ flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
          {baixa && <><strong>Esta planilha parece ser só uma atualização.</strong> </>}
          Por faltarem na planilha, {plural(c.pecasZeradas ?? 0, 'peça será zerada', 'peças serão zeradas')} e {plural(c.desativados, 'produto será desativado', 'produtos serão desativados')}.
        </Alert>
      )}
    </Card>
  );
}

export function OQueMuda({ modo, opcoes, colunas, mudar, desligado }: { modo: Modo; opcoes: Opcoes; colunas: string[]; mudar: (o: Opcoes) => void; desligado: boolean }) {
  const itens: { id: keyof Opcoes; rotulo: string; fixo?: string }[] = [
    { id: 'estoque', rotulo: 'Estoque', fixo: !colunas.includes('Estoq.') ? 'não está na planilha' : modo !== 'atualizacao' ? 'sempre, ao corrigir' : undefined },
    { id: 'precos', rotulo: 'Preços', fixo: colunas.includes('Preço Venda') ? undefined : 'não está na planilha' },
    { id: 'novos', rotulo: 'Cadastrar peças novas', fixo: ['Preço Venda', 'Fornecedor', 'Descrição'].every(c => colunas.includes(c)) ? undefined : 'faltam colunas' },
  ];
  if (modo !== 'cadastro') itens.push({ id: 'vendas', rotulo: 'Descontar as vendas feitas depois dela', fixo: !colunas.includes('Estoq.') || !opcoes.estoque ? 'só com o estoque' : undefined });
  if (modo === 'cadastro') itens.splice(0, 1, { id: 'custos', rotulo: 'Custos', fixo: colunas.some(c => c === 'Custo Médio' || c === 'Últ. Custo') ? undefined : 'não está na planilha' }, { id: 'marcas', rotulo: 'Marcas', fixo: colunas.includes('Marca') ? undefined : 'não está na planilha' });
  return (
    <Stack direction="row" role="group" aria-label="O que a planilha pode mudar" sx={{ flexWrap: 'wrap', columnGap: 3, rowGap: 0.5, alignItems: 'center' }}>
      <Typography variant="body2" sx={{ fontWeight: 700 }}>Mudar no site:</Typography>
      {itens.map(i => {
        const falta = !!i.fixo && i.fixo !== 'sempre, ao corrigir';
        return <FormControlLabel key={i.id} control={<Switch size="small" checked={falta ? false : opcoes[i.id]} disabled={desligado || !!i.fixo} onChange={e => mudar({ ...opcoes, [i.id]: e.target.checked })} />} label={i.fixo ? `${i.rotulo} (${i.fixo})` : i.rotulo} slotProps={{ typography: { variant: 'body2' } }} />;
      })}
    </Stack>
  );
}
