import { Alert, Box, IconButton, InputBase, List, ListItemButton, MenuItem, Skeleton, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { AccessTime, BarChart, Close, Forum, Reply, Search, Tune, WhatsApp } from '@mui/icons-material';
import { AvatarEquipe } from '@/Components/ui/Basicos';
import { formatarTelefone } from '@/lib/telefone';
import { FotoContato } from './FotoContato';
import { ha, quando, type ConexaoDaTela, type Filtro, type Linha, type Tela } from './tipos';

const ROTULO: Record<ConexaoDaTela['situacao'], [string, string]> = { conectado: ['Conectado', 'whatsapp.main'], restrito: ['Restrito', '#b26a00'], reconectando: ['Reconectando', '#b26a00'], pareando: ['Conectando', '#b26a00'], desconectado: ['Desconectado', 'error.main'] };

/** A lista de um número por vez, escolhido no alto: quem espera resposta vem primeiro, com a espera mais antiga no topo. */
export function Lista({ janela, tela, n, trocando, filtro, q, aberta, gestor, eu, mudarNumero, mudarFiltro, buscar, abrir, comecar }: {
  janela: boolean; tela: Tela; n: number | null; trocando: boolean; filtro: Filtro; q: string; aberta: number | null; gestor: boolean; eu: string; mudarNumero: (n: number) => void; mudarFiltro: (f: Filtro) => void; buscar: (q: string) => void; abrir: (id: number) => void; comecar: (telefone: string) => void;
}) {
  const digitos = q.replace(/\D/g, '');
  const telefone = /^[\d\s()+-]+$/.test(q) && [10, 11].includes(digitos.length) && !tela.pessoas.length && !tela.conversas.length ? digitos : null;
  const numero = tela.conexoes.find(x => x.numeroId === n);
  // Sem supervisionar, tudo o que aparece já é da pessoa: "Sem responsável" e "Minhas" não dizem nada.
  const filtros: [Filtro, string, number?][] = [['todas', 'Todas'], ['esperando', 'Esperando', tela.contagens.esperando], ...(numero?.supervisor ? [['novas', 'Sem responsável', tela.contagens.novas] as [Filtro, string, number], ...(gestor ? [] : [['minhas', 'Minhas'] as [Filtro, string]])] : []), ['fora', 'Não clientes']];
  return (
    <Stack sx={{ height: '100%', minHeight: 0, bgcolor: 'background.paper' }}>
      {/* Na janela, o título já está na barra dela. */}
      {!janela && <Stack direction="row" sx={{ alignItems: 'center', gap: 1.25, pl: 2, pr: 1, height: 68, flexShrink: 0 }}>
        <Box aria-hidden sx={{ width: 40, height: 40, borderRadius: 1.2, bgcolor: 'whatsapp.main', color: '#fff', display: 'grid', placeItems: 'center', flexShrink: 0 }}><WhatsApp /></Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography component="h1" noWrap sx={{ fontSize: 18, fontWeight: 700, lineHeight: 1.2 }}>WhatsApp</Typography>
          {numero && <Typography noWrap sx={{ fontSize: 12.5, color: 'text.secondary' }}>{numero.supervisor ? 'Você supervisiona este número' : 'As suas conversas'}</Typography>}
        </Box>
        {gestor && <><Tooltip title="Indicadores" arrow><IconButton href="/painel/conversas/indicadores" aria-label="Indicadores das conversas"><BarChart /></IconButton></Tooltip><Tooltip title="Configurar" arrow><IconButton href="/painel/configuracoes/whatsapp" aria-label="Configurar o WhatsApp"><Tune /></IconButton></Tooltip></>}
      </Stack>}
      {tela.conexoes.length > 0 && <EscolherNumero conexoes={tela.conexoes} n={n} janela={janela} mudar={mudarNumero} />}
      <Box sx={{ px: 1.5 }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1, pl: 1.5, pr: 0.5, height: 42, borderRadius: 99, bgcolor: 'background.default', border: 1, borderColor: 'transparent', '&:focus-within': { borderColor: 'secondary.main', bgcolor: 'background.paper' } }}>
          <Search fontSize="small" color="action" />
          <InputBase fullWidth value={q} onChange={e => buscar(e.target.value)} placeholder="Buscar ou começar conversa" inputProps={{ 'aria-label': 'Buscar conversa', maxLength: 60 }} sx={{ fontSize: 15 }} />
          {q && <IconButton size="small" aria-label="Limpar a busca" onClick={() => buscar('')}><Close fontSize="small" /></IconButton>}
        </Stack>
      </Box>
      <ToggleButtonGroup exclusive size="small" value={filtro} onChange={(_, f: Filtro | null) => f && mudarFiltro(f)} aria-label="Filtrar conversas"
        sx={{
          px: 1.5, py: 1.25, gap: 0.75, overflowX: 'auto', flexShrink: 0, borderRadius: 0, scrollbarWidth: 'none', maskImage: 'linear-gradient(to right, #000 calc(100% - 28px), transparent)', borderBottom: 1, borderColor: 'divider',
          '& .MuiToggleButton-root': { border: 1, borderColor: 'divider', borderRadius: '99px !important', m: 0, px: 1.5, py: 0.4, whiteSpace: 'nowrap', textTransform: 'none', fontWeight: 600, fontSize: 13, color: 'text.secondary', flexShrink: 0 },
          '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover': { bgcolor: 'primary.main', color: 'primary.contrastText', borderColor: 'primary.main' },
        }}>
        {filtros.map(([v, rotulo, n]) => <ToggleButton key={v} value={v}>{rotulo}{n ? <Box component="span" sx={{ ml: 0.75, minWidth: 18, height: 18, px: 0.5, borderRadius: 9, bgcolor: 'whatsapp.main', color: '#fff', fontSize: 11, fontWeight: 700, display: 'inline-grid', placeItems: 'center' }}>{n}</Box> : null}</ToggleButton>)}
      </ToggleButtonGroup>
      {filtro === 'fora' && <Alert severity="info" sx={{ borderRadius: 0 }}>Apagadas do painel depois de 30 dias paradas.</Alert>}
      <List disablePadding sx={{ overflowY: 'auto', flex: 1, overscrollBehavior: 'contain' }}>
        {trocando && <Stack role="status" aria-label="Carregando as conversas do número" sx={{ gap: 2, p: 1.75 }}>{[0, 1, 2, 3].map(i => <Stack key={i} direction="row" sx={{ gap: 1.5, alignItems: 'center' }}><Skeleton variant="circular" width={50} height={50} /><Box sx={{ flex: 1 }}><Skeleton width="55%" /><Skeleton width="85%" /></Box></Stack>)}</Stack>}
        {!trocando && tela.conversas.map(c => <ItemConversa key={c.id} c={c} marcada={c.id === aberta} eu={eu} abrir={abrir} />)}
        {!trocando && (tela.pessoas.length > 0 || telefone) && <Typography component="h3" sx={{ px: 1.75, pt: 1.75, pb: 0.5, fontSize: 12.5, fontWeight: 700, color: 'text.secondary' }}>Começar uma conversa</Typography>}
        {!trocando && [...tela.pessoas, ...(telefone ? [{ nome: formatarTelefone(telefone), telefone }] : [])].map(p => (
          <ListItemButton key={p.nome + p.telefone} onClick={() => comecar(p.telefone)} sx={{ gap: 1.5, px: 1.75, py: 1 }}>
            <FotoContato nome={p.nome} foto={null} lado={42} />
            <Box sx={{ minWidth: 0 }}><Typography noWrap sx={{ fontWeight: 600, fontSize: 15 }}>{p.nome}</Typography>{p.nome !== formatarTelefone(p.telefone) && <Typography noWrap variant="body2" color="text.secondary">{formatarTelefone(p.telefone)}</Typography>}</Box>
          </ListItemButton>
        ))}
        {!trocando && !tela.conversas.length && !tela.pessoas.length && !telefone && (
          <Stack sx={{ alignItems: 'center', gap: 1, px: 4, py: 7, textAlign: 'center', color: 'text.secondary' }}>
            <Forum sx={{ fontSize: 40, color: 'marca.borda-forte' }} />
            <Typography variant="body2">{q ? 'Ninguém encontrado. Para começar uma conversa, digite o telefone com DDD.' : !numero ? 'Nenhum número para mostrar.' : filtro === 'todas' ? (numero.supervisor ? 'Nenhuma conversa neste número ainda. Quando alguém escrever, aparece aqui.' : 'Nenhuma conversa com você neste número. Quando a supervisão passar uma, ela aparece aqui.') : filtro === 'esperando' ? 'Tudo respondido.' : 'Nada por aqui agora.'}</Typography>
          </Stack>
        )}
      </List>
    </Stack>
  );
}

