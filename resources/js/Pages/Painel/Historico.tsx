import { useState } from 'react';
import { Head, router } from '@inertiajs/react';
import { Box, Button, Card, Chip, Link, Stack, TextField, Typography } from '@mui/material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina, Etiqueta, Vazio } from '@/Components/ui/Basicos';
import { SeletorFiltro } from '@/Components/ui/Filtros';
import { SeletorPeriodo, type Periodo } from '@/Components/ui/SeletorPeriodo';
import { formatarDataHora } from '@/lib/datas';
import { plural } from '@/lib/pedido';

type Campo = { campo: string; de: string | null; para: string | null; variacao?: number | null };
type Linha = { id: number; area: string; areaNome: string; acao: 'criado' | 'editado' | 'apagado'; titulo: string; campos: Campo[]; detalhe: string | null; produtoId: number | null; quem: string | null; em: string };
type Props = {
  linhas: Linha[]; total: number; pagina: number; limite: number; areas: { valor: string; nome: string; n: number }[]; periodo: Periodo; pessoas: { id: string; nome: string }[];
  filtros: { area: string | null; q: string | null; pessoa: string | null; produto: { id: number; nome: string } | null };
};

const ACAO = { criado: 'Criado', editado: 'Alterado', apagado: 'Excluído' } as const;
const COLUNAS = { md: '130px minmax(0, 1fr) minmax(0, 1.3fr) 130px' };

/** Histórico de alterações (Catálogo): cada mudança com o valor de antes e o de depois, quem fez e quando. */
export default function Historico({ linhas, total, pagina, limite, areas, periodo, pessoas, filtros }: Props) {
  const [busca, setBusca] = useState(filtros.q ?? '');
  const doPeriodo: Record<string, string | null> = periodo.tipo === 'mes' ? { mes: periodo.mes } : { periodo: periodo.tipo, data: periodo.data, ano: periodo.ano, de: periodo.de, ate: periodo.ate };
  const outros = { area: filtros.area, q: filtros.q, pessoa: filtros.pessoa, produto: filtros.produto ? String(filtros.produto.id) : null };
  const url = (m: Record<string, string | null>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...doPeriodo, ...outros, ...m })) if (v) p.set(k, v);
    return `/painel/historico?${p}`;
  };
  const todas = areas.reduce((t, a) => t + a.n, 0);
  return (
    <PainelLayout>
      <Head title="Histórico de alterações" />
      <CabecalhoPagina sobre="Catálogo" titulo="Histórico de alterações" acoes={<SeletorPeriodo key={JSON.stringify(periodo)} base="/painel/historico" p={periodo} extra={outros} comTudo />}>
        O que mudou nos preços, nas peças e no resto do catálogo, com o valor de antes e o de depois.
      </CabecalhoPagina>

      <Stack direction="row" role="navigation" aria-label="Assunto" sx={{ gap: 0.75, flexWrap: 'wrap', mb: 2 }}>
        {[{ valor: '', nome: 'Tudo', n: todas }, ...areas].map(a => {
          const ativo = (filtros.area ?? '') === a.valor;
          return <Chip key={a.valor} component="a" href={url({ area: a.valor || null })} clickable aria-current={ativo ? 'page' : undefined} label={`${a.nome} · ${a.n.toLocaleString('pt-BR')}`} color={ativo ? 'primary' : 'default'} variant={ativo ? 'filled' : 'outlined'} />;
        })}
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1.5, mb: 2, alignItems: { sm: 'center' } }}>
        <Box component="form" role="search" onSubmit={e => { e.preventDefault(); router.get(url({ q: busca.trim() || null })); }} sx={{ display: 'flex', gap: 1, flex: 1, maxWidth: { sm: 460 } }}>
          <TextField size="small" fullWidth value={busca} onChange={e => setBusca(e.target.value)} placeholder="Referência, nome, marca ou cupom" slotProps={{ htmlInput: { 'aria-label': 'Buscar no histórico', maxLength: 60 } }} />
          <Button type="submit" variant="contained">Buscar</Button>
        </Box>
        <SeletorFiltro rotulo="Quem" opcoes={[{ rotulo: 'Todas as pessoas', href: url({ pessoa: null }), ativo: !filtros.pessoa }, ...pessoas.map(p => ({ rotulo: p.nome, href: url({ pessoa: p.id }), ativo: filtros.pessoa === p.id }))]} />
      </Stack>
      {(filtros.produto || filtros.q) && (
        <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap', mb: 1.5 }}>
          {filtros.produto && <Chip label={`Peça: ${filtros.produto.nome}`} onDelete={() => router.get(url({ produto: null }))} />}
          {filtros.q && <Chip label={`Busca: ${filtros.q}`} onDelete={() => router.get(url({ q: null }))} />}
        </Stack>
      )}
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{plural(total, 'alteração', 'alterações')} · {periodo.rotulo}</Typography>

      {linhas.length === 0 ? <Vazio>Nenhuma alteração com esses filtros.</Vazio> : (
        <Card variant="outlined">
          <Box aria-hidden sx={{ display: { xs: 'none', md: 'grid' }, gridTemplateColumns: COLUNAS, gap: 2, px: 2.5, py: 1.25, borderBottom: 1, borderColor: 'divider', fontSize: 13, fontWeight: 600, color: 'text.secondary' }}>
            <span>Quando</span><span>Onde</span><span>Antes → depois</span><span>Quem</span>
          </Box>
          <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {linhas.map(l => <Item key={l.id} l={l} comArea={!filtros.area} />)}
          </Box>
        </Card>
      )}
      {total > linhas.length && linhas.length < limite && <Box sx={{ mt: 3, textAlign: 'center' }}><Button variant="outlined" onClick={() => router.get(url({ pagina: String(pagina + 1) }), {}, { preserveScroll: true, preserveState: true })}>Carregar mais</Button></Box>}
      {total > linhas.length && linhas.length >= limite && <Typography variant="body2" color="text.secondary" sx={{ mt: 3, textAlign: 'center' }}>Para ver as mais antigas, escolha um período menor.</Typography>}
    </PainelLayout>
  );
}

