import { useState, type ReactNode } from 'react';
import { Alert, Box, Button, Divider, IconButton, ListItemIcon, Menu, MenuItem, Stack, Switch, TextField, Tooltip, Typography } from '@mui/material';
import {
  AccessTime, Add, Block, ContentCopy, DeleteOutlined, Forum, Group, LinkOff, Login, MoreVert, PauseCircleOutlined, PersonOffOutlined, PhonelinkRing, PlayCircleOutlined, QrCode2, SettingsOutlined, Star, StarBorder, StickyNote2Outlined, SupervisorAccount, SwapHoriz, Sync, VisibilityOutlined, WhatsApp,
} from '@mui/icons-material';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { ha } from '@/Components/painel/conversas/tipos';
import { AvatarEquipe, Etiqueta } from '@/Components/ui/Basicos';
import { tempoDesde } from '@/lib/atividade';
import { COR, tomDoNumero } from '@/lib/cor-numero';
import { formatarDataHora } from '@/lib/datas';
import { LIMITE_APARELHOS } from '@/lib/numeros';
import { rotuloPapel, temCarteira } from '@/lib/papeis';
import { plural } from '@/lib/pedido';
import { formatarTelefone } from '@/lib/telefone';
import { Alca, Solta } from './Arrastar';
import type { Acoes, Numero, Pessoa, Vinculo } from './tipos';

const AMBAR = { texto: '#8a5a00', fundo: '#fdeccb' };
const VERMELHO = { texto: '#9c2f1b', fundo: '#fbe3dd' };
const CINZA = { texto: 'text.secondary', fundo: 'marca.bege' };

/** A ligação do número com o painel: rótulo, cor e ícone. O texto sempre acompanha a cor. */
export function situacaoDo(n: Numero) {
  if (n.status === 'pausado') return { rotulo: 'Pausado', ...CINZA, icone: <PauseCircleOutlined /> };
  if (!n.whatsapp) return { rotulo: 'Nunca conectado', ...CINZA, icone: <QrCode2 /> };
  return {
    conectado: { rotulo: 'Conectado', texto: 'whatsapp.dark', fundo: '#dff2e4', icone: <WhatsApp /> },
    reconectando: { rotulo: 'Reconectando', ...AMBAR, icone: <Sync /> },
    restrito: { rotulo: 'Restrito', ...AMBAR, icone: <Block /> },
    desconectado: { rotulo: 'Desconectado', ...VERMELHO, icone: <LinkOff /> },
  }[n.whatsapp.situacao];
}

