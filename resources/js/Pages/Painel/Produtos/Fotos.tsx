import { useCallback, useEffect, useRef, useState } from 'react';
import { Head, router, usePoll } from '@inertiajs/react';
import { Alert, Box, Button, Card, CardContent, Dialog, DialogContent, LinearProgress, Link, MenuItem, Snackbar, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import { AutoAwesomeRounded, CreateNewFolderRounded, DoneAllRounded, KeyboardRounded } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina, Vazio } from '@/Components/ui/Basicos';
import { CartaoRevisao } from '@/Components/painel/fotos/CartaoRevisao';
import { EnvioEmLote } from '@/Components/painel/fotos/EnvioEmLote';
import { NOTA_ESCOLHIDA, lerColado, type Candidata, type Colado, type ProdutoRevisao, type Resumo } from '@/Components/painel/fotos/tipos';
import { confirmar } from '@/lib/confirmar';
import { postForm, postJson } from '@/lib/http';
import { plural } from '@/lib/pedido';

type Props = { resumo: Resumo; produtos: ProdutoRevisao[]; marcas: { id: number; nome: string }[]; filtros: { marca: number | null; lista: 'todos' | 'sugestoes'; limite: number } };
type Resposta = { ok: boolean; erro?: string | null; produto?: ProdutoRevisao };

/** A melhor sugestão já vem escolhida quando a nota é boa: uma foto por produto basta. */
const escolhaInicial = (p: ProdutoRevisao) => (p.candidatas[0] && p.candidatas[0].confianca >= NOTA_ESCOLHIDA ? [p.candidatas[0].id] : []);

/**
 * Fotos dos produtos (docs/34). A meta é que nenhum produto fique sem foto, e uma basta. A busca automática põe sozinha a
 * foto exata da loja da marca. Para o resto, sem chave de serviço nenhuma: G abre a busca de imagens do produto, a pessoa
 * copia a foto e cola aqui (Ctrl+V), e o próximo produto já fica ativo. Atalhos: ↑↓ produto, G busca, Ctrl+V cola,
 * ←→ ou 1–9 sugestão, Enter usa, X recusa as sugestões, Z amplia.
 */
