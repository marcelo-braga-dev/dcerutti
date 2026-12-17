import { Accordion, AccordionDetails, AccordionSummary, Autocomplete, Box, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { ExpandMore } from '@mui/icons-material';
import { Etiqueta } from '@/Components/ui/Basicos';
import { plural } from '@/lib/pedido';
import { numero, type MarcaDaPlanilha, type Marcas, type Resumo } from './tipos';

/** De onde veio a marca do site; `conferir` pede o olho da pessoa. */
const SITUACOES: Record<MarcaDaPlanilha['situacao'], { texto: string; conferir?: boolean }> = {
  escolhida: { texto: 'Escolhida agora' }, guardada: { texto: 'Guardada' }, igual: { texto: 'Mesmo nome' }, sem: { texto: 'Sem marca: vale a do fornecedor' },
  site: { texto: 'Pelas peças do site', conferir: true }, parecida: { texto: 'Nome parecido', conferir: true }, nova: { texto: 'Marca nova', conferir: true },
};

export const marcasDe = (r: Resumo): Marcas => Object.fromEntries((r.marcas ?? []).map(m => [m.chave, m.marca ?? '']));

/** Cada nome de marca da planilha e a marca do site que ele quer dizer. O que for escolhido fica guardado ao importar. */
export function MarcasNaPlanilha({ resumo, marcas, setMarcas, marcasDoSite, ocupado }: { resumo: Resumo; marcas: Marcas; setMarcas: (f: (m: Marcas) => Marcas) => void; marcasDoSite: string[]; ocupado: boolean }) {
  const linhas = resumo.marcas ?? [];
  if (!linhas.length) return null;
  const conferir = linhas.filter(m => SITUACOES[m.situacao].conferir).length;
  const ordenadas = [...linhas].sort((a, b) => Number(!!SITUACOES[b.situacao].conferir) - Number(!!SITUACOES[a.situacao].conferir));
  return (
    <Accordion variant="outlined" defaultExpanded={conferir > 0} disableGutters sx={{ borderRadius: 1, '&::before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandMore />} sx={{ px: { xs: 2, sm: 2.5 } }}>
        <Box>
          <Typography component="h3" variant="h6" sx={{ fontSize: 17 }}>Marcas na planilha ({linhas.length}) {conferir > 0 && <Etiqueta cor="caramelo">{plural(conferir, 'para conferir', 'para conferir')}</Etiqueta>}</Typography>
          <Typography variant="body2" color="text.secondary">O nome que vem na planilha e a marca que ele é no site. Fica guardado para as próximas.</Typography>
        </Box>
      </AccordionSummary>
      <AccordionDetails sx={{ p: 0, borderTop: 1, borderColor: 'divider', overflowX: 'auto' }}>
        <Table size="small" sx={{ minWidth: 640 }}>
          <TableHead><TableRow><TableCell>Na planilha</TableCell><TableCell align="right">Linhas</TableCell><TableCell>No site</TableCell><TableCell>Como foi achada</TableCell></TableRow></TableHead>
          <TableBody>
            {ordenadas.map(m => (
              <TableRow key={m.chave}>
                <TableCell sx={{ maxWidth: 260 }}><Box sx={{ fontWeight: 600 }}>{m.nome}</Box><Typography variant="caption" color="text.secondary">{m.fornecedores.slice(0, 2).join(', ')}{m.fornecedores.length > 2 && ` e mais ${m.fornecedores.length - 2}`}</Typography></TableCell>
                <TableCell align="right">{numero(m.linhas)}</TableCell>
                <TableCell>
                  <Autocomplete freeSolo disableClearable size="small" options={marcasDoSite} inputValue={marcas[m.chave] ?? ''} value={marcas[m.chave] ?? ''} disabled={ocupado} onInputChange={(_, v) => setMarcas(x => ({ ...x, [m.chave]: v }))} sx={{ width: 230 }}
                    renderInput={p => <TextField {...p} placeholder="Sem marca" slotProps={{ ...p.slotProps, htmlInput: { ...p.slotProps.htmlInput, maxLength: 40, 'aria-label': `Marca no site de ${m.nome}` } }} />} />
                </TableCell>
                <TableCell><Etiqueta cor={SITUACOES[m.situacao].conferir ? 'caramelo' : 'cinza'}>{SITUACOES[m.situacao].texto}</Etiqueta></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </AccordionDetails>
    </Accordion>
  );
}
