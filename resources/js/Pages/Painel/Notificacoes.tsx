import { useMemo, useState, type ReactNode } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { Alert, Box, Button, ButtonBase, Dialog, IconButton, MenuItem, Paper, Stack, Switch, TextField, Tooltip, Typography } from '@mui/material';
import {
  CancelOutlined, ChevronRight, Close, DoneAll, DoneOutlined, EmojiEventsOutlined, EventRepeatOutlined, ForumOutlined, HourglassBottomOutlined, Inventory2Outlined,
  NotificationsNoneOutlined, PaidOutlined, PersonAddOutlined, QuestionAnswerOutlined, ReceiptLongOutlined, ReportProblemOutlined, ScheduleOutlined, SettingsOutlined,
  ShoppingBagOutlined, VisibilityOutlined, VolunteerActivismOutlined, WhatsApp, BadgeOutlined, TrendingDownOutlined,
} from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina } from '@/Components/ui/Basicos';
import { tempoDesde } from '@/lib/atividade';
import { diaDe, formatarDataHora } from '@/lib/datas';
import { quer, TIPOS_NOTIFICACAO, type Preferencias, type TipoNotificacao } from '@/lib/notificacoes';
import { comFiltros } from '@/lib/url';

type Item = { id: string; tipo: TipoNotificacao; titulo: string; texto: string | null; link: string | null; lidaEm: string | null; criadaEm: string };
type Props = { lista: Item[]; total: number; naoLidas: number; porTipo: Record<string, number>; filtros: { tipo: TipoNotificacao | null; naoLidas: boolean; pagina: number }; preferencias: Preferencias };

/** Ícone e cor de cada tipo (as mesmas famílias de cor dos quadros). */
const VISUAL: Record<TipoNotificacao, { icone: ReactNode; cor: string }> = {
  pedido_novo: { icone: <ReceiptLongOutlined />, cor: '#2f6fc4' },
  pedido_cancelado: { icone: <CancelOutlined />, cor: '#c4432c' },
  prazo_vencendo: { icone: <ScheduleOutlined />, cor: '#d98a0b' },
  sacola_parada: { icone: <ShoppingBagOutlined />, cor: '#c43c78' },
  cliente_nova: { icone: <PersonAddOutlined />, cor: '#16917a' },
  meta_batida: { icone: <EmojiEventsOutlined />, cor: '#5e8a35' },
  carrinho_visto: { icone: <VisibilityOutlined />, cor: '#8250c4' },
  carrinho_respondido: { icone: <QuestionAnswerOutlined />, cor: '#8250c4' },
  carrinho_vencendo: { icone: <HourglassBottomOutlined />, cor: '#d98a0b' },
  atendimento_novo: { icone: <ForumOutlined />, cor: '#2f6fc4' },
  retorno_vencendo: { icone: <EventRepeatOutlined />, cor: '#d98a0b' },
  pos_venda_hoje: { icone: <VolunteerActivismOutlined />, cor: '#a0663f' },
  pagamento_aprovado: { icone: <PaidOutlined />, cor: '#5e8a35' },
  pagamento_problema: { icone: <ReportProblemOutlined />, cor: '#c4432c' },
  peca_esgotada: { icone: <Inventory2Outlined />, cor: '#76685d' },
  numero_alterado: { icone: <WhatsApp />, cor: '#1f9e57' },
  funcao_alterada: { icone: <BadgeOutlined />, cor: '#6d402a' },
  preco_abaixo_custo: { icone: <TrendingDownOutlined />, cor: '#c4432c' },
};
/** Os tipos agrupados por assunto (preferências). */
const GRUPOS: { titulo: string; tipos: TipoNotificacao[] }[] = [
  { titulo: 'Pedidos e vendas', tipos: ['pedido_novo', 'pedido_cancelado', 'prazo_vencendo', 'sacola_parada', 'cliente_nova', 'meta_batida'] },
  { titulo: 'Condicional', tipos: ['carrinho_visto', 'carrinho_respondido', 'carrinho_vencendo'] },
  { titulo: 'Atendimento', tipos: ['atendimento_novo', 'retorno_vencendo', 'pos_venda_hoje'] },
  { titulo: 'Pagamento online', tipos: ['pagamento_aprovado', 'pagamento_problema'] },
  { titulo: 'Loja', tipos: ['peca_esgotada', 'preco_abaixo_custo', 'numero_alterado', 'funcao_alterada'] },
];
const rotulo = { fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'text.secondary' } as const;