/** Um número da loja: conexão com o WhatsApp, o que está esperando e quem atende, com os supervisores separados. */
export function CartaoNumero({ numero: n, numeros, equipe, eu, temMotor, acoes }: { numero: Numero; numeros: Numero[]; equipe: Pessoa[]; eu: string; temMotor: boolean; acoes: Acoes }) {
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [copiado, setCopiado] = useState(false);
  const w = n.whatsapp;
  const s = situacaoDo(n);
  const supervisores = n.vinculos.filter(v => v.supervisor);
  const demais = n.vinculos.filter(v => !v.supervisor);
  const estou = n.vinculos.some(v => v.usuarioId === eu);
  const fora = equipe.filter(p => !n.vinculos.some(v => v.usuarioId === p.id));
  const foraDoAr = temMotor && n.status === 'ativo' && (!w || w.situacao === 'desconectado');
  const fazer = (f: () => void) => () => { setMenu(null); f(); };
  const copiar = () => { void navigator.clipboard?.writeText(formatarTelefone(n.telefone)).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 2000); }); };
  const pessoas = (lista: Vinculo[]) => lista.map(v => <PessoaDoNumero key={v.id} v={v} n={n} destinos={numeros.filter(x => x.id !== n.id && !x.vinculos.some(y => y.usuarioId === v.usuarioId))} acoes={acoes} />);

  return (
    <Solta id={`numero:${n.id}`} rotulo={`Número ${n.apelido}`} tom={tomDoNumero(n.cor)} sx={{ display: 'flex', flexDirection: 'column', borderTop: 5, borderTopColor: COR.principal }}>
      <Stack direction="row" sx={{ alignItems: 'flex-start', gap: 1.5, p: 2, pb: 1.5 }}>
        <Box aria-hidden sx={{ width: 48, height: 48, borderRadius: 1.4, flexShrink: 0, display: 'grid', placeItems: 'center', background: COR.gradiente, color: '#fff', '& svg': { fontSize: 26 } }}>{s.icone}</Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <LinkSimples href={`/painel/numeros/${n.id}`} sx={{ display: 'block', fontWeight: 700, fontSize: 19, lineHeight: 1.25, overflowWrap: 'anywhere', '&:hover': { textDecoration: 'underline' } }}>{n.apelido}</LinkSimples>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 0.25, color: 'text.secondary', fontSize: 14.5 }}>
            {formatarTelefone(n.telefone)}
            <Tooltip title={copiado ? 'Copiado' : 'Copiar número'} arrow><IconButton size="small" aria-label={`Copiar o número de ${n.apelido}`} onClick={copiar}><ContentCopy sx={{ fontSize: 14 }} /></IconButton></Tooltip>
          </Stack>
          <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 0.75, mt: 0.5 }}>
            <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, height: 24, px: 1.1, borderRadius: 9, bgcolor: s.fundo, color: s.texto, fontSize: 12.5, fontWeight: 700 }}><Box aria-hidden sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: 'currentColor' }} />{s.rotulo}</Box>
            {n.padrao && <Tooltip title="Atende as clientes de quem está sem número e aparece no site" arrow><span><Etiqueta cor="caramelo" sx={{ height: 24 }}>★ Padrão da loja</Etiqueta></span></Tooltip>}
            {w?.modo === 'leitura' && <Tooltip title="O painel recebe, mas não envia por este número" arrow><span><Etiqueta sx={{ height: 24 }}>Só leitura</Etiqueta></span></Tooltip>}
          </Stack>
        </Box>
        <IconButton aria-label={`Ações de ${n.apelido}`} aria-haspopup="menu" aria-expanded={!!menu} onClick={e => setMenu(e.currentTarget)} sx={{ mt: -0.5, mr: -1 }}><MoreVert /></IconButton>
        <Menu open={!!menu} anchorEl={menu} onClose={() => setMenu(null)} slotProps={{ paper: { sx: { borderRadius: 1.4, minWidth: 220 } } }}>
          <MenuItem component="a" href={`/painel/numeros/${n.id}`}><ListItemIcon><SettingsOutlined fontSize="small" /></ListItemIcon>Detalhes e ajustes</MenuItem>
          {n.status === 'ativo' && !n.padrao && <MenuItem onClick={fazer(() => acoes.padrao(n))}><ListItemIcon><StarBorder fontSize="small" /></ListItemIcon>Definir como padrão</MenuItem>}
          {n.status === 'pausado' && <MenuItem onClick={fazer(() => acoes.status(n, 'ativo'))}><ListItemIcon><PlayCircleOutlined fontSize="small" /></ListItemIcon>Reativar</MenuItem>}
          {n.status === 'ativo' && !n.padrao && <MenuItem onClick={fazer(() => acoes.status(n, 'pausado'))}><ListItemIcon><PauseCircleOutlined fontSize="small" /></ListItemIcon>Pausar</MenuItem>}
          {!n.padrao && <Divider />}
          {!n.padrao && <MenuItem onClick={fazer(() => acoes.status(n, 'desativado'))} sx={{ color: 'error.main' }}><ListItemIcon sx={{ color: 'inherit' }}><DeleteOutlined fontSize="small" /></ListItemIcon>Desativar</MenuItem>}
        </Menu>
      </Stack>

      {w && (
        <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', m: 0, borderTop: 1, borderBottom: 1, borderColor: 'divider', bgcolor: 'background.default' }}>
          <Medida rotulo="Conversas" valor={w.conversas} />
          <Medida rotulo="Esperando" valor={w.esperando} cor={w.esperando ? AMBAR.texto : undefined} />
          <Medida rotulo="Sem resp." titulo="Conversas sem responsável: só a supervisão vê" valor={w.semResponsavel} cor={w.semResponsavel ? 'error.main' : undefined} />
          <Medida rotulo="Clientes" titulo="Clientes que falam com este número" valor={n.clientes} />
        </Box>
      )}

      <Stack sx={{ gap: 2, p: 2, flex: 1 }}>
        {foraDoAr && (
          <Stack sx={{ gap: 1.25, p: 1.75, borderRadius: 1.2, bgcolor: w ? VERMELHO.fundo : 'marca.bege', alignItems: 'flex-start' }}>
            <Typography sx={{ fontSize: 14 }}>{w ? 'As mensagens deste número não estão chegando ao painel.' : 'Conecte para a equipe receber e responder as mensagens deste número pelo painel.'}</Typography>
            <Button variant="contained" color="whatsapp" size="small" startIcon={<QrCode2 />} onClick={() => acoes.conectar(n)}>{w ? 'Conectar de novo' : 'Conectar por QR code'}</Button>
          </Stack>
        )}
        {w?.situacao === 'restrito' && <Alert severity="warning" sx={{ py: 0.25 }}>Responda só quem escrever{w.restritoAte ? `, até ${formatarDataHora(w.restritoAte)}` : ''}.</Alert>}
        {w && n.status === 'ativo' && !supervisores.length && <Alert severity="warning" icon={<SupervisorAccount fontSize="inherit" />} sx={{ py: 0.25 }}>Sem supervisor, ninguém vê os contatos novos. Marque uma pessoa abaixo.</Alert>}

        {!n.vinculos.length ? (
          <Box sx={{ border: '1.5px dashed', borderColor: 'marca.borda-forte', borderRadius: 1.2, p: 2.5, textAlign: 'center', fontSize: 14, color: 'text.secondary' }}><Group sx={{ display: 'block', mx: 'auto', mb: 0.5, color: 'marca.borda-forte' }} />Solte uma pessoa aqui</Box>
        ) : (
          <>
            <Grupo icone={<SupervisorAccount />} titulo="Supervisores" detalhe="Veem todas as conversas e decidem quem atende">{supervisores.length ? pessoas(supervisores) : <Typography variant="body2" color="text.secondary">Ninguém.</Typography>}</Grupo>
            {demais.length > 0 && <Grupo icone={<Group />} titulo="Equipe" detalhe="Cada pessoa vê só as suas conversas">{pessoas(demais)}</Grupo>}
          </>
        )}
        {n.vinculos.length > LIMITE_APARELHOS && <Typography variant="caption" color="secondary.main">Mais pessoas que os {LIMITE_APARELHOS} aparelhos que o WhatsApp costuma permitir: confira o limite do seu plano.</Typography>}
        {fora.length > 0 && (
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
            <Add fontSize="small" color="action" />
            <TextField select size="small" value="" onChange={e => { if (e.target.value) acoes.ligar(n, e.target.value); }} slotProps={{ select: { native: true }, htmlInput: { 'aria-label': `Adicionar pessoa a ${n.apelido}` } }}>
              <option value="">Adicionar pessoa…</option>
              {fora.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </TextField>
          </Stack>
        )}
        {n.observacao && <Stack direction="row" sx={{ gap: 1, color: 'text.secondary', fontSize: 13 }}><StickyNote2Outlined sx={{ fontSize: 17, mt: 0.1 }} /><Box sx={{ overflowWrap: 'anywhere' }}>{n.observacao}</Box></Stack>}
      </Stack>

      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap', px: 2, py: 1.25, borderTop: 1, borderColor: 'divider' }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75, fontSize: 12.5, color: 'text.secondary' }}><AccessTime sx={{ fontSize: 15 }} />{w?.ultimaMensagemEm ? `Última mensagem ${tempoDesde(w.ultimaMensagemEm)}` : w ? `No painel desde ${formatarDataHora(w.conectadaEm)}` : plural(n.clientes, 'cliente fala com ele', 'clientes falam com ele')}</Stack>
        {w && (estou ? <Button size="small" startIcon={<Forum />} href={`/painel/conversas?n=${n.id}`}>Abrir conversas</Button>
          : <Tooltip title="Você só vê as conversas dos números a que está ligado" arrow><Button size="small" startIcon={<Login />} onClick={() => acoes.ligar(n, eu)}>Entrar neste número</Button></Tooltip>)}
      </Stack>
    </Solta>
  );
}