function Item({ l, comArea }: { l: Linha; comArea: boolean }) {
  const [tudo, setTudo] = useState(false);
  const campos = tudo ? l.campos : l.campos.slice(0, 4);
  return (
    <Box component="li" sx={{ display: 'grid', gridTemplateColumns: COLUNAS, columnGap: 2, rowGap: 0.75, px: 2.5, py: 1.75, alignItems: 'start', fontSize: 14, '& + &': { borderTop: 1, borderColor: 'divider' } }}>
      <Typography component="time" dateTime={l.em} variant="body2" color="text.secondary" sx={{ fontVariantNumeric: 'tabular-nums' }}>{formatarDataHora(l.em)}</Typography>
      <Box sx={{ minWidth: 0 }}>
        {l.produtoId ? <Link href={`/painel/produtos/${l.produtoId}`} sx={{ fontWeight: 600 }}>{l.titulo}</Link> : <Box component="span" sx={{ fontWeight: 600 }}>{l.titulo}</Box>}
        <Stack direction="row" sx={{ gap: 0.75, mt: 0.5, flexWrap: 'wrap', alignItems: 'center' }}>
          <Etiqueta cor={l.acao === 'criado' ? 'oliva' : l.acao === 'apagado' ? 'vermelho' : 'contorno'}>{comArea ? `${l.areaNome} · ${ACAO[l.acao]}` : ACAO[l.acao]}</Etiqueta>
          {l.detalhe && <Typography variant="caption" color="text.secondary">{l.detalhe}</Typography>}
        </Stack>
      </Box>
      <Stack spacing={0.5} sx={{ minWidth: 0 }}>
        {campos.map((c, i) => (
          <Box key={i} sx={{ overflowWrap: 'anywhere' }}>
            <Box component="span" sx={{ color: 'text.secondary' }}>{c.campo}: </Box>
            {l.acao === 'editado' ? <>{c.de ?? 'vazio'} <span aria-label="para">→</span> <strong>{c.para ?? 'vazio'}</strong></> : <strong>{c.para ?? c.de}</strong>}
            {!!c.variacao && <Box component="span" sx={{ ml: 0.75, color: c.variacao < 0 ? 'error.main' : 'success.main', fontWeight: 600, whiteSpace: 'nowrap' }}>{c.variacao > 0 ? '+' : '−'}{Math.abs(c.variacao).toLocaleString('pt-BR')}%</Box>}
          </Box>
        ))}
        {l.campos.length > 4 && <Button size="small" aria-expanded={tudo} onClick={() => setTudo(t => !t)} sx={{ alignSelf: 'flex-start', px: 0, minWidth: 0 }}>{tudo ? 'Mostrar menos' : `Mais ${plural(l.campos.length - 4, 'campo', 'campos')}`}</Button>}
      </Stack>
      <Typography variant="body2" color="text.secondary">{l.quem ?? 'Sistema'}</Typography>
    </Box>
  );
}