/** Em que grupo de data o aviso cai: hoje, ontem, nos últimos 7 dias ou antes. */
function grupoDaData(iso: string): string {
  const hoje = diaDe();
  const dia = diaDe(new Date(iso));
  if (dia === hoje) return 'Hoje';
  if (dia === diaDe(new Date(Date.now() - 86_400_000))) return 'Ontem';
  return Date.now() - new Date(iso).getTime() < 7 * 86_400_000 ? 'Esta semana' : 'Mais antigas';
}

/**
 * Notificações da equipe (D-28): lista agrupada por dia, com ícone e cor por tipo; abrir um aviso já marca como lido.
 * Filtros por lidas e por tipo, "marcar todas como lidas" e as preferências (painel e e-mail) numa janela.
 */
export default function Notificacoes({ lista, total, naoLidas: n, porTipo, filtros, preferencias }: Props) {
  const { usuario } = usePage().props;
  // Peça esgotada: para quem cuida do estoque (gestor e gerente); preço abaixo do custo: só o gestor.
  const pode = { catalogo: !!usuario?.permissoes.catalogo, gestor: !!usuario?.permissoes.verTudo };
  const [prefs, setPrefs] = useState(false);
  const tipos = (Object.keys(TIPOS_NOTIFICACAO) as TipoNotificacao[]).filter(t => { const para = TIPOS_NOTIFICACAO[t].para; return !para || pode[para]; });
  const url = (m: Record<string, string | null>) => comFiltros('/painel/notificacoes', { tipo: filtros.tipo, ver: filtros.naoLidas ? 'nao-lidas' : null }, m);
  const lidas = (id?: string, depois?: () => void) => router.post('/painel/notificacoes/lidas', id ? { id } : {}, { preserveScroll: true, onFinish: depois });
  const abrir = (x: Item) => { if (!x.link) return; if (x.lidaEm) router.visit(x.link); else lidas(x.id, () => router.visit(x.link!)); };
  const grupos = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const x of lista) { const g = grupoDaData(x.criadaEm); m.set(g, [...(m.get(g) ?? []), x]); }
    return [...m.entries()];
  }, [lista]);
  const totalTipos = Object.values(porTipo).reduce((a, b) => a + Number(b), 0);

  return (
    <PainelLayout>
      <Head title="Notificações" />
      <CabecalhoPagina sobre={n ? `${n} não ${n === 1 ? 'lida' : 'lidas'}` : 'Tudo em dia'} titulo="Notificações" acoes={<>
        {n > 0 && <Button variant="outlined" startIcon={<DoneAll />} onClick={() => lidas()} sx={{ height: 44, borderRadius: 99, px: 2.25, bgcolor: 'background.paper' }}>Marcar todas como lidas</Button>}
        <Button variant="outlined" startIcon={<SettingsOutlined />} onClick={() => setPrefs(true)} sx={{ height: 44, borderRadius: 99, px: 2.25, bgcolor: 'background.paper' }}>Preferências</Button>
      </>} />

      <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden', maxWidth: 920 }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1, px: 1.5, borderBottom: 1, borderColor: 'divider', flexWrap: 'wrap' }}>
          <Stack direction="row" role="tablist" aria-label="Mostrar" sx={{ gap: 0.5, flex: 1 }}>
            {([[false, 'Todas', null], [true, 'Não lidas', n]] as const).map(([so, r, q]) => {
              const ativa = filtros.naoLidas === so;
              return (
                <ButtonBase key={r} role="tab" aria-selected={ativa} href={url({ ver: so ? 'nao-lidas' : null, pagina: null })}
                  sx={{ gap: 0.75, px: 1.25, height: 46, fontSize: 14, fontWeight: ativa ? 700 : 500, color: ativa ? 'secondary.main' : 'text.secondary', borderBottom: 3, borderColor: ativa ? 'secondary.main' : 'transparent', mb: '-1px' }}>
                  {r}{q != null && q > 0 && <Box component="span" sx={{ minWidth: 22, height: 20, px: 0.6, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 700, bgcolor: 'secondary.main', color: '#fff' }}>{q}</Box>}
                </ButtonBase>
              );
            })}
          </Stack>
          <TextField select size="small" value={filtros.tipo ?? ''} onChange={e => router.visit(url({ tipo: e.target.value || null, pagina: null }), { preserveScroll: true })}
            slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': 'Tipo de aviso' } }}
            sx={{ width: 230, my: 0.75, '& .MuiInputBase-root': { height: 36, fontSize: 14, borderRadius: 2 }, '& .MuiOutlinedInput-notchedOutline': filtros.tipo ? { borderColor: 'primary.main', borderWidth: 2 } : {} }}>
            <MenuItem value="">Todos os tipos <Box component="span" sx={{ ml: 'auto', pl: 1.5, color: 'text.secondary', fontSize: 13 }}>{totalTipos}</Box></MenuItem>
            {tipos.filter(t => porTipo[t] || filtros.tipo === t).map(t => (
              <MenuItem key={t} value={t} sx={{ gap: 1 }}>
                <Box sx={{ color: VISUAL[t].cor, display: 'flex', '& svg': { fontSize: 18 } }}>{VISUAL[t].icone}</Box>{TIPOS_NOTIFICACAO[t].rotulo}
                <Box component="span" sx={{ ml: 'auto', pl: 1.5, color: 'text.secondary', fontSize: 13 }}>{porTipo[t] ?? 0}</Box>
              </MenuItem>
            ))}
          </TextField>
        </Stack>

        {lista.length === 0 ? (
          <Stack sx={{ alignItems: 'center', textAlign: 'center', py: 8, px: 3 }}>
            <Box sx={{ width: 64, height: 64, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'marca.creme', color: 'secondary.main' }}><NotificationsNoneOutlined sx={{ fontSize: 32 }} /></Box>
            <Typography sx={{ mt: 1.5, fontWeight: 700 }}>{filtros.naoLidas ? 'Nenhum aviso por ler' : filtros.tipo ? 'Nenhum aviso deste tipo' : 'Nenhum aviso ainda'}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, maxWidth: 380 }}>Pedidos novos, sacolas paradas, pagamentos e retornos aparecem aqui e no sino do topo. Os avisos ficam guardados por 6 meses.</Typography>
            {(filtros.naoLidas || filtros.tipo) && <Button href="/painel/notificacoes" sx={{ mt: 2 }} variant="outlined">Ver todas</Button>}
          </Stack>
        ) : grupos.map(([g, itens]) => (
          <Box key={g}>
            <Typography sx={{ ...rotulo, px: 2.5, pt: 1.75, pb: 0.75, bgcolor: 'rgba(46,37,32,.02)' }}>{g}</Typography>
            {itens.map(x => <Linha key={x.id} x={x} abrir={() => abrir(x)} marcar={() => lidas(x.id)} />)}
          </Box>
        ))}
      </Paper>
      {total > lista.length && <Box sx={{ mt: 2, maxWidth: 920, textAlign: 'center' }}><Button variant="outlined" onClick={() => router.visit(url({ pagina: String(filtros.pagina + 1) }), { preserveScroll: true })} sx={{ borderRadius: 99, px: 3, bgcolor: 'background.paper' }}>Carregar mais ({total - lista.length})</Button></Box>}

      {prefs && <PreferenciasNotificacao inicial={preferencias} tipos={tipos} fechar={() => setPrefs(false)} />}
    </PainelLayout>
  );
}

