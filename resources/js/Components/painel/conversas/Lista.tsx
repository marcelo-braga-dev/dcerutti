import { Fragment, useState } from 'react';
import { Badge, Box, Button, Chip, IconButton, InputBase, List, ListItemButton, ListItemIcon, Menu, MenuItem, Skeleton, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { AllInbox, BarChart, Close, Done, FilterList, Forum, PersonOffOutlined, PersonOutlined, PersonSearch, Reply, Search, Tune, WhatsApp } from '@mui/icons-material';
import { COR, hexDoNumero } from '@/lib/cor-numero';
import { AvatarEquipe } from '@/Components/ui/Basicos';
import { formatarTelefone } from '@/lib/telefone';
import { FotoContato } from './FotoContato';
import { EtiquetaStatusConversa, STATUS } from './Status';
import { periodo, quando, type ConexaoDaTela, type Filtro, type Filtros, type Linha, type Quem, type Status, type Tela } from './tipos';

const SITUACAO: Record<ConexaoDaTela['situacao'], [string, string]> = { conectado: ['Conectado', '#3ecb7c'], restrito: ['Restrito', '#f0b23e'], reconectando: ['Reconectando', '#f0b23e'], pareando: ['Conectando', '#f0b23e'], desconectado: ['Desconectado', '#f0765c'] };
const QUEM: Record<Quem, [string, typeof Done]> = { todas: ['Todas as conversas', AllInbox], novas: ['Sem responsável', PersonSearch], minhas: ['Só as minhas', PersonOutlined], fora: ['Não clientes', PersonOffOutlined] };
const bolinha = { boxSizing: 'border-box', minWidth: 21, height: 21, px: 0.6, borderRadius: 11, fontSize: 12, fontWeight: 700, display: 'grid', placeItems: 'center', flexShrink: 0 } as const;

/** A lista de um número por vez, sempre da mensagem mais recente para a mais antiga. Os botões do alto filtram pelo status. */
export function Lista({ janela, tela, f, trocando, gestor, eu, mudar, mudarNumero, abrir, comecar }: {
  janela: boolean; tela: Tela; f: Filtros; trocando: boolean; gestor: boolean; eu: string; mudar: (parte: Partial<Filtros>, atraso?: number) => void; mudarNumero: (n: number) => void; abrir: (id: number) => void; comecar: (telefone: string) => void;
}) {
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const { q, quem, filtro } = f;
  const digitos = q.replace(/\D/g, '');
  const telefone = /^[\d\s()+-]+$/.test(q) && [10, 11].includes(digitos.length) && !tela.pessoas.length && !tela.conversas.length ? digitos : null;
  const numero = tela.conexoes.find(x => x.numeroId === f.n);
  const { novas } = tela.contagens;
  // Sem supervisionar, tudo o que aparece já é da pessoa: "Sem responsável" e "Só as minhas" não dizem nada.
  const opcoes: Quem[] = numero?.supervisor ? ['todas', 'novas', ...(gestor ? [] : ['minhas' as Quem]), 'fora'] : ['todas', 'fora'];
  const vazio = q ? 'Ninguém encontrado. Para começar uma conversa, digite o telefone com DDD.' : !numero ? 'Nenhum número para mostrar.' : quem === 'fora' ? 'Ninguém marcado como "não é cliente".' : filtro === 'esperando' ? 'Tudo respondido.' : filtro !== 'todas' || quem !== 'todas' ? 'Nada por aqui agora.'
    : numero.supervisor ? 'Nenhuma conversa neste número ainda. Quando alguém escrever, aparece aqui.' : 'Nenhuma conversa com você neste número. Quando a supervisão passar uma, ela aparece aqui.';
  return (
    <Stack sx={{ height: '100%', minHeight: 0, bgcolor: 'background.paper' }}>
      <Box sx={{ background: COR.gradiente, color: '#fff', px: 1.5, pt: janela ? 0.5 : 1.25, pb: 1.5, flexShrink: 0 }}>
        {/* Na janela, o título já está na barra dela. */}
        {!janela && <Stack direction="row" sx={{ alignItems: 'center', gap: 1.25, pl: 0.5, mb: tela.conexoes.length ? 1.25 : 0, minHeight: 42 }}>
          <WhatsApp sx={{ fontSize: 30 }} />
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography component="h1" noWrap sx={{ fontSize: 19, fontWeight: 700, lineHeight: 1.2 }}>WhatsApp</Typography>
            {numero && <Typography noWrap sx={{ fontSize: 12.5, color: 'rgba(255,255,255,.82)' }}>{numero.supervisor ? 'Você supervisiona este número' : 'As suas conversas'}</Typography>}
          </Box>
          {gestor && <><Tooltip title="Indicadores" arrow><IconButton color="inherit" href="/painel/conversas/indicadores" aria-label="Indicadores das conversas"><BarChart /></IconButton></Tooltip><Tooltip title="Configurar" arrow><IconButton color="inherit" href="/painel/configuracoes/whatsapp" aria-label="Configurar o WhatsApp"><Tune /></IconButton></Tooltip></>}
        </Stack>}
        {tela.conexoes.length > 0 && <EscolherNumero conexoes={tela.conexoes} n={f.n} mudar={mudarNumero} />}
      </Box>

      <Stack sx={{ gap: 1.25, px: 1.5, pt: 1.5, pb: 1.25, flexShrink: 0, borderBottom: 1, borderColor: 'divider' }}>
        {quem !== 'fora' && <BotoesFiltro filtro={filtro} contagens={tela.contagens} mudar={x => mudar({ filtro: x })} />}
        <Stack direction="row" sx={{ gap: 0.75, alignItems: 'center' }}>
          <Stack direction="row" sx={{ flex: 1, minWidth: 0, alignItems: 'center', gap: 1, pl: 1.5, pr: 0.5, height: 42, borderRadius: 99, bgcolor: 'background.default', border: 1, borderColor: 'transparent', '&:focus-within': { borderColor: COR.principal, bgcolor: 'background.paper', boxShadow: `0 0 0 3px ${COR.halo}` } }}>
            <Search fontSize="small" color="action" />
            <InputBase fullWidth value={q} onChange={e => mudar({ q: e.target.value }, 300)} placeholder="Buscar ou começar conversa" inputProps={{ 'aria-label': 'Buscar conversa', maxLength: 60 }} sx={{ fontSize: 15 }} />
            {q && <IconButton size="small" aria-label="Limpar a busca" onClick={() => mudar({ q: '' })}><Close fontSize="small" /></IconButton>}
          </Stack>
          <Tooltip title="Escolher quais conversas ver" arrow>
            <IconButton aria-label="Escolher quais conversas ver" aria-haspopup="menu" aria-expanded={!!menu} onClick={e => setMenu(e.currentTarget)} sx={{ width: 42, height: 42, bgcolor: quem === 'todas' ? 'background.default' : 'primary.main', color: quem === 'todas' ? 'text.primary' : 'primary.contrastText', '&:hover': { bgcolor: quem === 'todas' ? 'marca.bege' : 'primary.dark' } }}>
              <Badge variant="dot" color="error" invisible={!numero?.supervisor || !novas || quem !== 'todas'}><FilterList /></Badge>
            </IconButton>
          </Tooltip>
        </Stack>
        {quem !== 'todas' && <Box><Chip size="small" label={QUEM[quem][0]} onDelete={() => mudar({ quem: 'todas' })} sx={{ fontWeight: 600 }} />{quem === 'fora' && <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>Apagadas depois de 30 dias paradas</Typography>}</Box>}
        {quem === 'todas' && numero?.supervisor && novas > 0 && (
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1, pl: 1.25, pr: 0.5, minHeight: 36, borderRadius: 1.2, bgcolor: STATUS.esperando.fundo, color: '#6b4500', fontSize: 13, fontWeight: 600 }}>
            <PersonSearch sx={{ fontSize: 18 }} /><Box sx={{ flex: 1 }}>{novas === 1 ? '1 pessoa espera' : `${novas} pessoas esperam`} sem responsável</Box><Button size="small" color="inherit" onClick={() => mudar({ quem: 'novas' })}>Ver</Button>
          </Stack>
        )}
      </Stack>
      <Menu open={!!menu} anchorEl={menu} onClose={() => setMenu(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }} slotProps={{ paper: { sx: { borderRadius: 1.4, minWidth: 240, mt: 0.5 } } }}>
        {opcoes.map(x => { const [rotulo, Icone] = QUEM[x]; return <MenuItem key={x} selected={x === quem} onClick={() => { setMenu(null); mudar({ quem: x, filtro: 'todas' }); }}><ListItemIcon><Icone fontSize="small" /></ListItemIcon><Box sx={{ flex: 1 }}>{rotulo}</Box>{x === quem && <Done fontSize="small" />}</MenuItem>; })}
      </Menu>

      <List key={`${f.n} ${filtro} ${quem}`} disablePadding sx={{ overflowY: 'auto', flex: 1, overscrollBehavior: 'contain', px: 0.75, pb: 1 }}>
        {trocando && <Stack role="status" aria-label="Carregando as conversas do número" sx={{ gap: 2, p: 1.5 }}>{[0, 1, 2, 3].map(i => <Stack key={i} direction="row" sx={{ gap: 1.5, alignItems: 'center' }}><Skeleton variant="circular" width={52} height={52} /><Box sx={{ flex: 1 }}><Skeleton width="55%" /><Skeleton width="85%" /></Box></Stack>)}</Stack>}
        {!trocando && tela.conversas.map((c, i) => {
          const grupo = c.ultimaEm ? periodo(c.ultimaEm) : '';
          const antes = tela.conversas[i - 1]?.ultimaEm;
          return (
            <Fragment key={c.id}>
              {(!antes || periodo(antes) !== grupo) && <Titulo>{grupo}</Titulo>}
              <ItemConversa c={c} marcada={c.id === f.c} eu={eu} abrir={abrir} />
            </Fragment>
          );
        })}
        {!trocando && tela.temMais && <Box sx={{ textAlign: 'center', py: 1 }}><Button size="small" onClick={() => mudar({ ate: f.ate + 80 })}>Mostrar mais conversas</Button></Box>}
        {!trocando && (tela.pessoas.length > 0 || telefone) && <Titulo>Começar uma conversa</Titulo>}
        {!trocando && [...tela.pessoas, ...(telefone ? [{ nome: formatarTelefone(telefone), telefone }] : [])].map(p => (
          <ListItemButton key={p.nome + p.telefone} onClick={() => comecar(p.telefone)} sx={{ gap: 1.5, px: 1.25, py: 1, borderRadius: 1.4 }}>
            <FotoContato nome={p.nome} foto={null} lado={42} />
            <Box sx={{ minWidth: 0 }}><Typography noWrap sx={{ fontWeight: 600, fontSize: 15 }}>{p.nome}</Typography>{p.nome !== formatarTelefone(p.telefone) && <Typography noWrap variant="body2" color="text.secondary">{formatarTelefone(p.telefone)}</Typography>}</Box>
          </ListItemButton>
        ))}
        {!trocando && !tela.conversas.length && !tela.pessoas.length && !telefone && (
          <Stack sx={{ alignItems: 'center', gap: 1.5, px: 4, py: 7, textAlign: 'center', color: 'text.secondary' }}>
            <Box sx={{ width: 68, height: 68, borderRadius: '50%', bgcolor: 'background.default', display: 'grid', placeItems: 'center', color: 'marca.borda-forte' }}><Forum sx={{ fontSize: 32 }} /></Box>
            <Typography variant="body2">{vazio}</Typography>
          </Stack>
        )}
      </List>
    </Stack>
  );
}