export default function FotosDosProdutos({ resumo, produtos: iniciais, marcas, filtros }: Props) {
  const [produtos, setProdutos] = useState(iniciais);
  const [escolhas, setEscolhas] = useState<Record<number, number[]>>(() => Object.fromEntries(iniciais.map(p => [p.id, escolhaInicial(p)])));
  const [ativo, setAtivo] = useState(0);
  const [ocupados, setOcupados] = useState<Record<number, boolean>>({});
  const [ampliada, setAmpliada] = useState<Candidata | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [envio, setEnvio] = useState(false);
  const cartoes = useRef<Record<number, HTMLDivElement | null>>({});

  useEffect(() => {
    setProdutos(iniciais);
    setEscolhas(e => ({ ...Object.fromEntries(iniciais.map(p => [p.id, escolhaInicial(p)])), ...Object.fromEntries(Object.entries(e).filter(([id]) => iniciais.some(p => p.id === Number(id)))) }));
  }, [iniciais]);

  const buscando = !!resumo.busca;
  const { start, stop } = usePoll(4000, { only: ['resumo'], onSuccess: () => undefined }, { autoStart: false });
  useEffect(() => { (buscando ? start : stop)(); }, [buscando, start, stop]);
  const antes = useRef(buscando);
  useEffect(() => { // a busca terminou: traz as sugestões novas
    if (antes.current && !buscando) router.reload({ only: ['produtos', 'resumo', 'marcas'] });
    antes.current = buscando;
  }, [buscando]);

  const recarregar = useCallback(() => router.reload({ only: ['produtos', 'resumo', 'marcas'] }), []);
  const sair = (id: number) => {
    setProdutos(l => l.filter(p => p.id !== id));
    if (produtos.length - 1 < 4) recarregar(); // a fila está acabando: traz os próximos
  };
  useEffect(() => setAtivo(a => Math.min(a, Math.max(0, produtos.length - 1))), [produtos.length]);

  const acao = async (p: ProdutoRevisao, url: string, dados: object, ok: string) => {
    setOcupados(o => ({ ...o, [p.id]: true }));
    const r = await postJson<Resposta>(url, dados).catch((): Resposta => ({ ok: false, erro: 'Sem conexão. Tente de novo.' }));
    setOcupados(o => ({ ...o, [p.id]: false }));
    if (!r.ok) return setAviso(r.erro ?? 'Não foi possível.');
    setAviso(ok);
    sair(p.id);
  };
  const aprovar = (p: ProdutoRevisao) => {
    const ids = escolhas[p.id] ?? [];
    if (ids.length) acao(p, `/painel/produtos/fotos/${p.id}/aprovar`, { ids }, `${plural(ids.length, 'foto posta', 'fotos postas')} em ${p.referencia}.`);
  };
  const colar = async (p: ProdutoRevisao, c: Colado) => {
    const dados = new FormData();
    if ('file' in c) dados.append('foto', c.file);
    else dados.append('url', c.url);
    setOcupados(o => ({ ...o, [p.id]: true }));
    const r = await postForm<Resposta & { aprovada?: boolean }>(`/painel/produtos/fotos/${p.id}/colar`, dados).catch((): Resposta => ({ ok: false, erro: 'Sem conexão. Tente de novo.' }));
    setOcupados(o => ({ ...o, [p.id]: false }));
    if (!r.ok) return setAviso(r.erro ?? 'Não foi possível usar essa foto.');
    setAviso(`Foto posta em ${p.referencia}.`);
    sair(p.id);
  };
  const recusar = (p: ProdutoRevisao) => acao(p, `/painel/produtos/fotos/${p.id}/recusar`, {}, `Sugestões de ${p.referencia} recusadas: não voltam mais.`);
  const buscar = async (p: ProdutoRevisao, consulta: string) => {
    const r = await postJson<Resposta>(`/painel/produtos/fotos/${p.id}/buscar`, resumo.web.disponivel ? { consulta } : {}).catch((): Resposta => ({ ok: false, erro: 'Sem conexão. Tente de novo.' }));
    if (r.produto) {
      const novo = r.produto;
      setProdutos(l => l.map(x => (x.id === novo.id ? novo : x)));
      setEscolhas(e => ({ ...e, [novo.id]: (e[novo.id] ?? []).filter(id => novo.candidatas.some(c => c.id === id)) }));
    }
    setAviso(r.ok ? 'Novas sugestões no fim da lista do produto.' : (r.erro ?? 'Nada encontrado.'));
  };
  const escolher = (p: ProdutoRevisao, id: number, varias: boolean) =>
    setEscolhas(e => {
      const atual = e[p.id] ?? [];
      if (!varias) return { ...e, [p.id]: atual.length === 1 && atual[0] === id ? [] : [id] };
      return { ...e, [p.id]: atual.includes(id) ? atual.filter(x => x !== id) : [...atual, id] };
    });

  const prontos = produtos.filter(p => (escolhas[p.id] ?? []).length > 0);
  const aprovarTodos = async () => {
    if (!(await confirmar({ titulo: `Usar as fotos escolhidas de ${plural(prontos.length, 'produto', 'produtos')}?`, texto: 'Cada produto recebe as fotos marcadas nele, e as outras sugestões dele saem. Confira antes os que têm nota baixa.', acao: 'Usar as escolhidas' }))) return;
    const r = await postJson<{ ok: boolean; produtos: number }>('/painel/produtos/fotos/aprovar', { itens: prontos.map(p => ({ produtoId: p.id, ids: escolhas[p.id] })) }).catch(() => null);
    setAviso(r?.ok ? `Fotos postas em ${plural(r.produtos, 'produto', 'produtos')}.` : 'Não foi possível. Tente de novo.');
    recarregar();
  };
  const buscarTodos = async () => {
    const r = await postJson<{ ok: boolean; erro?: string }>('/painel/produtos/fotos/buscar', {}).catch(() => null);
    if (!r?.ok) setAviso(r?.erro ?? 'Não foi possível começar a busca.');
    router.reload({ only: ['resumo'] });
  };

  useEffect(() => { // Ctrl+V em qualquer lugar da página (fora de um campo) cola no produto ativo
    const aoColar = (e: ClipboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (['INPUT', 'TEXTAREA'].includes(alvo.tagName) || alvo.isContentEditable) return;
      const p = produtos[ativo];
      const c = lerColado(e.clipboardData);
      if (!p) return;
      e.preventDefault();
      if (c) colar(p, c);
      else setAviso('Nada de imagem para colar. Na busca, clique com o botão direito na foto e escolha "Copiar imagem".');
    };
    window.addEventListener('paste', aoColar);
    return () => window.removeEventListener('paste', aoColar);
  });

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (ampliada || ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName) || alvo.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return;
      const p = produtos[ativo];
      if (!p) return;
      const ir = (i: number) => { const n = Math.max(0, Math.min(produtos.length - 1, i)); setAtivo(n); cartoes.current[produtos[n].id]?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
      const atual = (escolhas[p.id] ?? [])[0];
      const pos = p.candidatas.findIndex(c => c.id === atual);
      const k = e.key.toLowerCase();
      if (k === 'arrowdown' || k === 'j') ir(ativo + 1);
      else if (k === 'arrowup' || k === 'k') ir(ativo - 1);
      else if ((k === 'arrowright' || k === 'l') && p.candidatas.length) setEscolhas(x => ({ ...x, [p.id]: [p.candidatas[Math.min(p.candidatas.length - 1, pos + 1)].id] }));
      else if ((k === 'arrowleft' || k === 'h') && p.candidatas.length) setEscolhas(x => ({ ...x, [p.id]: [p.candidatas[Math.max(0, pos - 1)].id] }));
      else if (/^[1-9]$/.test(k) && p.candidatas[Number(k) - 1]) escolher(p, p.candidatas[Number(k) - 1].id, e.shiftKey);
      else if (k === 'enter' || k === 'a') aprovar(p);
      else if (k === 'x' || k === 'delete') recusar(p);
      else if (k === 'z' && p.candidatas[Math.max(0, pos)]) setAmpliada(p.candidatas[Math.max(0, pos)]);
      else if (k === 'g' && p.buscas[0]) window.open(p.buscas[0].url, '_blank', 'noopener');
      else if (k === 'b') document.querySelector<HTMLInputElement>(`[data-busca="${p.id}"]`)?.focus();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  const web = resumo.web;
  return (
    <PainelLayout>
      <Head title="Fotos dos produtos" />
      <CabecalhoPagina sobre="Catálogo" titulo="Fotos dos produtos" acoes={
        <>
          <Button variant={envio ? 'contained' : 'outlined'} startIcon={<CreateNewFolderRounded />} onClick={() => setEnvio(v => !v)}>Enviar pasta de fotos</Button>
          <Button variant="outlined" startIcon={<AutoAwesomeRounded />} onClick={buscarTodos} disabled={buscando}>{buscando ? 'Buscando…' : 'Buscar nas lojas das marcas'}</Button>
        </>
      }>
        Cada produto precisa de ao menos uma foto. Em cada um: <strong>G</strong> abre a busca de imagens, copie a foto (botão direito → “Copiar imagem”) e cole aqui com <strong>Ctrl+V</strong>. A foto entra no produto e o próximo já fica pronto.
      </CabecalhoPagina>

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: `repeat(${web.disponivel ? 3 : 2}, 1fr)` }, gap: 1.5, mb: 2.5 }}>
        <Numero rotulo="Ativos sem foto" valor={resumo.semFoto} destaque={resumo.semFoto > 0} detalhe={resumo.semFoto ? 'a meta é zero' : 'todos com foto'} />
        <Numero rotulo="Com sugestões" valor={resumo.paraRevisar} detalhe="esperando um clique" />
        {web.disponivel && <Numero rotulo="Busca automática na web" valor={`${web.hoje}/${web.porDia}`} detalhe={`${web.nome} · buscas hoje`} />}
      </Box>

      {resumo.busca && (
        <Alert severity="info" icon={false} sx={{ mb: 2.5, '& .MuiAlert-message': { width: '100%' } }} role="status">
          <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.75 }}>
            Buscando fotos: {resumo.busca.feitos} de {resumo.busca.total} produtos · {resumo.busca.aprovadas} fotos postas direto · {resumo.busca.sugeridas} sugestões
          </Typography>
          <LinearProgress variant={resumo.busca.total ? 'determinate' : 'indeterminate'} value={resumo.busca.total ? (resumo.busca.feitos / resumo.busca.total) * 100 : undefined} />
        </Alert>
      )}

      {envio && <Box sx={{ mb: 3 }}><EnvioEmLote aoTerminar={recarregar} /></Box>}

      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1.5, alignItems: { sm: 'center' }, justifyContent: 'space-between', mb: 1.5 }}>
        <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center' }}>
          <Tabs value={filtros.lista} onChange={(_, v) => router.get('/painel/produtos/fotos', { ...(filtros.marca ? { marca: filtros.marca } : {}), ...(v === 'sugestoes' ? { lista: v } : {}) }, { preserveScroll: true })}>
            <Tab value="todos" label="Sem foto" />
            <Tab value="sugestoes" label={`Com sugestões (${resumo.paraRevisar})`} />
          </Tabs>
          <TextField select size="small" label="Marca" value={filtros.marca ?? ''} sx={{ minWidth: 180 }} slotProps={{ inputLabel: { shrink: true }, select: { displayEmpty: true } }}
            onChange={e => router.get('/painel/produtos/fotos', { ...(e.target.value ? { marca: e.target.value } : {}), ...(filtros.lista === 'sugestoes' ? { lista: 'sugestoes' } : {}) }, { preserveScroll: true })}>
            <MenuItem value="">Todas</MenuItem>
            {marcas.map(m => <MenuItem key={m.id} value={m.id}>{m.nome}</MenuItem>)}
          </TextField>
        </Stack>
        <Stack direction="row" sx={{ gap: 1, alignItems: 'center' }}>
          <Typography variant="caption" color="text.secondary" sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center', gap: 0.5 }}><KeyboardRounded fontSize="small" /> ↑↓ produto · G busca · Ctrl+V cola · Enter usa a sugestão · X recusa</Typography>
          {prontos.length > 0 && <Button variant="outlined" startIcon={<DoneAllRounded />} onClick={aprovarTodos}>Usar as sugestões escolhidas ({prontos.length})</Button>}
        </Stack>
      </Stack>

      {produtos.length === 0 ? (
        <Vazio>{filtros.lista === 'sugestoes' ? 'Nenhuma sugestão esperando.' : 'Nenhum produto ativo sem foto. 🎉'}</Vazio>
      ) : (
        <Stack sx={{ gap: 1.5 }}>
          {produtos.map((p, i) => (
            <CartaoRevisao key={p.id} ref={el => { cartoes.current[p.id] = el; }} produto={p} escolhidas={escolhas[p.id] ?? []} ativo={i === ativo} ocupado={!!ocupados[p.id]} buscaWeb={web.disponivel}
              focar={() => setAtivo(i)} escolher={(id, varias) => escolher(p, id, varias)} aprovar={() => aprovar(p)} colar={c => colar(p, c)} recusar={() => recusar(p)} buscar={c => buscar(p, c)} ampliar={setAmpliada} />
          ))}
          {resumo.naLista > produtos.length && (
            <Box sx={{ textAlign: 'center', mt: 1 }}>
              <Button variant="outlined" onClick={() => router.get('/painel/produtos/fotos', { ...(filtros.marca ? { marca: filtros.marca } : {}), ...(filtros.lista === 'sugestoes' ? { lista: 'sugestoes' } : {}), limite: filtros.limite + 12 }, { preserveScroll: true, preserveState: true })}>Mostrar mais ({resumo.naLista - produtos.length})</Button>
            </Box>
          )}
        </Stack>
      )}

      <Dialog open={!!ampliada} onClose={() => setAmpliada(null)} maxWidth="md">
        {ampliada && (
          <DialogContent sx={{ p: 1.5 }}>
            <Box component="img" src={ampliada.grande} alt="" sx={{ display: 'block', maxWidth: '100%', maxHeight: '78vh', mx: 'auto' }} />
            <Typography variant="body2" sx={{ mt: 1 }}><strong>{ampliada.fonte}</strong> · {ampliada.origemRotulo} · {ampliada.motivo} · nota {ampliada.confianca} · {ampliada.largura}×{ampliada.altura}</Typography>
            {ampliada.titulo && <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{ampliada.titulo}</Typography>}
            {ampliada.link && <Link href={ampliada.link} target="_blank" rel="noopener noreferrer" variant="caption">Abrir a página de origem</Link>}
          </DialogContent>
        )}
      </Dialog>
      <Snackbar open={!!aviso} autoHideDuration={3500} onClose={() => setAviso(null)} message={aviso} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </PainelLayout>
  );
}

function Numero({ rotulo, valor, detalhe, destaque, href }: { rotulo: string; valor: number | string; detalhe?: string; destaque?: boolean; href?: string }) {
  return (
    <Card variant="outlined" sx={destaque ? { borderColor: 'error.main' } : undefined}>
      <CardContent>
        <Typography variant="overline" color="text.secondary">{rotulo}</Typography>
        <Typography variant="h5" sx={{ fontWeight: 800, color: destaque ? 'error.main' : undefined }}>{typeof valor === 'number' ? valor.toLocaleString('pt-BR') : valor}</Typography>
        {detalhe && (href ? <Link href={href} variant="caption">{detalhe}</Link> : <Typography variant="caption" color="text.secondary">{detalhe}</Typography>)}
      </CardContent>
    </Card>
  );
}
