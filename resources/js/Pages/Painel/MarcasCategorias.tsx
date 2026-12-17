import { useState } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Alert, Box, Button, Card, FormControlLabel, Link, MenuItem, Stack, Switch, Tab, Tabs, TextField, Typography } from '@mui/material';
import PainelLayout from '@/Layouts/PainelLayout';
import { BotaoNovo, CabecalhoPagina, Vazio } from '@/Components/ui/Basicos';
import { Dialogo, Rodape } from '@/Components/ui/Dialogo';
import { normalizar } from '@/lib/catalogo';
import { plural } from '@/lib/pedido';

type Tipo = 'marcas' | 'categorias';
type Item = { id: number; nome: string; noMenu: boolean; grupo: string | null; pecas: number; emEstoque: number; cupons: number; fixa: boolean; semMarca: boolean };
type Grupo = { valor: string; rotulo: string };
type NomeNaPlanilha = { id: number; nome: string; marcaId: number | null; semMarca: boolean };
type Janela = { tipo: 'nova' } | { tipo: 'editar' | 'juntar' | 'apagar'; item: Item };

const UMA: Record<Tipo, string> = { marcas: 'marca', categorias: 'categoria' };
const SEM_GRUPO = 'Outras peças';

/** Marcas e categorias do catálogo: nomes, grupos e quais aparecem no menu da loja. */
export default function MarcasCategorias({ marcas, categorias, grupos, nomesDaPlanilha }: { marcas: Item[]; categorias: Item[]; grupos: Grupo[]; nomesDaPlanilha: NomeNaPlanilha[] }) {
  const { props, url } = usePage();
  const gestor = props.usuario?.papel === 'gestor';
  const aba = new URLSearchParams(url.split('?')[1] ?? '').get('aba');
  const tipo: Tipo = aba === 'categorias' ? 'categorias' : 'marcas';
  const naPlanilha = aba === 'planilha';
  const [janela, setJanela] = useState<Janela | null>(null);
  const [busca, setBusca] = useState('');
  const itens = tipo === 'marcas' ? marcas : categorias;
  const uma = UMA[tipo];
  const visiveis = itens.filter(m => normalizar(m.nome).includes(normalizar(busca)));
  const fechar = () => setJanela(null);
  return (
    <PainelLayout>
      <Head title="Marcas e categorias" />
      <CabecalhoPagina sobre="Catálogo" titulo="Marcas e categorias" acoes={!naPlanilha && <BotaoNovo onClick={() => setJanela({ tipo: 'nova' })}>Nova {uma}</BotaoNovo>}>
        Corrija os nomes, junte as repetidas e escolha o que aparece no menu da loja. O que ficar fora do menu continua no filtro do catálogo.
      </CabecalhoPagina>
      <Tabs value={naPlanilha ? 'planilha' : tipo} variant="scrollable" onChange={(_, v: Tipo | 'planilha') => { setBusca(''); router.get(`/painel/marcas-e-categorias${v === 'marcas' ? '' : `?aba=${v}`}`, {}, { preserveScroll: true, preserveState: true, replace: true }); }} sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="marcas" label={`Marcas (${marcas.length})`} />
        <Tab value="categorias" label={`Categorias (${categorias.length})`} />
        <Tab value="planilha" label={`Nomes na planilha (${nomesDaPlanilha.length})`} />
      </Tabs>
      {naPlanilha ? <NomesNaPlanilha nomes={nomesDaPlanilha} marcas={marcas} /> : <>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1.5, justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 2 }}>
        <Typography variant="body2" color="text.secondary">{itens.filter(m => m.noMenu).length} de {plural(itens.length, uma, tipo)} no menu da loja</Typography>
        <TextField value={busca} onChange={e => setBusca(e.target.value)} placeholder={`Buscar ${uma}`} slotProps={{ htmlInput: { 'aria-label': `Buscar ${uma}` } }} />
      </Stack>
      {!visiveis.length ? <Vazio>Nenhuma {uma} encontrada.</Vazio> : (
        <Card>
          {visiveis.map((m, i) => (
            <Box key={m.id} sx={{ px: 2, py: 1.5, borderTop: i ? 1 : 0, borderColor: 'divider', display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 190px 250px' }, gap: { xs: 1, md: 2 }, alignItems: 'center' }}>
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{m.nome}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {tipo === 'categorias' && <>{grupos.find(g => g.valor === m.grupo)?.rotulo ?? SEM_GRUPO} · </>}
                  {m.pecas ? <><Link href={`/painel/produtos?${uma}=${m.id}`}>{plural(m.pecas, 'peça', 'peças')}</Link> · {m.emEstoque} à venda com estoque</> : 'Sem peças'}
                </Typography>
                {m.fixa && <Typography variant="caption" color="text.secondary">{m.semMarca ? 'Para as peças sem marca. Na loja, elas aparecem sem o nome da marca.' : 'A importação da planilha usa este nome, por isso ele não muda.'}</Typography>}
                {m.noMenu && !m.emEstoque && <Typography variant="caption" color="warning.main" sx={{ display: 'block' }}>Sem estoque: por enquanto, não aparece no menu.</Typography>}
              </Box>
              {m.semMarca ? <span /> : <FormControlLabel label="No menu da loja" slotProps={{ typography: { variant: 'body2' } }}
                control={<Switch checked={m.noMenu} onChange={(_, v) => router.post(`/painel/${tipo}/${m.id}/menu`, { noMenu: v }, { preserveScroll: true, preserveState: true })} slotProps={{ input: { 'aria-label': `${m.nome} no menu da loja` } }} />} />}
              <Stack direction="row" sx={{ gap: 0.5, justifyContent: { md: 'flex-end' }, flexWrap: 'wrap' }}>
                {!m.fixa && <>
                  <Button size="small" onClick={() => setJanela({ tipo: 'editar', item: m })}>Editar</Button>
                  {gestor && <Button size="small" onClick={() => setJanela({ tipo: 'juntar', item: m })}>Juntar</Button>}
                  {gestor && (tipo === 'marcas' || !m.pecas) && <Button size="small" color="error" onClick={() => setJanela({ tipo: 'apagar', item: m })}>Apagar</Button>}
                </>}
              </Stack>
            </Box>
          ))}
        </Card>
      )}
      </>}
      {(janela?.tipo === 'nova' || janela?.tipo === 'editar') && <JanelaEditar tipo={tipo} item={janela.tipo === 'editar' ? janela.item : null} grupos={grupos} fechar={fechar} />}
      {janela?.tipo === 'juntar' && <JanelaJuntar tipo={tipo} item={janela.item} itens={itens} fechar={fechar} />}
      {janela?.tipo === 'apagar' && <JanelaApagar tipo={tipo} item={janela.item} fechar={fechar} />}
    </PainelLayout>
  );
}