function Linha({ x, abrir, marcar }: { x: Item; abrir: () => void; marcar: () => void }) {
  const v = VISUAL[x.tipo] ?? { icone: <NotificationsNoneOutlined />, cor: '#76685d' };
  const nova = !x.lidaEm;
  return (
    <Stack direction="row" sx={{ gap: 1.5, alignItems: 'flex-start', px: 2.5, py: 1.5, borderTop: 1, borderColor: 'divider', position: 'relative', bgcolor: nova ? 'rgba(109,64,42,.045)' : undefined, transition: 'background-color .15s',
      '&:hover': { bgcolor: nova ? 'rgba(109,64,42,.075)' : 'rgba(46,37,32,.025)' }, '&:hover .acoes': { opacity: 1 } }}>
      {nova && <Box aria-label="Não lida" sx={{ position: 'absolute', left: 8, top: 26, width: 7, height: 7, borderRadius: '50%', bgcolor: 'secondary.main' }} />}
      <Box sx={{ width: 38, height: 38, flexShrink: 0, borderRadius: 2.5, display: 'grid', placeItems: 'center', bgcolor: `${v.cor}17`, color: v.cor, '& svg': { fontSize: 20 } }}>{v.icone}</Box>
      <ButtonBase onClick={abrir} disabled={!x.link} sx={{ flex: 1, minWidth: 0, display: 'block', textAlign: 'left', borderRadius: 1, cursor: x.link ? 'pointer' : 'default' }}>
        <Typography sx={{ fontSize: 14.5, fontWeight: nova ? 700 : 500, color: 'marca.marrom-950', lineHeight: 1.35 }}>{x.titulo}</Typography>
        {x.texto && <Typography sx={{ fontSize: 13.5, color: 'text.secondary', mt: 0.25, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{x.texto}</Typography>}
        <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.5 }} title={formatarDataHora(x.criadaEm)}>
          <Box component="span" sx={{ color: v.cor, fontWeight: 600 }}>{TIPOS_NOTIFICACAO[x.tipo]?.rotulo ?? x.tipo}</Box> · {tempoDesde(x.criadaEm)}
        </Typography>
      </ButtonBase>
      <Stack className="acoes" direction="row" sx={{ gap: 0.25, alignItems: 'center', alignSelf: 'center', opacity: { xs: 1, md: nova ? 1 : 0.4 }, transition: 'opacity .15s' }}>
        {nova && <Tooltip title="Marcar como lida"><IconButton size="small" onClick={marcar} aria-label="Marcar como lida" sx={{ width: 30, height: 30, '& svg': { fontSize: 17 } }}><DoneOutlined /></IconButton></Tooltip>}
        {x.link && <Tooltip title="Abrir"><IconButton size="small" onClick={abrir} aria-label="Abrir" sx={{ width: 30, height: 30, '& svg': { fontSize: 19 } }}><ChevronRight /></IconButton></Tooltip>}
      </Stack>
    </Stack>
  );
}