function Medida({ rotulo, valor, cor, titulo }: { rotulo: string; valor: number; cor?: string; titulo?: string }) {
  return (
    <Box title={titulo} sx={{ py: 1.25, px: 0.5, textAlign: 'center', minWidth: 0, '& + &': { borderLeft: 1, borderColor: 'divider' }, display: 'flex', flexDirection: 'column-reverse' }}>
      <Box component="dt" sx={{ fontSize: 11.5, color: 'text.secondary' }}>{rotulo}</Box>
      <Box component="dd" sx={{ m: 0, fontSize: 20, fontWeight: 800, lineHeight: 1.25, color: cor }}>{valor.toLocaleString('pt-BR')}</Box>
    </Box>
  );
}

function Grupo({ icone, titulo, detalhe, children }: { icone: ReactNode; titulo: string; detalhe: string; children: ReactNode }) {
  return (
    <Box>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75, color: 'secondary.main', '& svg': { fontSize: 18 } }}>{icone}<Typography component="h3" sx={{ fontSize: 13.5, fontWeight: 700, color: 'text.primary' }}>{titulo}</Typography></Stack>
      <Typography sx={{ fontSize: 12, color: 'text.secondary', mb: 0.75 }}>{detalhe}</Typography>
      <Stack sx={{ gap: 0.75 }}>{children}</Stack>
    </Box>
  );
}