/** Como cada marca é escrita na planilha da loja e qual é no site. Trocar aqui vale para as próximas importações. */
function NomesNaPlanilha({ nomes, marcas }: { nomes: NomeNaPlanilha[]; marcas: Item[] }) {
  const SEM = 'sem';
  if (!nomes.length) return <Vazio>Nenhum nome ainda. Eles entram quando você importa uma planilha com a coluna Marca.</Vazio>;
  return (
    <>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>À esquerda, o nome que vem na planilha; à direita, a marca que ele é no site. A troca vale nas próximas importações.</Typography>
      <Card>
        {nomes.map((n, i) => (
          <Box key={n.id} sx={{ px: 2, py: 1.25, borderTop: i ? 1 : 0, borderColor: 'divider', display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'minmax(0, 1fr) 280px' }, gap: { xs: 1, sm: 2 }, alignItems: 'center' }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{n.nome}</Typography>
              {!n.marcaId && !n.semMarca && <Typography variant="caption" color="warning.main">A marca foi apagada. Escolha outra.</Typography>}
            </Box>
            <TextField select size="small" value={n.semMarca ? SEM : n.marcaId ?? ''} fullWidth slotProps={{ htmlInput: { 'aria-label': `Marca no site de ${n.nome}` } }}
              onChange={e => router.put(`/painel/marcas-da-planilha/${n.id}`, { marcaId: e.target.value === SEM ? null : Number(e.target.value) }, { preserveScroll: true, preserveState: true })}>
              <MenuItem value={SEM}>Sem marca (vale a do fornecedor)</MenuItem>
              {marcas.filter(m => !m.semMarca).map(m => <MenuItem key={m.id} value={m.id}>{m.nome}</MenuItem>)}
            </TextField>
          </Box>
        ))}
      </Card>
    </>
  );
}

type ComErro = Record<string, string | undefined>;