/** Preferências em janela: por assunto, uma chave para o sino do painel e outra para o e-mail. */
function PreferenciasNotificacao({ inicial, tipos, fechar }: { inicial: Preferencias; tipos: TipoNotificacao[]; fechar: () => void }) {
  const { flash } = usePage().props as unknown as { flash: { sucesso: string | null } };
  const [p, setP] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const mudou = JSON.stringify(p) !== JSON.stringify(inicial);
  const alternar = (canal: 'painel' | 'email', t: TipoNotificacao) => setP(x => ({ ...x, [canal]: x[canal].includes(t) ? x[canal].filter(y => y !== t) : [...x[canal], t] }));
  const salvar = () => { setSalvando(true); router.post('/painel/notificacoes/preferencias', p, { preserveScroll: true, onFinish: () => setSalvando(false), onSuccess: fechar }); };
  return (
    <Dialog open onClose={fechar} fullWidth maxWidth="sm" aria-label="Preferências de notificação" slotProps={{ paper: { sx: { borderRadius: 4, bgcolor: 'marca.creme', overflow: 'hidden', maxHeight: '92dvh' } } }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, px: 3, py: 2, bgcolor: 'marca.marrom-950', color: 'marca.creme' }}>
        <SettingsOutlined />
        <Box sx={{ flex: 1 }}>
          <Typography sx={{ fontWeight: 800, fontSize: 19 }}>Preferências</Typography>
          <Typography sx={{ fontSize: 13, color: 'marca.areia' }}>O que aparece no sino do painel e o que chega por e-mail.</Typography>
        </Box>
        <IconButton onClick={fechar} aria-label="Fechar" sx={{ color: 'marca.creme' }}><Close /></IconButton>
      </Stack>
      <Box sx={{ overflowY: 'auto', px: 3, py: 2 }}>
        <Stack direction="row" sx={{ justifyContent: 'flex-end', gap: 2.5, pr: 0.5, mb: 0.5 }}>
          <Typography sx={{ ...rotulo, width: 52, textAlign: 'center' }}>Painel</Typography>
          <Typography sx={{ ...rotulo, width: 52, textAlign: 'center' }}>E-mail</Typography>
        </Stack>
        {GRUPOS.map(g => {
          const lista = g.tipos.filter(t => tipos.includes(t));
          if (!lista.length) return null;
          return (
            <Box key={g.titulo} sx={{ mb: 2 }}>
              <Typography sx={{ ...rotulo, mb: 0.75 }}>{g.titulo}</Typography>
              <Paper variant="outlined" sx={{ borderRadius: 3, overflow: 'hidden' }}>
                {lista.map((t, i) => (
                  <Stack key={t} direction="row" sx={{ alignItems: 'center', gap: 1.5, px: 1.5, py: 1, borderTop: i ? 1 : 0, borderColor: 'divider' }}>
                    <Box sx={{ width: 32, height: 32, flexShrink: 0, borderRadius: 2, display: 'grid', placeItems: 'center', bgcolor: `${VISUAL[t].cor}17`, color: VISUAL[t].cor, '& svg': { fontSize: 18 } }}>{VISUAL[t].icone}</Box>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 600, fontSize: 14 }}>{TIPOS_NOTIFICACAO[t].rotulo}</Typography>
                      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{TIPOS_NOTIFICACAO[t].descricao}</Typography>
                    </Box>
                    <Switch size="small" checked={quer(p, t, 'painel')} onChange={() => alternar('painel', t)} slotProps={{ input: { 'aria-label': `${TIPOS_NOTIFICACAO[t].rotulo} no painel` } }} sx={{ mx: 0.5 }} />
                    <Switch size="small" checked={quer(p, t, 'email')} onChange={() => alternar('email', t)} slotProps={{ input: { 'aria-label': `${TIPOS_NOTIFICACAO[t].rotulo} por e-mail` } }} sx={{ mx: 0.5 }} />
                  </Stack>
                ))}
              </Paper>
            </Box>
          );
        })}
      </Box>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, px: 3, py: 2, borderTop: 1, borderColor: 'marca.borda', bgcolor: 'background.paper' }}>
        {flash.sucesso && !mudou ? <Alert severity="success" sx={{ py: 0, flex: 1 }}>{flash.sucesso}</Alert> : <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>{mudou ? 'Há mudanças não salvas.' : 'Nada mudou ainda.'}</Typography>}
        <Button onClick={fechar} sx={{ color: 'text.secondary' }}>Cancelar</Button>
        <Button variant="contained" loading={salvando} disabled={!mudou} onClick={salvar} sx={{ borderRadius: 99, px: 3, fontWeight: 700 }}>Salvar</Button>
      </Stack>
    </Dialog>
  );
}
