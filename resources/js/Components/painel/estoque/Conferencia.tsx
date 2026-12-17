import { useMemo, useState, type ReactNode } from 'react';
import { Box, Card, InputAdornment, Stack, Table, TableBody, TableCell, TableHead, TablePagination, TableRow, TextField, Typography } from '@mui/material';
import { Search } from '@mui/icons-material';
import { brl } from '@/lib/dinheiro';
import { numero, type Resumo } from './tipos';

const GENEROS: Record<string, string> = { feminino: 'Feminino', masculino: 'Masculino', unissex: 'Unissex' };
const POR_PAGINA = 25;

/** `busca` é o texto em que a pesquisa procura; `celulas`, o que aparece. */
type Linha = { busca: string; celulas: ReactNode[] };
type Lista = { id: string; titulo: string; total: number; tom?: 'perigo' | 'atencao'; colunas: string[]; linhas: () => Linha[] };

const NomeRef = ({ nome, referencia }: { nome: string; referencia: string }) => (
  <>{nome}<Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{referencia}</Typography></>
);

function DePara({ de, para, texto = numero }: { de: number; para: number; texto?: (v: number) => string }) {
  return (
    <Box component="span" sx={{ whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
      <Box component="span" sx={{ color: 'text.secondary' }}>{texto(de)}</Box> → <Box component="strong" sx={{ color: para < de ? 'error.main' : para > de ? 'success.main' : undefined }}>{texto(para)}</Box>
    </Box>
  );
}

function listasDe(r: Resumo): Lista[] {
  const c = r.contagens;
  const peca = (p: { nome: string; referencia: string }): Linha => ({ busca: `${p.nome} ${p.referencia}`, celulas: [p.nome, p.referencia] });
  const preco = (antes: number | undefined, depois: number | null) => (depois == null ? (antes == null ? '—' : brl(antes)) : antes == null ? brl(depois) : <DePara de={antes} para={depois} texto={brl} />);
  return [
    { id: 'desativados', titulo: 'Produtos desativados', total: c.desativados, tom: 'perigo', colunas: ['Produto', 'Referência'], linhas: () => r.desativados.map(peca) },
    { id: 'zerados', titulo: 'Tamanhos zerados', total: c.zerados ?? 0, tom: 'perigo', colunas: ['Produto', 'Tamanho', 'Tinha'], linhas: () => (r.zerados ?? []).map(z => ({ busca: z.nome, celulas: [z.nome, z.tamanho, numero(z.de)] })) },
    { id: 'avisos', titulo: 'Avisos', total: c.avisos, tom: 'atencao', colunas: ['O que conferir'], linhas: () => r.avisos.map(a => ({ busca: a, celulas: [a] })) },
    { id: 'vendas', titulo: 'Vendas do site descontadas', total: c.vendasDescontadas ?? 0, colunas: ['Produto', 'Tamanho', 'Na planilha', 'Vendidas depois', 'Fica com'], linhas: () => (r.vendasDescontadas ?? []).map(v => ({ busca: v.nome, celulas: [v.nome, v.tamanho, numero(v.planilha), numero(v.vendidas), <strong key="p">{numero(v.para)}</strong>] })) },
    { id: 'estoque', titulo: 'Estoques que mudam', total: c.estoqueAlterado, colunas: ['Produto', 'Tamanho', 'Estoque'], linhas: () => r.estoque.map(e => ({ busca: e.nome, celulas: [e.nome, e.tamanho, <DePara key="q" de={e.de} para={e.para} />] })) },
    { id: 'precos', titulo: 'Preços que mudam', total: c.precosAlterados, colunas: ['Produto', 'Preço cheio', 'Preço de venda'], linhas: () => r.precos.map(p => ({ busca: `${p.nome} ${p.referencia}`, celulas: [<NomeRef key="n" {...p} />, preco(p.antes?.[1], p.precoCheio), preco(p.antes?.[0], p.preco)] })) },
    { id: 'marcas', titulo: 'Marcas que mudam', total: c.marcasTrocadas ?? 0, colunas: ['Produto', 'Marca de antes', 'Marca nova'], linhas: () => (r.marcasTrocadas ?? []).map(m => ({ busca: `${m.nome} ${m.referencia} ${m.de} ${m.para}`, celulas: [<NomeRef key="n" {...m} />, m.de, <strong key="p">{m.para}</strong>] })) },
    { id: 'custos', titulo: 'Custos que mudam', total: c.custos ?? 0, colunas: ['Produto', 'Custo'], linhas: () => (r.custos ?? []).map(x => ({ busca: `${x.nome} ${x.referencia}`, celulas: [<NomeRef key="n" {...x} />, x.de == null ? brl(x.para) : <DePara key="c" de={x.de} para={x.para} texto={brl} />] })) },
    {
      id: 'novos', titulo: 'Produtos novos', total: c.produtosNovos, colunas: ['Produto', 'Marca', 'Categoria', 'Gênero', 'Tamanhos', 'Peças', 'Preço'],
      linhas: () => r.produtosNovos.map(p => ({ busca: `${p.nome} ${p.referencia} ${p.marca} ${p.categoria}`, celulas: [<NomeRef key="n" {...p} />, p.marca, p.categoria, GENEROS[p.genero], p.tamanhos, numero(p.pecas), brl(p.preco)] })),
    },
    { id: 'tamanhos', titulo: 'Tamanhos novos', total: c.tamanhosNovos ?? 0, colunas: ['Produto', 'Tamanho', 'Código', 'Estoque'], linhas: () => (r.tamanhosNovos ?? []).map(t => ({ busca: `${t.nome} ${t.codigo}`, celulas: [t.nome, t.tamanho, t.codigo, numero(t.estoque)] })) },
    { id: 'reativados', titulo: 'Produtos reativados', total: c.reativados, colunas: ['Produto', 'Referência'], linhas: () => r.reativados.map(peca) },
    { id: 'ignoradas', titulo: 'Linhas ignoradas', total: c.ignoradas, colunas: ['Linha', 'Código', 'Descrição', 'Motivo'], linhas: () => r.ignoradas.map(i => ({ busca: `${i.codigo} ${i.descricao} ${i.motivo}`, celulas: [i.linha, i.codigo, i.descricao || '—', i.motivo] })) },
  ];
}

const semAcento = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** O que muda, lista por lista: cada número é um botão que abre a lista dele, com busca e páginas. */
export function Conferencia({ resumo }: { resumo: Resumo }) {
  const listas = useMemo(() => listasDe(resumo).filter(l => l.total > 0), [resumo]);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const atual = listas.find(l => l.id === escolhida) ?? listas[0];
  if (!atual)
    return <Card variant="outlined" sx={{ p: 4, textAlign: 'center' }}><Typography sx={{ fontWeight: 700 }}>Nada muda no site</Typography><Typography variant="body2" color="text.secondary">O que a planilha traz já está no site.</Typography></Card>;
  return (
    <Card variant="outlined" sx={{ overflow: 'hidden' }}>
      <Box role="group" aria-label="O que muda" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(auto-fill, minmax(158px, 1fr))' }, gap: 1, p: { xs: 1.5, sm: 2 }, bgcolor: 'marca.bege' }}>
        {listas.map(l => {
          const ativa = l === atual;
          return (
            <Box key={l.id} component="button" type="button" aria-pressed={ativa} onClick={() => setEscolhida(l.id)}
              sx={{ font: 'inherit', textAlign: 'left', cursor: 'pointer', borderRadius: 1.2, px: 1.75, py: 1.25, border: 2, borderColor: ativa ? 'primary.main' : 'transparent', bgcolor: 'background.paper', color: 'text.primary', '&:hover': { borderColor: ativa ? 'primary.main' : 'marca.borda-forte' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'secondary.main', outlineOffset: 2 } }}>
              <Box sx={{ fontSize: 22, fontWeight: 800, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums', color: l.tom === 'perigo' ? 'error.main' : l.tom === 'atencao' ? 'secondary.main' : undefined }}>{numero(l.total)}</Box>
              <Box sx={{ fontSize: 13, color: 'text.secondary', lineHeight: 1.3 }}>{l.titulo}</Box>
            </Box>
          );
        })}
      </Box>
      <TabelaDaLista key={atual.id} lista={atual} />
    </Card>
  );
}

function TabelaDaLista({ lista }: { lista: Lista }) {
  const [busca, setBusca] = useState('');
  const [pagina, setPagina] = useState(0);
  const linhas = useMemo(() => lista.linhas(), [lista]);
  const achadas = useMemo(() => { const t = semAcento(busca.trim()); return t ? linhas.filter(l => semAcento(l.busca).includes(t)) : linhas; }, [linhas, busca]);
  const paginaAtual = Math.min(pagina, Math.max(0, Math.ceil(achadas.length / POR_PAGINA) - 1));
  return (
    <>
      <Stack direction="row" sx={{ px: { xs: 2, sm: 2.5 }, py: 1.75, gap: 1.5, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography component="h3" variant="h6" sx={{ fontSize: 17 }}>{lista.titulo}</Typography>
        {linhas.length > 10 && (
          <TextField size="small" value={busca} onChange={e => { setBusca(e.target.value); setPagina(0); }} placeholder="Buscar nesta lista" sx={{ width: { xs: '100%', sm: 260 } }}
            slotProps={{ htmlInput: { 'aria-label': `Buscar em ${lista.titulo}` }, input: { startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> } }} />
        )}
      </Stack>
      <Box sx={{ overflowX: 'auto', borderTop: 1, borderColor: 'divider' }}>
        <Table size="small">
          <TableHead><TableRow>{lista.colunas.map(c => <TableCell key={c} sx={{ whiteSpace: 'nowrap' }}>{c}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {achadas.slice(paginaAtual * POR_PAGINA, (paginaAtual + 1) * POR_PAGINA).map((l, i) => <TableRow key={i}>{l.celulas.map((c, j) => <TableCell key={j} sx={{ verticalAlign: 'top' }}>{c}</TableCell>)}</TableRow>)}
            {achadas.length === 0 && <TableRow><TableCell colSpan={lista.colunas.length} sx={{ py: 3, textAlign: 'center', color: 'text.secondary' }}>Nada encontrado com “{busca}”.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </Box>
      {lista.total > linhas.length && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', px: 2.5, pt: 1.5 }}>Esta importação guardou só {numero(linhas.length)} de {numero(lista.total)}.</Typography>}
      {achadas.length > POR_PAGINA && <TablePagination component="div" count={achadas.length} page={paginaAtual} onPageChange={(_, p) => setPagina(p)} rowsPerPage={POR_PAGINA} rowsPerPageOptions={[POR_PAGINA]} labelDisplayedRows={({ from, to, count }) => `${from}–${to} de ${numero(count)}`} />}
    </>
  );
}
