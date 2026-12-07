import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Alert, Box, Button, ButtonBase, Chip, Dialog, FormControlLabel, IconButton, InputAdornment, Paper, Snackbar, Stack, Switch, TextField, Tooltip, Typography } from '@mui/material';
import { AddCircleOutlined, AutoAwesomeOutlined, Close, ContentCopy, DeleteOutlined, EditOutlined, FileCopyOutlined, ForumOutlined, PersonOutlined, Search, StorefrontOutlined } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { BotaoNovo, CabecalhoPagina } from '@/Components/ui/Basicos';
import { montarResposta, RESPOSTAS_DA_LOJA, VARIAVEIS_RESPOSTA, variaveisDesconhecidas, type VariaveisResposta } from '@/lib/atendimento';
import { confirmar as pedirConfirmacao } from '@/lib/confirmar';

type Resposta = { id: number; titulo: string; texto: string; usuarioId: string | null };
type Variavel = (typeof VARIAVEIS_RESPOSTA)[number];

/** O que cada variável vira e um exemplo para a prévia. */
const VARIAVEIS: Record<Variavel, { rotulo: string; exemplo: string }> = {
  nome: { rotulo: 'Nome da cliente', exemplo: 'Ana' },
  vendedora: { rotulo: 'Seu nome', exemplo: 'Paula' },
  loja: { rotulo: 'Nome da loja', exemplo: 'D’Cerutti' },
  peca: { rotulo: 'Peça', exemplo: 'Camiseta Básica Hering' },
  preco: { rotulo: 'Preço', exemplo: 'R$ 79,90' },
  tamanhos: { rotulo: 'Tamanhos', exemplo: 'P, M e G' },
};
const LIMITE = 2000;

/** Sugestões além das que a loja já tem (aparecem só as que ainda não existem com o mesmo título). */
const SUGESTOES: { titulo: string; texto: string }[] = [
  ...RESPOSTAS_DA_LOJA,
  { titulo: 'Sacola parada', texto: 'Oi, {nome}! Aqui é {vendedora}, da {loja} 💛 Vi que você separou peças na sacola. Quer que eu reserve para você ou te ajude a finalizar?' },
  { titulo: 'Chegou novidade', texto: 'Oi, {nome}! Chegaram peças novas na {loja} que combinam com você. Posso te mandar as fotos?' },
  { titulo: 'Trocas', texto: '{nome}, a troca é tranquila: até 30 dias, com a etiqueta e a nota. Me fala o que precisa que eu te ajudo.' },
  { titulo: 'Reservar peça', texto: 'Separei a {peca} no seu tamanho, {nome}. Fica reservada até amanhã. Quer que eu já deixe pronta?' },
];

/** Texto com as variáveis destacadas (prévia do cartão e do editor). */
function TextoComVariaveis({ texto, preencher }: { texto: string; preencher: boolean }) {
  const partes = texto.split(/(\{[^{}\s]+\})/g);
  return (
    <>
      {partes.map((p, i) => {
        const m = /^\{([^{}\s]+)\}$/.exec(p);
        if (!m) return <span key={i}>{p}</span>;
        const v = VARIAVEIS[m[1] as Variavel];
        if (!v) return <Box key={i} component="span" sx={{ color: 'error.main', fontWeight: 700, textDecoration: 'underline wavy' }}>{p}</Box>;
        return <Tooltip key={i} title={`{${m[1]}} · ${v.rotulo}`}><Box component="span" sx={{ px: 0.4, borderRadius: 0.75, bgcolor: 'rgba(109,64,42,.12)', color: 'secondary.main', fontWeight: 600 }}>{preencher ? v.exemplo : p}</Box></Tooltip>;
      })}
    </>
  );
}

