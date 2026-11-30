import { useState } from 'react';
import { Box, Button, Dialog, DialogContent, DialogTitle, IconButton, Table, TableBody, TableCell, TableHead, TableRow, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { Close, StraightenOutlined } from '@mui/icons-material';

type Tabela = { colunas: string[]; linhas: (string | number)[][] };
type Genero = 'feminino' | 'masculino';

/** Medidas de referência do mercado brasileiro, em cm (a modelagem muda de marca para marca). */
const TABELAS: Record<Genero, { cima: Tabela; baixo: Tabela }> = {
  feminino: {
    cima: { colunas: ['Tamanho', 'Busto', 'Cintura', 'Quadril'], linhas: [['PP', '80–84', '62–66', '88–92'], ['P', '84–88', '66–70', '92–96'], ['M', '88–94', '70–76', '96–102'], ['G', '94–100', '76–82', '102–108'], ['GG', '100–106', '82–88', '108–114'], ['XG', '106–112', '88–94', '114–120']] },
    baixo: { colunas: ['Tamanho', 'Número', 'Cintura', 'Quadril'], linhas: [['PP', 36, '62–66', '88–92'], ['P', 38, '66–70', '92–96'], ['M', 40, '70–74', '96–100'], ['M', 42, '74–78', '100–104'], ['G', 44, '78–82', '104–108'], ['GG', 46, '82–88', '108–114']] },
  },
  masculino: {
    cima: { colunas: ['Tamanho', 'Tórax', 'Cintura'], linhas: [['P', '88–94', '76–82'], ['M', '94–100', '82–88'], ['G', '100–106', '88–94'], ['GG', '106–112', '94–100'], ['XG', '112–118', '100–106']] },
    baixo: { colunas: ['Tamanho', 'Número', 'Cintura', 'Quadril'], linhas: [['P', 38, '74–78', '90–94'], ['M', 40, '78–82', '94–98'], ['M', 42, '82–86', '98–102'], ['G', 44, '86–90', '102–106'], ['GG', 46, '90–96', '106–112'], ['XG', 48, '96–102', '112–118']] },
  },
};

const COMO_MEDIR: [string, string][] = [
  ['Busto / tórax', 'Na parte mais cheia do peito, com a fita reta nas costas.'],
  ['Cintura', 'Na parte mais fina do tronco, um pouco acima do umbigo.'],
  ['Quadril', 'Na parte mais larga do quadril, com os pés juntos.'],
];

/** Grupos de peça que usam a tabela (os outros não mostram o guia). */
export const temGuia = (grupo?: string | null) => grupo === 'Parte de cima' || grupo === 'Parte de baixo' || grupo === 'Vestidos e macacões';

/** "Guia de medidas" (docs/31, L6): tabela de referência por gênero e tipo de peça, com como medir. */
export function GuiaMedidas({ grupo, genero, tamanhos }: { grupo: string; genero: string; tamanhos: string[] }) {
  const [aberto, setAberto] = useState(false);
  const [g, setG] = useState<Genero>(genero === 'masculino' ? 'masculino' : 'feminino');
  const tabela = TABELAS[g][grupo === 'Parte de baixo' ? 'baixo' : 'cima'];
  const destaca = new Set(tamanhos.map(t => t.toUpperCase()));
  return (
    <>
      <Button size="small" startIcon={<StraightenOutlined />} onClick={() => setAberto(true)} sx={{ color: 'marca.marrom-950', textDecoration: 'underline', px: 0.5, minWidth: 0 }}>Guia de medidas</Button>
      <Dialog open={aberto} onClose={() => setAberto(false)} maxWidth="sm" fullWidth aria-labelledby="titulo-guia">
        <DialogTitle id="titulo-guia" sx={{ pr: 6 }}>Guia de medidas</DialogTitle>
        <IconButton onClick={() => setAberto(false)} aria-label="Fechar" sx={{ position: 'absolute', right: 8, top: 8 }}><Close /></IconButton>
        <DialogContent>
          {genero === 'unissex' && (
            <ToggleButtonGroup exclusive size="small" value={g} onChange={(_, v) => v && setG(v)} sx={{ mb: 2 }} aria-label="Tabela">
              <ToggleButton value="feminino">Feminino</ToggleButton>
              <ToggleButton value="masculino">Masculino</ToggleButton>
            </ToggleButtonGroup>
          )}
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Medidas do corpo, em centímetros. Os tamanhos desta peça estão em destaque.</Typography>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead><TableRow>{tabela.colunas.map(c => <TableCell key={c} sx={{ fontWeight: 700 }}>{c}</TableCell>)}</TableRow></TableHead>
              <TableBody>
                {tabela.linhas.map((l, i) => {
                  const sim = destaca.has(String(l[0])) || destaca.has(String(l[1]));
                  return <TableRow key={i} sx={sim ? { bgcolor: 'marca.bege' } : { opacity: 0.6 }}>{l.map((c, j) => <TableCell key={j} sx={{ fontWeight: j === 0 || sim ? 700 : 400, fontVariantNumeric: 'tabular-nums' }}>{c}</TableCell>)}</TableRow>;
                })}
              </TableBody>
            </Table>
          </Box>
          <Typography sx={{ fontWeight: 700, mt: 2.5, mb: 1 }}>Como medir</Typography>
          {COMO_MEDIR.map(([t, d]) => <Typography key={t} variant="body2" sx={{ mb: 0.5 }}><strong>{t}:</strong> {d}</Typography>)}
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>São medidas de referência: a modelagem muda de marca para marca. Ficou entre dois tamanhos? Pergunte pelo WhatsApp antes de fechar.</Typography>
        </DialogContent>
      </Dialog>
    </>
  );
}