/** Uma pessoa do número: o que ela atende, a chave de supervisor e as outras ações no menu. */
function PessoaDoNumero({ v, n, destinos, acoes }: { v: Vinculo; n: Numero; destinos: Numero[]; acoes: Acoes }) {
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const fazer = (f: () => void) => () => { setMenu(null); f(); };
  const gestor = v.papel === 'gestor';
  const detalhe = [rotuloPapel(v.papel), n.whatsapp && !gestor && plural(v.conversas, 'conversa', 'conversas'), n.whatsapp && v.esperando > 0 && `${v.esperando} esperando`, v.ultimoUso && `usou ${tempoDesde(v.ultimoUso)}`].filter(Boolean).join(' · ');
  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5, pl: 0.5, pr: 0.25, py: 0.5, border: 1, borderColor: 'divider', borderRadius: 1.2, bgcolor: 'background.paper' }}>
      <Alca id={`vinculo:${n.id}:${v.usuarioId}`} rotulo={`Arrastar ${v.nome} para outro número`} nome={v.nome}>
        <AvatarEquipe nome={v.nome} id={v.usuarioId} tamanho={32} />
        <Box sx={{ minWidth: 0, ml: 0.75 }}>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5 }}>
            <Typography noWrap sx={{ fontWeight: 600, fontSize: 14 }}>{v.nome}</Typography>
            {v.principal && <Tooltip title="Número principal: as clientes desta pessoa falam com ele" arrow><Star aria-label="Número principal desta pessoa" sx={{ fontSize: 16, color: 'secondary.main' }} /></Tooltip>}
            {v.conexao === 'conectado' && <Tooltip title="Aparelho conectado: usa este número no WhatsApp do próprio aparelho" arrow><PhonelinkRing aria-label="Aparelho conectado" sx={{ fontSize: 15, color: 'whatsapp.main' }} /></Tooltip>}
          </Stack>
          <Typography noWrap title={detalhe} sx={{ fontSize: 12, color: 'text.secondary' }}>{detalhe}</Typography>
        </Box>
      </Alca>
      <Tooltip title={gestor ? 'O gestor sempre supervisiona os números a que está ligado' : v.supervisor ? 'Supervisor: vê todas as conversas' : 'Tornar supervisor'} arrow>
        <span><Switch size="small" color="success" checked={v.supervisor} disabled={gestor} onChange={e => acoes.supervisor(v, e.target.checked)} slotProps={{ input: { 'aria-label': `${v.nome} supervisiona ${n.apelido}` } }} /></span>
      </Tooltip>
      <IconButton size="small" aria-label={`Ações de ${v.nome} em ${n.apelido}`} aria-haspopup="menu" aria-expanded={!!menu} onClick={e => setMenu(e.currentTarget)}><MoreVert fontSize="small" /></IconButton>
      <Menu open={!!menu} anchorEl={menu} onClose={() => setMenu(null)} slotProps={{ paper: { sx: { borderRadius: 1.4, maxWidth: 320 } } }}>
        {!v.principal && temCarteira(v.papel) && n.status === 'ativo' && <MenuItem onClick={fazer(() => acoes.principal(n, v))}><ListItemIcon><StarBorder fontSize="small" /></ListItemIcon>Tornar número principal</MenuItem>}
        {v.conexao === 'aguardando' && <MenuItem onClick={fazer(() => acoes.aparelho(v))}><ListItemIcon><PhonelinkRing fontSize="small" /></ListItemIcon>Já conectei o aparelho</MenuItem>}
        {!gestor && <MenuItem component="a" href={`/painel/vendedores/${v.usuarioId}`}><ListItemIcon><VisibilityOutlined fontSize="small" /></ListItemIcon>Ver perfil</MenuItem>}
        {destinos.map(d => <MenuItem key={d.id} onClick={fazer(() => acoes.mover(n, d, v))}><ListItemIcon><SwapHoriz fontSize="small" /></ListItemIcon><Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>Levar para {d.apelido}</Box></MenuItem>)}
        <Divider />
        <MenuItem onClick={fazer(() => acoes.remover(n, v))} sx={{ color: 'error.main' }}><ListItemIcon sx={{ color: 'inherit' }}><PersonOffOutlined fontSize="small" /></ListItemIcon>Tirar deste número</MenuItem>
      </Menu>
    </Stack>
  );
}

export const esperaDe = (iso: string | null) => (iso ? `A mais antiga há ${ha(iso)}` : 'Tudo respondido');