/** Balão no estilo do WhatsApp para a prévia. */
function Balao({ children, compacto = false }: { children: ReactNode; compacto?: boolean }) {
  return (
    <Box sx={{ bgcolor: '#e7f3e2', borderRadius: 3, p: compacto ? 1.5 : 2, backgroundImage: 'radial-gradient(rgba(46,37,32,.05) 1px, transparent 1px)', backgroundSize: '12px 12px' }}>
      <Box sx={{ position: 'relative', bgcolor: '#dcf8c6', borderRadius: 2, borderTopRightRadius: 0, px: 1.5, py: 1, ml: 'auto', maxWidth: '96%', width: 'fit-content', boxShadow: '0 1px 1px rgba(0,0,0,.08)', fontSize: 14, lineHeight: 1.45, whiteSpace: 'pre-line', color: '#1f2a1d',
        '&::after': { content: '""', position: 'absolute', top: 0, right: -7, borderTop: '8px solid #dcf8c6', borderRight: '8px solid transparent' } }}>
        {children}
      </Box>
    </Box>
  );
}

/** Editor de resposta em janela: variáveis no ponto do cursor, contador, aviso de variável errada e prévia ao vivo. */
function Editor({ r, base, gestor, fechar }: { r?: Resposta; base?: { titulo: string; texto: string }; gestor: boolean; fechar: () => void }) {
  const form = useForm({ id: r?.id ?? null, titulo: r?.titulo ?? base?.titulo ?? '', texto: r?.texto ?? base?.texto ?? '', daLoja: r ? !r.usuarioId : false });
  const e = form.errors as Record<string, string>;
  const campo = useRef<HTMLTextAreaElement>(null);
  const erradas = variaveisDesconhecidas(form.data.texto);
  const inserir = (v: Variavel) => {
    const el = campo.current;
    const t = form.data.texto;
    const ini = el?.selectionStart ?? t.length;
    const fim = el?.selectionEnd ?? t.length;
    const novo = `${t.slice(0, ini)}{${v}}${t.slice(fim)}`;
    form.setData('texto', novo);
    requestAnimationFrame(() => { el?.focus(); const p = ini + v.length + 2; el?.setSelectionRange(p, p); });
  };
  const salvar = (ev: React.FormEvent) => { ev.preventDefault(); form.post('/painel/atendimento/respostas', { preserveScroll: true, onSuccess: fechar }); };
  return (
    <Dialog open onClose={fechar} fullWidth maxWidth="md" aria-label={r ? 'Editar resposta' : 'Nova resposta'} slotProps={{ paper: { component: 'form', onSubmit: salvar, sx: { borderRadius: 4, bgcolor: 'marca.creme', overflow: 'hidden' } } as object }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, px: 3, py: 2, bgcolor: 'marca.marrom-950', color: 'marca.creme' }}>
        <ForumOutlined />
        <Typography sx={{ fontWeight: 800, fontSize: 19, flex: 1 }}>{r ? 'Editar resposta' : 'Nova resposta'}</Typography>
        <IconButton onClick={fechar} aria-label="Fechar" sx={{ color: 'marca.creme' }}><Close /></IconButton>
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: { md: 'minmax(0,1.15fr) minmax(0,1fr)' } }}>
        <Stack spacing={1.75} sx={{ p: 3 }}>
          <TextField size="small" label="Título" value={form.data.titulo} onChange={x => form.setData('titulo', x.target.value)} placeholder="Ex.: Boas-vindas" error={!!e.titulo} helperText={e.titulo}
            slotProps={{ htmlInput: { maxLength: 80 } }} sx={{ bgcolor: 'background.paper' }} autoFocus={!r} />
          <Box>
            <Typography sx={{ fontSize: 12, fontWeight: 600, color: 'text.secondary', mb: 0.75 }}>Toque para inserir no texto</Typography>
            <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.75 }}>
              {VARIAVEIS_RESPOSTA.map(v => <Tooltip key={v} title={VARIAVEIS[v].rotulo}><Chip size="small" label={`{${v}}`} clickable onClick={() => inserir(v)} sx={{ fontWeight: 600, bgcolor: 'background.paper', border: 1, borderColor: 'marca.borda', color: 'secondary.main' }} /></Tooltip>)}
            </Stack>
          </Box>
          <TextField label="Texto" multiline minRows={7} maxRows={14} inputRef={campo} value={form.data.texto} onChange={x => form.setData('texto', x.target.value.slice(0, LIMITE))}
            placeholder="Oi, {nome}! Aqui é {vendedora}, da {loja}…" error={!!e.texto || erradas.length > 0}
            helperText={e.texto ?? (erradas.length ? `Não existe {${erradas[0]}}: use as variáveis acima.` : `${form.data.texto.length} / ${LIMITE}`)} sx={{ bgcolor: 'background.paper' }} />
          {gestor && !r && <FormControlLabel control={<Switch checked={form.data.daLoja} onChange={x => form.setData('daLoja', x.target.checked)} />} label={<Box><Typography sx={{ fontSize: 14, fontWeight: 600 }}>Da loja</Typography><Typography variant="caption" color="text.secondary">Aparece para toda a equipe. Desligado, fica só para você.</Typography></Box>} />}
          {e.erro && <Alert severity="error">{e.erro}</Alert>}
        </Stack>
        <Stack spacing={1.25} sx={{ p: 3, borderLeft: { md: 1 }, borderColor: { md: 'marca.borda' }, bgcolor: { md: 'rgba(46,37,32,.03)' } }}>
          <Typography sx={{ fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'text.secondary' }}>Como a cliente recebe</Typography>
          <Balao>{form.data.texto.trim() ? <TextoComVariaveis texto={form.data.texto} preencher /> : <Box component="span" sx={{ opacity: 0.5 }}>A prévia aparece aqui.</Box>}</Balao>
          <Typography variant="caption" color="text.secondary">Os destaques viram os dados da conversa (exemplo: Ana, Paula). Na hora de enviar, dá para ajustar a mensagem.</Typography>
        </Stack>
      </Box>
      <Stack direction="row" sx={{ gap: 1, justifyContent: 'flex-end', px: 3, py: 2, borderTop: 1, borderColor: 'marca.borda', bgcolor: 'background.paper' }}>
        <Button onClick={fechar} sx={{ color: 'text.secondary' }}>Cancelar</Button>
        <Button type="submit" variant="contained" loading={form.processing} disabled={!form.data.titulo.trim() || !form.data.texto.trim() || erradas.length > 0} sx={{ px: 3, borderRadius: 99, fontWeight: 700 }}>{r ? 'Salvar' : 'Criar resposta'}</Button>
      </Stack>
    </Dialog>
  );
}

