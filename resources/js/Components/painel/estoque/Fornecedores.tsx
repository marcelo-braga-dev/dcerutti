import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Checkbox, FormControlLabel, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { ExpandMore } from '@mui/icons-material';
import { Etiqueta } from '@/Components/ui/Basicos';
import { plural } from '@/lib/pedido';
import { numero, type Regras, type Resumo } from './tipos';

export const regrasDe = (r: Resumo): Regras => Object.fromEntries(r.fornecedores.map(f => [f.nome, { marca: f.marca, ignorar: f.ignorar }]));

/** Cada fornecedor da planilha, a marca dele no site e se ele entra. Fica salvo ao importar. */
export function Fornecedores({ resumo: r, regras, setRegras, mudou, ocupado }: { resumo: Resumo; regras: Regras; setRegras: (f: (r: Regras) => Regras) => void; mudou: boolean; ocupado: boolean }) {
  const novos = r.fornecedores.filter(f => f.novo).length;
  if (!r.fornecedores.length) return null;
  return (
    <Accordion variant="outlined" defaultExpanded={novos > 0} disableGutters sx={{ borderRadius: 1, '&::before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandMore />} sx={{ px: { xs: 2, sm: 2.5 } }}>
        <Box>
          <Typography component="h3" variant="h6" sx={{ fontSize: 17 }}>Fornecedores e marcas ({r.fornecedores.length}) {novos > 0 && <Etiqueta cor="caramelo">{plural(novos, 'novo', 'novos')}</Etiqueta>}</Typography>
          <Typography variant="body2" color="text.secondary">A marca vale para as peças do fornecedor e fica salva. Peças de fornecedor ignorado não mudam.</Typography>
        </Box>
      </AccordionSummary>
      <AccordionDetails sx={{ p: 0, borderTop: 1, borderColor: 'divider' }}>
        {(r.marcasNovas.length > 0 || r.categoriasNovas.length > 0) && (
          <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, pt: 2 }}>
            {r.marcasNovas.length > 0 && <>Marcas que serão criadas: <strong>{r.marcasNovas.join(', ')}</strong>. </>}
            {r.categoriasNovas.length > 0 && <>Categorias que serão criadas: <strong>{r.categoriasNovas.join(', ')}</strong>.</>}
          </Typography>
        )}
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small" sx={{ minWidth: 640 }}>
            <TableHead><TableRow><TableCell>Fornecedor</TableCell><TableCell align="right">Linhas</TableCell><TableCell align="right">Peças</TableCell><TableCell>Marca no site</TableCell><TableCell>Importar</TableCell></TableRow></TableHead>
            <TableBody>
              {r.fornecedores.map(f => {
                const regra = regras[f.nome] ?? { marca: f.marca, ignorar: f.ignorar };
                return (
                  <TableRow key={f.nome}>
                    <TableCell>{f.nome} {f.novo && <Etiqueta cor="caramelo">Novo</Etiqueta>}</TableCell>
                    <TableCell align="right">{numero(f.skus)}</TableCell><TableCell align="right">{numero(f.pecas)}</TableCell>
                    <TableCell><TextField size="small" value={regra.marca} placeholder="Marca não informada" disabled={regra.ignorar || ocupado} onChange={e => setRegras(x => ({ ...x, [f.nome]: { ...regra, marca: e.target.value } }))} slotProps={{ htmlInput: { maxLength: 40, 'aria-label': `Marca de ${f.nome}` } }} sx={{ maxWidth: 224 }} /></TableCell>
                    <TableCell><FormControlLabel control={<Checkbox size="small" disabled={ocupado} checked={!regra.ignorar} onChange={e => setRegras(x => ({ ...x, [f.nome]: { ...regra, ignorar: !e.target.checked } }))} slotProps={{ input: { 'aria-label': `Importar ${f.nome}` } }} />} label={regra.ignorar ? 'Ignorado' : 'Sim'} /></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </Box>
        {mudou && <Alert severity="warning">Você mudou marcas ou fornecedores. Atualize a prévia antes de importar.</Alert>}
      </AccordionDetails>
    </Accordion>
  );
}
