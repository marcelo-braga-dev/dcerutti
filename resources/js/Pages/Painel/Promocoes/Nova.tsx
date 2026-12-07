import { useState } from 'react';
import { Head, useForm } from '@inertiajs/react';
import { Alert, Box, Button, Card, Checkbox, FormControlLabel, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina } from '@/Components/ui/Basicos';
import { brl } from '@/lib/dinheiro';
import { postJson } from '@/lib/http';

type Opcao = { id: number; nome: string };
type Item = { id: number; referencia: string; nome: string; marca: string; preco: number; precoCheio: number; de: number; por: number; cheioPara?: number };
type Pulado = { id: number; referencia: string; nome: string; marca: string; motivo: string };
type Previa = { itens: Item[]; pulados: Pulado[]; total: number };
type Props = { marcas: Opcao[]; categorias: Opcao[]; fornecedores: string[]; maxPecas: number };

const GENEROS = [['', 'Todos'], ['feminino', 'Feminino'], ['masculino', 'Masculino'], ['unissex', 'Unissex']] as const;

/**
 * Nova promoção ou reajuste (docs/06): escolher as peças pelos filtros, ver a prévia (de → por) e confirmar. A prévia
 * precisa estar em dia com o que está na tela para confirmar.
 */
export default function NovaPromocao({ marcas, categorias, fornecedores, maxPecas }: Props) {
  const form = useForm({
    tipo: 'promocao' as 'promocao' | 'reajuste', nome: '', percentual: '', final90: false, inicio: '', fim: '',
    filtros: { marcaId: '', categoriaId: '', fornecedor: '', genero: '', q: '' }, excluidos: [] as number[],
  });
  const d = form.data;
  const e = form.errors as Record<string, string>;
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [chave, setChave] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [desmarcados, setDesmarcados] = useState<Set<number>>(new Set());
  const promo = d.tipo === 'promocao';
  const chaveAtual = JSON.stringify([d.tipo, d.percentual, d.final90, d.filtros]);
  const emDia = previa !== null && chave === chaveAtual;
  const filtro = (k: keyof typeof d.filtros, v: string) => form.setData('filtros', { ...d.filtros, [k]: v });

  const verPrevia = async () => {
    setCarregando(true); setErro(null);
    const r = await postJson<({ ok: true } & Previa) | { ok: false; erro: string }>('/painel/promocoes/previa', { ...d, excluidos: [] }).catch(() => ({ ok: false as const, erro: 'Sem conexão. Tente de novo.' }));
    setCarregando(false);
    if (!r.ok) { setPrevia(null); return setErro(r.erro); }
    setPrevia(r); setChave(chaveAtual); setDesmarcados(new Set());
  };
  const alternar = (id: number) => setDesmarcados(s => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const entram = previa ? previa.itens.filter(i => !desmarcados.has(i.id)).length : 0;
  const confirmar = () => { form.transform(x => ({ ...x, excluidos: [...desmarcados] })); form.post('/painel/promocoes'); };

  return (
    <PainelLayout>
      <Head title="Nova promoção" />
      <CabecalhoPagina sobre="Promoções e reajustes" titulo={promo ? 'Nova promoção' : 'Novo reajuste'} />
      <Box sx={{ display: 'grid', gridTemplateColumns: { lg: '380px 1fr' }, gap: 3, alignItems: 'start' }}>
        <Card variant="outlined" sx={{ p: 2.5, display: 'grid', gap: 2 }}>
          <ToggleButtonGroup exclusive fullWidth size="small" value={d.tipo} onChange={(_, v) => v && form.setData('tipo', v)}>
            <ToggleButton value="promocao">Promoção</ToggleButton>
            <ToggleButton value="reajuste">Reajuste de preço</ToggleButton>
          </ToggleButtonGroup>
          <Typography variant="body2" color="text.secondary">
            {promo ? 'O preço "por" fica X% abaixo do preço cheio de cada peça. No fim, cada peça volta ao preço de antes (se ninguém mudou o preço no meio tempo).'
              : 'Preço e preço cheio mudam X% na hora: use número negativo para baixar. Peças em promoção ficam de fora.'}
          </Typography>
          <TextField label="Nome" placeholder={promo ? 'Liquida de inverno' : 'Reajuste de março'} value={d.nome} onChange={x => form.setData('nome', x.target.value)} error={!!e.nome} helperText={e.nome} />
          <TextField label={promo ? 'Desconto' : 'Reajuste'} type="number" value={d.percentual} onChange={x => form.setData('percentual', x.target.value)} error={!!e.percentual} helperText={e.percentual ?? (promo ? 'De 1% a 90%.' : 'De -50% a +100%.')}
            slotProps={{ input: { endAdornment: <Typography color="text.secondary">%</Typography> } }} />
          <FormControlLabel control={<Checkbox checked={d.final90} onChange={x => form.setData('final90', x.target.checked)} />} label="Terminar os preços em ,90 (sempre para baixo)" />
          {promo && <>
            <TextField label="Começa" type="datetime-local" value={d.inicio} onChange={x => form.setData('inicio', x.target.value)} error={!!e.inicio} helperText={e.inicio ?? 'Em branco: começa ao confirmar.'} slotProps={{ inputLabel: { shrink: true } }} />
            <TextField label="Termina" type="datetime-local" value={d.fim} onChange={x => form.setData('fim', x.target.value)} error={!!e.fim} helperText={e.fim ?? 'Em branco: fica até alguém encerrar.'} slotProps={{ inputLabel: { shrink: true } }} />
          </>}
          <Typography variant="subtitle2" sx={{ mt: 1 }}>Quais peças</Typography>
          <TextField select label="Marca" value={d.filtros.marcaId} onChange={x => filtro('marcaId', x.target.value)}><MenuItem value="">Todas</MenuItem>{marcas.map(m => <MenuItem key={m.id} value={String(m.id)}>{m.nome}</MenuItem>)}</TextField>
          <TextField select label="Categoria" value={d.filtros.categoriaId} onChange={x => filtro('categoriaId', x.target.value)}><MenuItem value="">Todas</MenuItem>{categorias.map(c => <MenuItem key={c.id} value={String(c.id)}>{c.nome}</MenuItem>)}</TextField>
          {fornecedores.length > 0 && <TextField select label="Fornecedor" value={d.filtros.fornecedor} onChange={x => filtro('fornecedor', x.target.value)}><MenuItem value="">Todos</MenuItem>{fornecedores.map(f => <MenuItem key={f} value={f}>{f}</MenuItem>)}</TextField>}
          <TextField select label="Gênero" value={d.filtros.genero} onChange={x => filtro('genero', x.target.value)}>{GENEROS.map(([v, r]) => <MenuItem key={v} value={v}>{r}</MenuItem>)}</TextField>
          <TextField label="Nome ou referência contém" value={d.filtros.q} onChange={x => filtro('q', x.target.value)} />
          <Button variant="outlined" onClick={verPrevia} loading={carregando} disabled={!d.percentual}>Ver prévia</Button>
          <Typography variant="caption" color="text.secondary">Só peças ativas, até {maxPecas} por vez.</Typography>
        </Card>

        <Box sx={{ display: 'grid', gap: 2 }}>
          {erro && <Alert severity="error">{erro}</Alert>}
          {e.erro && <Alert severity="error">{e.erro}</Alert>}
          {!previa ? <Card variant="outlined" sx={{ p: 3 }}><Typography color="text.secondary">Escolha o percentual e os filtros e clique em Ver prévia para conferir peça por peça antes de confirmar.</Typography></Card> : <>
            {!emDia && <Alert severity="warning">Você mudou o percentual ou os filtros: clique em Ver prévia de novo.</Alert>}
            <Card variant="outlined" sx={{ p: 2.5, display: 'grid', gap: 1.5 }}>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                <Typography sx={{ fontWeight: 700 }}>{entram} {entram === 1 ? 'peça entra' : 'peças entram'}{previa.pulados.length ? ` · ${previa.pulados.length} de fora` : ''}</Typography>
                <Button variant="contained" onClick={confirmar} loading={form.processing} disabled={!emDia || !entram || !d.nome.trim()}>
                  {promo ? (d.inicio ? 'Agendar promoção' : 'Pôr no ar agora') : 'Aplicar reajuste'}
                </Button>
              </Stack>
              {!d.nome.trim() && <Typography variant="caption" color="secondary.main">Dê um nome para confirmar.</Typography>}
              <Box sx={{ maxHeight: 520, overflow: 'auto', borderTop: 1, borderColor: 'divider' }}>
                {previa.itens.map(i => (
                  <Stack key={i.id} direction="row" sx={{ alignItems: 'center', gap: 1, py: 0.5, borderBottom: 1, borderColor: 'divider', opacity: desmarcados.has(i.id) ? 0.5 : 1 }}>
                    <Checkbox size="small" checked={!desmarcados.has(i.id)} onChange={() => alternar(i.id)} slotProps={{ input: { 'aria-label': `Incluir ${i.nome}` } }} />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography noWrap sx={{ fontSize: 14 }}>{i.nome}</Typography>
                      <Typography variant="caption" color="text.secondary">{i.referencia} · {i.marca}</Typography>
                    </Box>
                    <Typography sx={{ fontSize: 14, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                      <Box component="span" sx={{ color: 'text.secondary' }}>{brl(i.de)}</Box> → <strong>{brl(i.por)}</strong>
                      {i.cheioPara !== undefined && i.cheioPara > i.por && <Box component="span" sx={{ color: 'text.secondary' }}> (de {brl(i.cheioPara)})</Box>}
                    </Typography>
                  </Stack>
                ))}
              </Box>
            </Card>
            {previa.pulados.length > 0 && (
              <Card variant="outlined" sx={{ p: 2.5 }}>
                <Typography sx={{ fontWeight: 700, mb: 1 }}>Ficam de fora</Typography>
                {previa.pulados.slice(0, 200).map(p => <Typography key={p.id} variant="body2" sx={{ py: 0.25 }}>{p.referencia} · {p.nome} <Box component="span" sx={{ color: 'text.secondary' }}>— {p.motivo}</Box></Typography>)}
              </Card>
            )}
          </>}
        </Box>
      </Box>
    </PainelLayout>
  );
}
