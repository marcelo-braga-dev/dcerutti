import { Head, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { Box, Button, Card, CardContent, Chip, Link, MenuItem, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';

import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina, Etiqueta, Foto, Vazio, BotaoNovo } from '@/Components/ui/Basicos';
import { brl } from '@/lib/dinheiro';
import { plural } from '@/lib/pedido';

type Produto = {
  id: number; referencia: string; nome: string; marca: string; categoria: string; ativo: boolean; imperdivel: boolean; preco: number; precoCheio: number; custo?: number | null; imagem: string | null;
  variantes: { tamanho: string; estoque: number; reservado: number }[];
};
type Filtro = 'marca' | 'categoria' | 'genero' | 'tamanho' | 'fornecedor';
type Props = {
  /** aCusto, lucro, margem e semCusto só vêm para quem vê custo (o gestor). */
  indicadores: { modelos: number; pecas: number; aVenda: number; semFoto: number; aCusto?: number; lucro?: number; margem?: number; semCusto?: number };
  produtos: Produto[]; total: number; pagina: number; filtros: { q: string | null; filtro: string | null; marca: { id: number; nome: string } | null; categoria: { id: number; nome: string } | null; genero: string | null; tamanho: string | null; fornecedor: string | null };
  /** As opções de cada select, com quantos produtos cada uma traz junto dos outros filtros. */
  opcoes: Record<Filtro, { valor: string; rotulo: string; total: number }[]>;
};

const FILTROS = [['', 'Todos'], ['sem-foto', 'Sem foto'], ['sem-custo', 'Sem custo'], ['esgotados', 'Esgotados'], ['inativos', 'Inativos']] as const;

const SELECTS: { id: Filtro; rotulo: string; todos: string }[] = [
  { id: 'marca', rotulo: 'Marca', todos: 'Todas' }, { id: 'categoria', rotulo: 'Categoria', todos: 'Todas' }, { id: 'genero', rotulo: 'Gênero', todos: 'Todos' },
  { id: 'tamanho', rotulo: 'Tamanho em estoque', todos: 'Todos' }, { id: 'fornecedor', rotulo: 'Fornecedor', todos: 'Todos' },
];

function Kpi({ rotulo, valor, detalhe, escuro }: { rotulo: string; valor: string; detalhe: string; escuro?: boolean }) {
  return (
    <Card sx={escuro ? { bgcolor: 'primary.main', color: 'primary.contrastText', borderColor: 'primary.main' } : undefined}><CardContent>
      <Typography variant="overline" sx={{ opacity: 0.8 }}>{rotulo}</Typography>
      <Typography variant="h5" sx={{ fontWeight: 800 }}>{valor}</Typography>
      <Typography variant="caption" sx={{ opacity: 0.75 }}>{detalhe}</Typography>
    </CardContent></Card>
  );
}

/** Porta de src/app/(painel)/painel/produtos/page.tsx. O gerente vê o mesmo, sem custo, margem e lucro. */
export default function Produtos({ indicadores: ind, produtos, total, pagina, filtros, opcoes }: Props) {
  const verCusto = !!usePage().props.usuario?.permissoes.custo;
  const [busca, setBusca] = useState(filtros.q ?? '');
  const escolhidos: Record<Filtro, string | null> = { marca: filtros.marca ? String(filtros.marca.id) : null, categoria: filtros.categoria ? String(filtros.categoria.id) : null, genero: filtros.genero, tamanho: filtros.tamanho, fornecedor: filtros.fornecedor };
  const filtrando = !!(filtros.q || filtros.filtro || Object.values(escolhidos).some(Boolean));
  const url = (m: Record<string, string | null>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ q: filtros.q, filtro: filtros.filtro, ...escolhidos, ...m })) if (v) p.set(k, v);
    return `/painel/produtos${p.toString() ? `?${p}` : ''}`;
  };
  return (
    <PainelLayout>
      <Head title="Produtos" />
      <CabecalhoPagina sobre="Catálogo e estoque" titulo={verCusto ? 'Produtos e custos' : 'Produtos e estoque'} acoes={<>{ind.semFoto > 0 && <Button variant="outlined" href="/painel/produtos/fotos">Fotos ({ind.semFoto} sem foto)</Button>}<BotaoNovo href="/painel/produtos/novo">Novo produto</BotaoNovo></>} />
      <Box sx={{ display: 'grid', gridTemplateColumns: { sm: '1fr 1fr', xl: verCusto ? 'repeat(4, 1fr)' : 'repeat(2, 1fr)' }, gap: 1.5, mb: 4 }}>
        <Kpi rotulo="Peças em estoque" valor={ind.pecas.toLocaleString('pt-BR')} detalhe={`${ind.modelos} modelos ativos · ${ind.semFoto} sem foto`} />
        {verCusto && <Kpi rotulo="Estoque a preço de custo" valor={brl(ind.aCusto ?? 0)} detalhe={ind.semCusto ? `${plural(ind.semCusto, 'produto', 'produtos')} sem custo` : 'Capital parado em mercadoria'} />}
        <Kpi rotulo="Estoque a preço de venda" valor={brl(ind.aVenda)} detalhe="Receita potencial" />
        {verCusto && <Kpi rotulo="Lucro potencial" valor={brl(ind.lucro ?? 0)} detalhe={`${Math.round((ind.margem ?? 0) * 100)}% de margem média`} escuro />}
      </Box>
      <Stack direction={{ xs: 'column', md: 'row' }} sx={{ gap: 1.5, justifyContent: 'space-between', mb: 2 }}>
        <Stack direction="row" sx={{ gap: 0.75, flexWrap: 'wrap' }}>
          {FILTROS.filter(([f]) => verCusto || f !== 'sem-custo').map(([f, rotulo]) => <Chip key={f} component="a" href={url({ filtro: f || null, pagina: null })} clickable label={rotulo} color={(filtros.filtro ?? '') === f ? 'primary' : 'default'} variant={(filtros.filtro ?? '') === f ? 'filled' : 'outlined'} />)}
        </Stack>
        <Box component="form" onSubmit={e => { e.preventDefault(); router.get(url({ q: busca.trim() || null, pagina: null })); }} sx={{ display: 'flex', gap: 1 }}>
          <TextField value={busca} onChange={e => setBusca(e.target.value)} placeholder="Nome, referência ou código" aria-label="Buscar produto" />
          <Button type="submit" variant="contained">Buscar</Button>
        </Box>
      </Stack>
      <Box role="group" aria-label="Filtros" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(3, 1fr)', lg: 'repeat(5, 1fr)' }, gap: 1.5, mb: 2 }}>
        {SELECTS.map(s => (
          <TextField key={s.id} select size="small" label={s.rotulo} value={escolhidos[s.id] ?? ''} sx={{ minWidth: 0, '&:last-child': { gridColumn: { xs: '1 / -1', md: 'auto' } } }}
            onChange={e => router.get(url({ [s.id]: e.target.value || null, q: busca.trim() || null, pagina: null }), {}, { preserveScroll: true, preserveState: true })}
            slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true, renderValue: v => opcoes[s.id].find(o => o.valor === v)?.rotulo ?? s.todos, MenuProps: { slotProps: { paper: { sx: { maxHeight: 380 } } } } } }}>
            <MenuItem value="">{s.todos}</MenuItem>
            {opcoes[s.id].map(o => <MenuItem key={o.valor} value={o.valor} sx={{ gap: 2, justifyContent: 'space-between' }}><span>{o.rotulo}</span><Box component="span" sx={{ fontSize: 13, color: 'text.secondary' }}>{o.total}</Box></MenuItem>)}
          </TextField>
        ))}
      </Box>
      <Stack direction="row" sx={{ gap: 1, alignItems: 'center', minHeight: 32, mb: 1 }}>
        <Typography variant="body2" color="text.secondary" role="status">{plural(total, 'produto', 'produtos')}</Typography>
        {filtrando && <Button size="small" onClick={() => { setBusca(''); router.get('/painel/produtos', {}, { preserveScroll: true, preserveState: true }); }}>Limpar filtros</Button>}
      </Stack>
      {produtos.length === 0 ? <Vazio>Nenhum produto encontrado.</Vazio> : (
        <TableContainer component={Card}>
          <Table size="small" sx={{ minWidth: 980 }}>
            <TableHead><TableRow><TableCell>Produto</TableCell><TableCell>Marca</TableCell><TableCell>Categoria</TableCell><TableCell>Preço</TableCell>{verCusto && <TableCell>Custo</TableCell>}<TableCell>Estoque</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {produtos.map(p => {
                const estoque = p.variantes.filter(v => v.estoque > 0).map(v => `${v.tamanho} (${v.estoque}${v.reservado ? `, ${v.reservado} res.` : ''})`).join('  ');
                return (
                  <TableRow key={p.id} hover sx={{ opacity: p.ativo ? 1 : 0.5 }}>
                    <TableCell>
                      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center' }}>
                        <Foto src={p.imagem} largura={40} />
                        <Box sx={{ minWidth: 0 }}>
                          <Link href={`/painel/produtos/${p.id}`}>{p.nome}</Link>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'flex', gap: 0.5, alignItems: 'center', flexWrap: 'wrap' }}>{p.referencia} {!p.ativo && <Etiqueta cor="cinza">Inativo</Etiqueta>} {p.imperdivel && <Etiqueta cor="vermelho">Imperdível</Etiqueta>}</Typography>
                        </Box>
                      </Stack>
                    </TableCell>
                    <TableCell>{p.marca}</TableCell>
                    <TableCell>{p.categoria}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{brl(p.preco)}{p.precoCheio > p.preco && <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textDecoration: 'line-through' }}>{brl(p.precoCheio)}</Typography>}</TableCell>
                    {verCusto && <TableCell sx={{ whiteSpace: 'nowrap' }}>{p.custo != null ? brl(p.custo) : <Box component="span" sx={{ color: 'error.main' }}>—</Box>}</TableCell>}
                    <TableCell sx={{ fontSize: 12 }}>{estoque || <Box component="span" sx={{ color: 'error.main' }}>Esgotado</Box>}</TableCell>
                    <TableCell align="right"><Button size="small" href={`/painel/produtos/${p.id}`}>Editar</Button></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {total > produtos.length && <Box sx={{ mt: 3, textAlign: 'center' }}><Button variant="outlined" onClick={() => router.get(url({ pagina: String(pagina + 1) }), {}, { preserveScroll: true, preserveState: true })}>Carregar mais</Button></Box>}
    </PainelLayout>
  );
}