function JanelaEditar({ tipo, item, grupos, fechar }: { tipo: Tipo; item: Item | null; grupos: Grupo[]; fechar: () => void }) {
  const form = useForm({ nome: item?.nome ?? '', grupo: item?.grupo ?? '', noMenu: tipo === 'categorias' });
  const erros = form.errors as ComErro;
  const salvar = () => {
    if (!form.data.nome.trim() || form.processing) return;
    const opcoes = { preserveScroll: true, preserveState: true, onSuccess: fechar };
    if (item) form.put(`/painel/${tipo}/${item.id}`, opcoes);
    else form.post(`/painel/${tipo}`, opcoes);
  };
  return (
    <Dialogo titulo={item ? `Editar ${item.nome}` : `Nova ${UMA[tipo]}`} aberto fechar={fechar} largura="xs">
      <TextField label="Nome" value={form.data.nome} onChange={e => form.setData('nome', e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); salvar(); } }}
        autoFocus fullWidth sx={{ mt: 0.5 }} slotProps={{ htmlInput: { maxLength: tipo === 'marcas' ? 40 : 60 } }} />
      {tipo === 'categorias' && (
        <TextField select label="Grupo" value={form.data.grupo} onChange={e => form.setData('grupo', e.target.value)} fullWidth helperText="Onde a categoria aparece no menu e no filtro da loja."
          slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}>
          {grupos.map(g => <MenuItem key={g.valor} value={g.valor}>{g.rotulo}</MenuItem>)}
          <MenuItem value="">{SEM_GRUPO}</MenuItem>
        </TextField>
      )}
      {item ? <Typography variant="body2" color="text.secondary">O novo nome vale nas peças e nas próximas importações da planilha. Os pedidos antigos continuam com o nome da época.</Typography>
        : <FormControlLabel control={<Switch checked={form.data.noMenu} onChange={(_, v) => form.setData('noMenu', v)} />} label="Mostrar no menu da loja" />}
      <Rodape erro={erros.nome ?? erros.grupo ?? erros.erro} salvando={form.processing} podeSalvar={!!form.data.nome.trim()} salvar={salvar} cancelar={fechar} />
    </Dialogo>
  );
}

function JanelaJuntar({ tipo, item, itens, fechar }: { tipo: Tipo; item: Item; itens: Item[]; fechar: () => void }) {
  const form = useForm({ destinoId: '' });
  const destino = itens.find(m => String(m.id) === form.data.destinoId);
  const erros = form.errors as ComErro;
  return (
    <Dialogo titulo={`Juntar ${item.nome} com outra ${UMA[tipo]}`} aberto fechar={fechar} largura="xs">
      <TextField select label={`${tipo === 'marcas' ? 'Marca' : 'Categoria'} que fica`} value={form.data.destinoId} onChange={e => form.setData('destinoId', e.target.value)} fullWidth sx={{ mt: 0.5 }}>
        {itens.filter(m => m.id !== item.id).map(m => <MenuItem key={m.id} value={String(m.id)}>{m.nome}</MenuItem>)}
      </TextField>
      {destino && (
        <Alert severity="warning">
          {item.pecas ? `${plural(item.pecas, 'peça passa', 'peças passam')} para ${destino.nome}, e ` : ''}{item.nome} deixa de existir. Não dá para desfazer.
          {item.cupons > 0 && ` ${plural(item.cupons, 'cupom passa', 'cupons passam')} a valer para ${destino.nome}.`}
        </Alert>
      )}
      <Rodape erro={erros.erro ?? erros.destinoId} salvando={form.processing} podeSalvar={!!destino} rotulo="Juntar" perigo cancelar={fechar}
        salvar={() => form.post(`/painel/${tipo}/${item.id}/juntar`, { preserveScroll: true, preserveState: true, onSuccess: fechar })} />
    </Dialogo>
  );
}

function JanelaApagar({ tipo, item, fechar }: { tipo: Tipo; item: Item; fechar: () => void }) {
  const form = useForm({});
  return (
    <Dialogo titulo={`Apagar ${item.nome}?`} aberto fechar={fechar} largura="xs">
      {item.pecas ? (
        <Alert severity="warning">{plural(item.pecas, 'peça passa', 'peças passam')} para “Marca não informada” e {item.pecas === 1 ? 'continua' : 'continuam'} à venda, sem nome de marca na loja. Não dá para desfazer.</Alert>
      ) : <Typography>Esta {UMA[tipo]} não tem peças e sai da lista.</Typography>}
      <Rodape erro={(form.errors as ComErro).erro} salvando={form.processing} podeSalvar rotulo="Apagar" perigo cancelar={fechar}
        salvar={() => form.delete(`/painel/${tipo}/${item.id}`, { preserveScroll: true, preserveState: true, onSuccess: fechar })} />
    </Dialogo>
  );
}