function Cartao({ r, pode, aoEditar, aoCopiar, aoDuplicar }: { r: Resposta; pode: boolean; aoEditar: () => void; aoCopiar: () => void; aoDuplicar: () => void }) {
  const daLoja = !r.usuarioId;
  const acao = (titulo: string, icone: ReactNode, onClick: () => void, cor?: string) => (
    <Tooltip title={titulo} arrow><IconButton size="small" onClick={onClick} aria-label={titulo} sx={{ width: 30, height: 30, color: cor ?? 'text.secondary', '& svg': { fontSize: 17 } }}>{icone}</IconButton></Tooltip>
  );
  return (
    <Paper variant="outlined" sx={{ borderRadius: 3, p: 1.75, display: 'flex', flexDirection: 'column', gap: 1.25, transition: 'box-shadow .2s, border-color .2s', '&:hover': { boxShadow: '0 10px 26px -18px rgba(46,37,32,.6)', borderColor: 'marca.borda-forte' } }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
        <Box sx={{ width: 30, height: 30, borderRadius: 2, display: 'grid', placeItems: 'center', bgcolor: daLoja ? 'rgba(109,64,42,.1)' : 'rgba(47,111,196,.1)', color: daLoja ? 'secondary.main' : '#2f6fc4', '& svg': { fontSize: 17 } }}>{daLoja ? <StorefrontOutlined /> : <PersonOutlined />}</Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap sx={{ fontWeight: 700, fontSize: 15 }}>{r.titulo}</Typography>
          <Typography sx={{ fontSize: 11.5, color: 'text.secondary' }}>{daLoja ? 'Da loja · toda a equipe' : 'Minha'} · {r.texto.length} caracteres</Typography>
        </Box>
      </Stack>
      <Balao compacto><TextoComVariaveis texto={r.texto} preencher={false} /></Balao>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 0.25, mt: 'auto' }}>
        <Button size="small" startIcon={<ContentCopy sx={{ fontSize: 16 }} />} onClick={aoCopiar} sx={{ fontWeight: 600 }}>Copiar</Button>
        <Box sx={{ flex: 1 }} />
        {pode && acao('Editar', <EditOutlined />, aoEditar)}
        {acao('Duplicar como minha', <FileCopyOutlined />, aoDuplicar)}
        {pode && acao('Apagar', <DeleteOutlined />, async () => { if (await pedirConfirmacao({ titulo: `Apagar "${r.titulo}"?`, texto: daLoja ? 'Ela some das respostas prontas de toda a equipe.' : 'Ela some das suas respostas prontas.', acao: 'Apagar', perigo: true })) router.delete(`/painel/atendimento/respostas/${r.id}`, { preserveScroll: true }); }, 'error.main')}
      </Stack>
    </Paper>
  );
}