/** O número de que se veem as conversas: só aparecem aqueles a que a pessoa está ligada, com a situação e quem espera em cada um. */
function EscolherNumero({ conexoes, n, janela, mudar }: { conexoes: ConexaoDaTela[]; n: number | null; janela: boolean; mudar: (n: number) => void }) {
  return (
    <Box sx={{ px: 1.5, pt: janela ? 1.5 : 0, pb: 1.25 }}>
      <TextField select size="small" fullWidth label="Número do WhatsApp" value={n ?? ''} onChange={e => mudar(Number(e.target.value))}
        slotProps={{ inputLabel: { shrink: true }, select: { MenuProps: { slotProps: { paper: { sx: { borderRadius: 1.2 } } } } } }} sx={{ '& .MuiSelect-select': { py: 0.9 } }}>
        {conexoes.map(x => (
          <MenuItem key={x.numeroId} value={x.numeroId} sx={{ py: 1 }}>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 1.25, width: '100%', minWidth: 0 }}>
              <Box role="img" aria-label={ROTULO[x.situacao][0]} title={ROTULO[x.situacao][0]} sx={{ width: 10, height: 10, borderRadius: '50%', flexShrink: 0, bgcolor: ROTULO[x.situacao][1] }} />
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography noWrap sx={{ fontWeight: 700, fontSize: 14.5, lineHeight: 1.3 }}>{x.apelido}</Typography>
                <Typography noWrap sx={{ fontSize: 12.5, color: 'text.secondary', lineHeight: 1.3 }}>{x.telefone}{x.situacao !== 'conectado' && ` · ${ROTULO[x.situacao][0]}`}</Typography>
              </Box>
              {x.esperando > 0 && <Box component="span" aria-label={`${x.esperando} esperando resposta`} sx={{ boxSizing: 'border-box', minWidth: 21, height: 21, px: 0.6, borderRadius: 11, bgcolor: 'whatsapp.main', color: '#fff', fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center', flexShrink: 0 }}>{x.esperando > 99 ? '99+' : x.esperando}</Box>}
            </Stack>
          </MenuItem>
        ))}
      </TextField>
    </Box>
  );
}

function ItemConversa({ c, marcada, eu, abrir }: { c: Linha; marcada: boolean; eu: string; abrir: (id: number) => void }) {
  const demora = !!c.esperandoDesde && Date.now() - new Date(c.esperandoDesde).getTime() > 30 * 60_000;
  const nova = c.naoLidas > 0;
  const etiqueta = { display: 'inline-flex', alignItems: 'center', gap: 0.5, height: 22, borderRadius: 9, fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', minWidth: 0 } as const;
  return (
    <ListItemButton selected={marcada} aria-current={marcada || undefined} onClick={() => abrir(c.id)}
      sx={{ alignItems: 'center', gap: 1.5, pl: 1.75, pr: 1.75, py: 1.25, position: 'relative', borderBottom: 1, borderColor: 'divider', '&.Mui-selected, &.Mui-selected:hover': { bgcolor: 'marca.bege' },
        '&::before': { content: '""', position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, bgcolor: marcada ? 'secondary.main' : c.esperandoDesde ? (demora ? 'error.main' : '#e2a336') : 'transparent' } }}>
      <FotoContato nome={c.nome} foto={c.foto} lado={50} />
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1, alignItems: 'center' }}>
          <Typography noWrap sx={{ fontWeight: nova ? 700 : 600, fontSize: 15.5, lineHeight: 1.35 }}>{c.nome}</Typography>
          {c.esperandoDesde
            ? <Box component="span" aria-label={`Espera resposta há ${ha(c.esperandoDesde)}`} sx={{ ...etiqueta, flexShrink: 0, color: demora ? 'error.main' : '#8a5a00' }}><AccessTime sx={{ fontSize: 14 }} />{ha(c.esperandoDesde)}</Box>
            : c.ultimaEm && <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>{quando(c.ultimaEm)}</Typography>}
        </Stack>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5, minHeight: 22 }}>
          {c.resumoNosso && <Reply aria-label="Respondida:" sx={{ fontSize: 16, color: 'text.secondary', flexShrink: 0 }} />}
          <Typography noWrap sx={{ flex: 1, fontSize: 14, fontWeight: nova ? 600 : 400, color: nova ? 'text.primary' : 'text.secondary' }}>{c.resumo}</Typography>
          {nova && <Box component="span" aria-label={`${c.naoLidas} não lidas`} sx={{ minWidth: 21, height: 21, px: 0.6, borderRadius: 11, bgcolor: 'whatsapp.main', color: '#fff', fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center', flexShrink: 0 }}>{c.naoLidas > 99 ? '99+' : c.naoLidas}</Box>}
        </Stack>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75, mt: 0.5 }}>
          {c.responsavel
            ? <Box component="span" sx={{ ...etiqueta, pr: 1, bgcolor: 'rgba(109,64,42,.09)', color: 'text.primary' }}><AvatarEquipe nome={c.responsavel.nome} id={c.responsavel.id} tamanho={22} />{c.responsavel.id === eu ? 'Você' : c.responsavel.nome.split(' ')[0]}</Box>
            : c.tipoContato === 'contato' && <Box component="span" sx={{ ...etiqueta, px: 1, bgcolor: '#fdeccb', color: '#7a4b00' }}>Sem responsável</Box>}
        </Stack>
      </Box>
    </ListItemButton>
  );
}