const Titulo = ({ children }: { children: string }) => <Typography component="h3" sx={{ position: 'sticky', top: 0, zIndex: 1, px: 1.25, pt: 1.25, pb: 0.5, fontSize: 12.5, fontWeight: 700, color: 'text.secondary', bgcolor: 'background.paper' }}>{children}</Typography>;

/** Todas, Esperando, Atendendo e Resolvidas, cada um com a sua quantidade. */
function BotoesFiltro({ filtro, contagens, mudar }: { filtro: Filtro; contagens: Tela['contagens']; mudar: (f: Filtro) => void }) {
  const opcoes = [{ v: 'todas' as Filtro, rotulo: 'Todas', cor: '#3a2e27', fundo: '#efe4d6', Icone: AllInbox }, ...(Object.keys(STATUS) as Status[]).map(v => ({ v: v as Filtro, ...STATUS[v], rotulo: STATUS[v].plural }))];
  return (
    <ToggleButtonGroup exclusive value={filtro} onChange={(_, x: Filtro | null) => x && mudar(x)} aria-label="Filtrar pelo status"
      sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 0.75, '& .MuiToggleButton-root': { m: 0, p: 0, height: 62, flexDirection: 'column', gap: 0.25, border: 1, borderColor: 'divider', borderRadius: '13px !important', textTransform: 'none', color: 'text.secondary', bgcolor: 'background.paper', transition: 'background-color .15s, border-color .15s' } }}>
      {opcoes.map(({ v, rotulo, cor, fundo, Icone }) => (
        <ToggleButton key={v} value={v} sx={{ '&.Mui-selected, &.Mui-selected:hover': { bgcolor: fundo, color: cor, borderColor: `${cor} !important` } }}>
          <Stack component="span" direction="row" sx={{ alignItems: 'center', gap: 0.5, fontSize: 18, fontWeight: 800, lineHeight: 1.1, color: cor }}><Icone sx={{ fontSize: 16 }} />{contagens[v]}</Stack>
          <Box component="span" sx={{ fontSize: 12, fontWeight: 600, lineHeight: 1.3 }}>{rotulo}</Box>
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

/** O número de que se veem as conversas: só aparecem aqueles a que a pessoa está ligada, com a situação e quem espera em cada um. */
function EscolherNumero({ conexoes, n, mudar }: { conexoes: ConexaoDaTela[]; n: number | null; mudar: (n: number) => void }) {
  return (
    <TextField select size="small" fullWidth value={n ?? ''} onChange={e => mudar(Number(e.target.value))}
      slotProps={{ select: { SelectDisplayProps: { 'aria-label': 'Número do WhatsApp' }, MenuProps: { slotProps: { paper: { sx: { borderRadius: 1.4, mt: 0.5 } } } } } }}
      sx={{ '& .MuiOutlinedInput-root': { borderRadius: 1.4, bgcolor: 'rgba(255,255,255,.14)', color: '#fff', '&:hover': { bgcolor: 'rgba(255,255,255,.2)' }, '& fieldset, &:hover fieldset': { borderColor: 'rgba(255,255,255,.28)' }, '&.Mui-focused fieldset': { borderColor: '#fff' }, '& .MuiSelect-icon': { color: '#fff' }, '& .telefone': { color: 'rgba(255,255,255,.85)' }, '& .espera': { bgcolor: '#fff', color: COR.escura }, '& .simbolo': { bgcolor: '#fff', color: COR.principal } }, '& .MuiSelect-select': { py: 1 } }}>
      {conexoes.map(x => (
        <MenuItem key={x.numeroId} value={x.numeroId} sx={{ py: 1 }}>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1.25, width: '100%', minWidth: 0 }}>
            <Box className="simbolo" sx={{ position: 'relative', width: 36, height: 36, borderRadius: 1.1, flexShrink: 0, display: 'grid', placeItems: 'center', bgcolor: hexDoNumero(x.cor), color: '#fff' }}>
              <WhatsApp sx={{ fontSize: 21 }} />
              <Box role="img" aria-label={SITUACAO[x.situacao][0]} title={SITUACAO[x.situacao][0]} sx={{ position: 'absolute', boxSizing: 'border-box', right: -4, bottom: -4, width: 14, height: 14, borderRadius: '50%', bgcolor: SITUACAO[x.situacao][1], border: '2px solid #fff' }} />
            </Box>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography noWrap sx={{ fontWeight: 700, fontSize: 15, lineHeight: 1.3 }}>{x.apelido}</Typography>
              <Typography noWrap className="telefone" sx={{ fontSize: 12.5, color: 'text.secondary', lineHeight: 1.3 }}>{x.telefone}{x.situacao !== 'conectado' && ` · ${SITUACAO[x.situacao][0]}`}</Typography>
            </Box>
            {x.esperando > 0 && <Box component="span" className="espera" aria-label={`${x.esperando} esperando resposta`} sx={{ ...bolinha, bgcolor: hexDoNumero(x.cor), color: '#fff' }}>{x.esperando > 99 ? '99+' : x.esperando}</Box>}
          </Stack>
        </MenuItem>
      ))}
    </TextField>
  );
}

function ItemConversa({ c, marcada, eu, abrir }: { c: Linha; marcada: boolean; eu: string; abrir: (id: number) => void }) {
  const nova = c.naoLidas > 0;
  return (
    <ListItemButton selected={marcada} aria-current={marcada || undefined} onClick={() => abrir(c.id)}
      sx={{ alignItems: 'center', gap: 1.5, px: 1.25, py: 1.1, my: 0.25, borderRadius: 1.4, '&:hover': { bgcolor: 'background.default' }, '&.Mui-selected, &.Mui-selected:hover': { bgcolor: 'marca.bege', boxShadow: `inset 4px 0 0 ${COR.principal}` } }}>
      <FotoContato nome={c.nome} foto={c.foto} lado={52} />
      <Box sx={{ minWidth: 0, flex: 1 }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1, alignItems: 'baseline' }}>
          <Typography noWrap sx={{ fontWeight: nova ? 800 : 600, fontSize: 15.5, lineHeight: 1.35 }}>{c.nome}</Typography>
          {c.ultimaEm && <Box component="time" dateTime={c.ultimaEm} sx={{ flexShrink: 0, fontSize: 12, fontWeight: nova ? 700 : 400, color: nova ? COR.principal : 'text.secondary' }}>{quando(c.ultimaEm)}</Box>}
        </Stack>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5, minHeight: 22 }}>
          {c.resumoNosso && <Reply aria-label="Respondida:" sx={{ fontSize: 16, color: 'text.secondary', flexShrink: 0 }} />}
          <Typography noWrap sx={{ flex: 1, fontSize: 14, fontWeight: nova ? 600 : 400, color: nova ? 'text.primary' : 'text.secondary' }}>{c.resumo}</Typography>
          {nova && <Box component="span" aria-label={`${c.naoLidas} não lidas`} sx={{ ...bolinha, bgcolor: COR.principal, color: '#fff' }}>{c.naoLidas > 99 ? '99+' : c.naoLidas}</Box>}
        </Stack>
        {c.tipoContato === 'contato' && (
          <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75, mt: 0.6, minWidth: 0 }}>
            <EtiquetaStatusConversa c={c} />
            {c.responsavel
              ? <Stack component="span" direction="row" sx={{ alignItems: 'center', gap: 0.5, fontSize: 12.5, color: 'text.secondary', minWidth: 0 }}><AvatarEquipe nome={c.responsavel.nome} id={c.responsavel.id} tamanho={20} /><Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.responsavel.id === eu ? 'Você' : c.responsavel.nome.split(' ')[0]}</Box></Stack>
              : <Stack component="span" direction="row" sx={{ alignItems: 'center', gap: 0.4, fontSize: 12.5, color: 'text.secondary', whiteSpace: 'nowrap', overflow: 'hidden' }}><PersonSearch sx={{ fontSize: 16 }} />Sem responsável</Stack>}
          </Stack>
        )}
      </Box>
    </ListItemButton>
  );
}