/**
 * Respostas prontas (docs/26): modelos para falar com as clientes, os da loja (gestor edita) e os pessoais. Prévia no
 * balão do WhatsApp com as variáveis destacadas, editor com variáveis no cursor, busca, abas e modelos sugeridos.
 */
export default function Respostas({ respostas }: { respostas: Resposta[] }) {
  const { usuario } = usePage().props;
  const gestor = !!usuario?.permissoes.verTudo;
  const [aba, setAba] = useState<'todas' | 'loja' | 'minhas'>('todas');
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<{ r?: Resposta; base?: { titulo: string; texto: string } } | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const loja = respostas.filter(r => !r.usuarioId);
  const minhas = respostas.filter(r => r.usuarioId === usuario?.id);
  const sem = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const visiveis = useMemo(() => (aba === 'loja' ? loja : aba === 'minhas' ? minhas : respostas).filter(r => !busca.trim() || sem(`${r.titulo} ${r.texto}`).includes(sem(busca.trim()))), [aba, busca, respostas]); // eslint-disable-line react-hooks/exhaustive-deps
  const titulos = new Set(respostas.map(r => sem(r.titulo)));
  const sugestoes = SUGESTOES.filter(s => !titulos.has(sem(s.titulo)));
  const exemplo: VariaveisResposta = Object.fromEntries(VARIAVEIS_RESPOSTA.map(v => [v, VARIAVEIS[v].exemplo]));
  const copiar = (r: Resposta) => navigator.clipboard?.writeText(r.texto).then(() => setAviso(`"${r.titulo}" copiada. As variáveis {…} são trocadas quando você usa a resposta num atendimento.`), () => {});
  const abas: [typeof aba, string, number][] = [['todas', 'Todas', respostas.length], ['loja', 'Da loja', loja.length], ['minhas', 'Minhas', minhas.length]];

  return (
    <PainelLayout>
      <Head title="Respostas prontas" />
      <CabecalhoPagina sobre="Atendimento" titulo="Respostas prontas" acoes={<>
        <TextField size="small" value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar resposta"
          slotProps={{ htmlInput: { 'aria-label': 'Buscar resposta' }, input: { startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment>, endAdornment: busca ? <InputAdornment position="end"><IconButton size="small" onClick={() => setBusca('')} aria-label="Limpar"><Close fontSize="small" /></IconButton></InputAdornment> : undefined, sx: { height: 44, bgcolor: 'background.paper' } } }}
          sx={{ width: { xs: '100%', sm: 300 } }} />
        <BotaoNovo onClick={() => setEditando({})}>Nova resposta</BotaoNovo>
      </>}>Modelos para responder rápido no WhatsApp e no Direct. As palavras entre chaves viram os dados da conversa.</CabecalhoPagina>

      <Stack direction="row" role="tablist" aria-label="Respostas" sx={{ gap: 0.5, mb: 2, borderBottom: 1, borderColor: 'divider' }}>
        {abas.map(([v, r, n]) => {
          const ativa = aba === v;
          return (
            <ButtonBase key={v} role="tab" aria-selected={ativa} onClick={() => setAba(v)}
              sx={{ gap: 0.75, px: 1.5, height: 42, fontSize: 14, fontWeight: ativa ? 700 : 500, color: ativa ? 'secondary.main' : 'text.secondary', borderBottom: 3, borderColor: ativa ? 'secondary.main' : 'transparent', mb: '-1px' }}>
              {r}<Box component="span" sx={{ minWidth: 22, height: 20, px: 0.6, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 700, bgcolor: ativa ? 'rgba(109,64,42,.12)' : 'rgba(46,37,32,.06)' }}>{n}</Box>
            </ButtonBase>
          );
        })}
      </Stack>

      {visiveis.length === 0 ? (
        <Paper variant="outlined" sx={{ borderRadius: 3, py: 6, px: 3, textAlign: 'center', mb: 3 }}>
          <ForumOutlined sx={{ fontSize: 40, color: 'marca.borda-forte' }} />
          <Typography sx={{ mt: 1, fontWeight: 700 }}>{busca ? `Nenhuma resposta com “${busca}”` : aba === 'minhas' ? 'Você ainda não tem respostas suas' : 'Nenhuma resposta ainda'}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>Crie uma do zero ou comece por um dos modelos abaixo.</Typography>
          <Button variant="contained" startIcon={<AddCircleOutlined />} onClick={() => setEditando({})} sx={{ mt: 2, borderRadius: 99 }}>Nova resposta</Button>
        </Paper>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { md: '1fr 1fr', xl: 'repeat(3, 1fr)' }, gap: 1.5, mb: 3 }}>
          {visiveis.map(r => (
            <Cartao key={r.id} r={r} pode={r.usuarioId ? r.usuarioId === usuario?.id : gestor} aoEditar={() => setEditando({ r })} aoCopiar={() => copiar(r)}
              aoDuplicar={() => setEditando({ base: { titulo: `${r.titulo} (minha)`.slice(0, 80), texto: r.texto } })} />
          ))}
        </Box>
      )}

      {sugestoes.length > 0 && (
        <Box>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.25 }}>
            <AutoAwesomeOutlined fontSize="small" color="secondary" />
            <Typography sx={{ fontWeight: 800 }}>Modelos sugeridos</Typography>
            <Typography variant="body2" color="text.secondary">· toque para ajustar e salvar</Typography>
          </Stack>
          <Box sx={{ display: 'grid', gridTemplateColumns: { sm: '1fr 1fr', lg: 'repeat(3, 1fr)', xl: 'repeat(4, 1fr)' }, gap: 1.25 }}>
            {sugestoes.map(s => (
              <ButtonBase key={s.titulo} onClick={() => setEditando({ base: s })} focusRipple
                sx={{ display: 'block', textAlign: 'left', borderRadius: 3, border: '1px dashed', borderColor: 'marca.borda-forte', bgcolor: 'background.paper', p: 1.5, transition: 'all .15s', '&:hover': { borderColor: 'secondary.main', borderStyle: 'solid', transform: 'translateY(-1px)' } }}>
                <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75 }}><AddCircleOutlined sx={{ fontSize: 17, color: 'secondary.main' }} /><Typography sx={{ fontWeight: 700, fontSize: 14 }}>{s.titulo}</Typography></Stack>
                <Typography sx={{ mt: 0.5, fontSize: 12.5, color: 'text.secondary', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{montarResposta(s.texto, exemplo)}</Typography>
              </ButtonBase>
            ))}
          </Box>
        </Box>
      )}

      {editando && <Editor r={editando.r} base={editando.base} gestor={gestor} fechar={() => setEditando(null)} />}
      <Snackbar open={!!aviso} autoHideDuration={3500} onClose={() => setAviso(null)} message={aviso} anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </PainelLayout>
  );
}
