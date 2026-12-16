import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePage } from '@inertiajs/react';
import { Alert, Badge, Box, Button, Drawer, Fab, IconButton, ListItemIcon, Menu, MenuItem, Skeleton, Stack, Tooltip, Typography, useMediaQuery, useTheme } from '@mui/material';
import { ArrowBack, ContentCopy, FileDownloadOutlined, Forum, KeyboardArrowDown, MoreVert, OpenInNew, Person, ViewSidebar, ViewSidebarOutlined, WhatsApp } from '@mui/icons-material';
import { COR, tomDoNumero } from '@/lib/cor-numero';
import { Balao } from './Balao';
import { Escrever } from './Escrever';
import { FichaAoLado } from './FichaAoLado';
import { FotoContato, VerImagem, type Imagem } from './FotoContato';
import { Lista } from './Lista';
import { AvatarEquipe } from '@/Components/ui/Basicos';
import { BotoesStatus, STATUS } from './Status';
import { buscaDe,  rotuloDia, semQueda, SEM_FILTRO, type Aberta, type Filtros, type Linha, type Mensagem, type Pronto, type Rascunho, type Resultado, type Status, type Tela } from './tipos';
import { diaDe } from '@/lib/datas';
import { getJson, postJson } from '@/lib/http';
import { linkWhatsApp } from '@/lib/whatsapp';
import type { UsuarioLogado } from '@/types/inertia';

export type DadosDoChat = {
  filtros: Filtros; versao: string; tela: Tela; respostas: { id: number; titulo: string; texto: string }[]; loja: string; atendimentoLigado: boolean; pagamentoOnline: boolean;
};
const LEMBRAR_FICHA = 'conversas.ficha';
/** Fundo da conversa: desenhos discretos de moda na cor da loja. */
const FUNDO = { bgcolor: '#f3ece2', backgroundImage: `url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20width%3D%22180%22%20height%3D%22180%22%20fill%3D%22none%22%20stroke%3D%22%236d402a%22%20stroke-opacity%3D%22.085%22%20stroke-width%3D%221.6%22%20stroke-linecap%3D%22round%22%20stroke-linejoin%3D%22round%22%3E%3Cpath%20d%3D%22M26%2034c0-5%208-5%208%200%200%203-4%203-4%206l17%2011c3%202%202%205-1%205H14c-3%200-4-3-1-5l17-11%22/%3E%3Cpath%20d%3D%22M112%2022h26l3%2030h-32zM118%2022c0-10%2014-10%2014%200%22/%3E%3Cpath%20d%3D%22M60%2098c-9-7-12-12-8-16%203-3%207-1%208%202%201-3%205-5%208-2%204%204%201%209-8%2016z%22/%3E%3Cpath%20d%3D%22M128%2092l10-6c3%204%2011%204%2014%200l10%206-5%2010-5-2v22h-14v-22l-5%202z%22/%3E%3Cpath%20d%3D%22M22%20128h30a5%205%200%200%201%205%205v13a5%205%200%200%201-5%205H36l-8%207v-7h-6a5%205%200%200%201-5-5v-13a5%205%200%200%201%205-5zM28%20137h18M28%20143h11%22/%3E%3Cpath%20d%3D%22M96%20142l3%207%207%203-7%203-3%207-3-7-7-3%207-3zM88%2062l2%204%204%202-4%202-2%204-2-4-4-2%204-2z%22/%3E%3C/svg%3E")`, backgroundSize: '180px 180px' } as const;
type Novidades = Resultado & { igual?: boolean; saiu?: boolean; versao?: string } & Partial<Tela>;

/** Rascunhos de quem está usando o painel: continuam ao fechar a janela ou trocar de página. */
let guardados: { de: string; mapa: Map<number, Rascunho> } = { de: '', mapa: new Map() };
const rascunhosDe = (id: string) => { if (guardados.de !== id) guardados = { de: id, mapa: new Map() }; return guardados.mapa; };

/**
 * O chat do WhatsApp da loja (docs/33), na página e na janela que abre de qualquer lugar (JanelaWhatsApp). Ocupa a
 * altura de quem o contém e pergunta por novidades a cada 4 segundos (30 com a aba escondida).
 */
export default function Chat({ filtros: iniciais, versao: primeira, tela: inicial, respostas, loja, atendimentoLigado, pagamentoOnline, janela = false, pronto: inicialPronto = null, linkFora, mudou, contar }: DadosDoChat & { janela?: boolean; pronto?: Pronto | null; linkFora?: string; mudou?: (f: Filtros) => void; contar?: (esperando: number) => void }) {
  const { usuario } = usePage().props as unknown as { usuario: UsuarioLogado };
  const gestor = usuario.permissoes.verTudo;
  const largo = useMediaQuery(useTheme().breakpoints.up('lg'), { noSsr: true });
  const [f, setF] = useState<Filtros>(iniciais);
  const [tela, setTela] = useState<Tela>(inicial);
  const [semRede, setSemRede] = useState<string | null>(null);
  const [fichaAberta, setFichaAberta] = useState(false);
  const [aoLado, setAoLado] = useState(() => localStorage.getItem(LEMBRAR_FICHA) !== 'nao');
  const [fotos, setFotos] = useState<{ imagens: Imagem[]; inicio: number } | null>(null);
  const [inserir, setInserir] = useState<(Pronto & { id: number }) | null>(null);
  // Texto trazido de outra tela: espera a conversa abrir (ou a pessoa escolher uma) e entra no campo, sem enviar.
  const [pronto, setPronto] = useState(inicialPronto);
  const [erro, setErro] = useState<string | null>(null);
  const versao = useRef(primeira);
  const filtros = useRef(f);
  const pedido = useRef(0);
  const aoMudar = useRef(mudou);
  aoMudar.current = mudou;
  const rascunhos = rascunhosDe(usuario.id);

  // Resposta atrasada de outra conversa ou de outro filtro é descartada pelo número do pedido.
  const perguntar = useCallback(async (tudo = false) => {
    const n = ++pedido.current;
    const { c, n: numero } = filtros.current;
    const r = await getJson<Novidades>(`/api/whatsapp/novidades?${buscaDe(filtros.current)}&versao=${tudo ? '' : versao.current}`).catch((): Novidades => ({ ok: false }));
    if (n !== pedido.current) return;
    if (!r.ok) { setSemRede(r.saiu ? 'Sua sessão terminou. Entre de novo para continuar.' : 'Sem conexão com o painel. Tentando de novo…'); return; }
    setSemRede(null);
    if (r.igual) return;
    versao.current = r.versao!;
    // O servidor diz o número que vale (o da conversa aberta) e se a conversa ainda é da pessoa.
    const perdeu = !!c && !r.aberta;
    if (r.numero !== numero || perdeu) {
      const certo = { ...filtros.current, n: r.numero ?? null, c: perdeu ? null : c };
      filtros.current = certo;
      setF(certo);
      aoMudar.current?.(certo);
      if (perdeu) setErro('Esta conversa não está mais com você.');
    }
    setTela({ numero: r.numero ?? null, conversas: r.conversas!, temMais: !!r.temMais, contagens: r.contagens!, aberta: r.aberta ?? null, conexoes: r.conexoes!, pessoas: r.pessoas ?? [] });
  }, []);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    let vivo = true;
    const girar = () => { t = setTimeout(async () => { await perguntar(); if (vivo) girar(); }, document.hidden ? 30_000 : 4_000); };
    const voltou = () => { if (!document.hidden) { clearTimeout(t); void perguntar().then(() => { if (vivo) { clearTimeout(t); girar(); } }); } };
    girar();
    document.addEventListener('visibilitychange', voltou);
    return () => { vivo = false; clearTimeout(t); document.removeEventListener('visibilitychange', voltou); };
  }, [perguntar]);

  // "há 5 min" anda mesmo sem novidade nenhuma.
  const [, setMinuto] = useState(0);
  useEffect(() => { const t = setInterval(() => setMinuto(x => x + 1), 30_000); return () => clearInterval(t); }, []);

  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const mudar = (parte: Partial<Filtros>, atraso = 0) => {
    // Outro filtro ou outra busca: a lista recomeça do tamanho normal.
    const recomeca = ['filtro', 'quem', 'q', 'n'].some(k => k in parte);
    const novo = { ...filtros.current, ...(recomeca ? { ate: SEM_FILTRO.ate } : {}), ...parte };
    filtros.current = novo;
    setF(novo);
    mudou?.(novo);
    // O que já estava a caminho é do filtro antigo, e a versão guardada também: sem rede agora, a próxima volta traz tudo.
    pedido.current++;
    versao.current = '';
    clearTimeout(espera.current);
    espera.current = setTimeout(() => void perguntar(true), atraso);
  };

  // O ícone e o título somam todos os números da pessoa; a lista, só o escolhido.
  const esperando = tela.conexoes.reduce((t, x) => t + x.esperando, 0);
  useEffect(() => { contar?.(esperando); }, [esperando]); // eslint-disable-line react-hooks/exhaustive-deps

  const aberta = tela.aberta?.id === f.c ? tela.aberta : null;
  useEffect(() => {
    if (!aberta || !pronto) return;
    setPronto(null);
    if (!pronto.saudacao || !aberta.mensagens.length) setInserir({ ...pronto, id: aberta.id });
  }, [aberta, pronto]);
  const comecar = async (telefone: string) => {
    setErro(null);
    const r = await semQueda(postJson<Resultado & { id?: number }>('/painel/conversas/do-telefone', { telefone, numeroId: filtros.current.n }));
    if (r.ok) mudar({ c: r.id, q: '' }); else setErro(r.erro ?? 'Não foi possível começar a conversa.');
  };
  const linha = aberta ?? tela.conversas.find(x => x.id === f.c) ?? null;
  const alternarFicha = () => { if (!largo) { setFichaAberta(true); return; } setAoLado(!aoLado); localStorage.setItem(LEMBRAR_FICHA, aoLado ? 'nao' : 'sim'); };
  const fecharFicha = () => (largo ? alternarFicha() : setFichaAberta(false));
  const verContato = () => { if (linha?.foto) setFotos({ imagens: [{ url: linha.foto, legenda: linha.nome }], inicio: 0 }); };
  const trocando = f.n !== tela.numero;
  const problemas = tela.conexoes.filter(x => x.numeroId === f.n && x.situacao !== 'conectado');
  const ficha = aberta && <FichaAoLado key={aberta.id} conversa={aberta} atendimentoLigado={atendimentoLigado} pagamentoOnline={pagamentoOnline} mudou={() => perguntar(true)} escrever={texto => { setInserir({ id: aberta.id, texto }); setFichaAberta(false); }} fechar={fecharFicha} ampliar={verContato} />;
  // Tudo no chat segue a cor do número escolhido.
  const tom = tomDoNumero(tela.conexoes.find(x => x.numeroId === f.n)?.cor);
  const bloco = { minHeight: 0, minWidth: 0, overflow: 'hidden' } as const;
  return (
    <>
      <Stack style={tom} sx={{ height: '100%', '& > .MuiAlert-root': { borderRadius: 0, flexShrink: 0 } }}>
        {semRede && <Alert severity="warning" action={semRede.startsWith('Sua') ? <Button color="inherit" size="small" onClick={() => window.location.reload()}>Entrar</Button> : undefined}>{semRede}</Alert>}
        {erro && <Alert severity="error" onClose={() => setErro(null)}>{erro}</Alert>}
        {pronto && !f.c && <Alert severity="success" icon={<Forum />} action={linkFora ? <Button color="inherit" size="small" component="a" href={linkFora} target="_blank" rel="noopener" data-fora data-acao="nenhuma">Grupo ou outro contato</Button> : undefined}>A mensagem está pronta. Escolha a conversa, ou busque a pessoa pelo nome ou telefone.</Alert>}
        {!tela.conexoes.length && <Alert severity="info" action={gestor ? <Button color="inherit" size="small" href="/painel/numeros">Abrir números</Button> : undefined}>{gestor ? 'Você não está ligado a nenhum número conectado. Em Números de WhatsApp, conecte um número pelo QR code ou entre em um que já está conectado.' : 'Nenhum número de WhatsApp conectado está ligado a você. Fale com a gestão.'}</Alert>}
        {problemas.map(x => (
          <Alert key={x.numeroId} severity={x.situacao === 'restrito' ? 'warning' : 'error'} action={gestor ? <Button color="inherit" size="small" href={`/painel/numeros/${x.numeroId}`}>Ver número</Button> : undefined}>
            {x.situacao === 'restrito' ? `O WhatsApp restringiu ${x.apelido}: responda só quem escreveu há pouco.` : x.situacao === 'reconectando' ? `${x.apelido} está reconectando. As mensagens podem atrasar.` : `${x.apelido} está desconectado. Atenda pelo celular até conectar de novo.`}
          </Alert>
        ))}
        <Box sx={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateRows: 'minmax(0, 1fr)', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '330px minmax(0, 1fr)', lg: aberta && aoLado ? '330px minmax(0, 1fr) 300px' : '350px minmax(0, 1fr)', xl: janela ? undefined : aberta && aoLado ? '390px minmax(0, 1fr) 350px' : '390px minmax(0, 1fr)' } }}>
          <Box sx={{ ...bloco, display: { xs: f.c ? 'none' : 'block', md: 'block' }, borderRight: { md: 1 }, borderColor: { md: 'divider' } }}>
            <Lista janela={janela} tela={tela} f={f} trocando={trocando} gestor={gestor} eu={usuario.id} mudar={mudar} mudarNumero={n => { setFichaAberta(false); mudar({ ...SEM_FILTRO, n }); }} abrir={c => { setFichaAberta(false); mudar({ c }); }} comecar={comecar} />
          </Box>
          <Box sx={{ ...bloco, display: { xs: f.c ? 'block' : 'none', md: 'block' } }}>
            {aberta ? (
              <ConversaAberta key={aberta.id} conversa={aberta} usuario={usuario} respostas={respostas} loja={loja} comFicha={largo && aoLado} inserir={inserir?.id === aberta.id ? inserir : null} rascunhos={rascunhos} atualizar={() => perguntar(true)} voltar={() => mudar({ c: null })} verFicha={alternarFicha} verContato={verContato} verFotos={(imagens, inicio) => setFotos({ imagens, inicio })} />
            ) : f.c ? <Abrindo linha={linha} voltar={() => mudar({ c: null })} /> : (
              <SemConversa tela={tela} filtrar={filtro => mudar({ filtro, quem: 'todas' })} />
            )}
          </Box>
          {aberta && largo && aoLado && <Box sx={{ ...bloco, borderLeft: 1, borderColor: 'divider' }}>{ficha}</Box>}
        </Box>
      </Stack>
      {aberta && !largo && <Drawer anchor="right" open={fichaAberta} onClose={() => setFichaAberta(false)} slotProps={{ paper: { style: tom, sx: { width: 'min(380px, 100vw)' } } }}>{ficha}</Drawer>}
      {fotos && <VerImagem {...fotos} fechar={() => setFotos(null)} />}
    </>
  );
}

/** Nada aberto: o que fazer agora, com os status do número à mão. */
function SemConversa({ tela, filtrar }: { tela: Tela; filtrar: (s: Status) => void }) {
  const n = tela.contagens.esperando;
  return (
    <Stack sx={{ ...FUNDO, height: '100%', alignItems: 'center', justifyContent: 'center', p: 3 }}>
      <Stack sx={{ alignItems: 'center', textAlign: 'center', gap: 1, p: { md: 3, lg: 4 }, maxWidth: 480, width: '100%', borderRadius: 2.4, bgcolor: 'background.paper', boxShadow: '0 18px 50px -24px rgba(58,46,39,.45)' }}>
        <Box sx={{ width: 76, height: 76, borderRadius: 2.2, background: COR.gradiente, display: 'grid', placeItems: 'center', color: '#fff', mb: 1 }}><WhatsApp sx={{ fontSize: 42 }} /></Box>
        <Typography sx={{ fontSize: 21, fontWeight: 700 }}>{n ? `${n} ${n === 1 ? 'pessoa espera' : 'pessoas esperam'} resposta` : 'Tudo respondido'}</Typography>
        <Typography color="text.secondary">{n ? 'Toque em Esperando para ver só elas.' : 'Escolha uma conversa na lista para ver as mensagens.'}</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1, width: '100%', mt: 1.5 }}>
          {(Object.keys(STATUS) as Status[]).map(s => { const { plural, cor, fundo, Icone } = STATUS[s]; return <Button key={s} onClick={() => filtrar(s)} sx={{ flexDirection: 'column', py: 1.25, borderRadius: 1.4, bgcolor: fundo, color: cor, lineHeight: 1.3, '&:hover': { bgcolor: fundo, filter: 'brightness(.96)' } }}><Icone fontSize="small" /><Box component="span" sx={{ fontSize: 22, fontWeight: 800 }}>{tela.contagens[s]}</Box><Box component="span" sx={{ fontSize: 13 }}>{plural}</Box></Button>; })}
        </Box>
      </Stack>
    </Stack>
  );
}

const CABECALHO = { alignItems: 'center', gap: 1.25, pl: { xs: 0.5, md: 2 }, pr: 1, height: 68, flexShrink: 0, bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider' } as const;

/** Enquanto as mensagens chegam: quem é já aparece. */
function Abrindo({ linha, voltar }: { linha: Linha | null; voltar: () => void }) {
  return (
    <Stack sx={{ height: '100%' }}>
      <Stack direction="row" sx={CABECALHO}>
        <IconButton onClick={voltar} aria-label="Voltar para a lista" sx={{ display: { md: 'none' } }}><ArrowBack /></IconButton>
        {linha ? <><FotoContato nome={linha.nome} foto={linha.foto} lado={46} /><Box sx={{ minWidth: 0 }}><Typography noWrap sx={{ fontWeight: 700, fontSize: 17 }}>{linha.nome}</Typography><Typography noWrap variant="body2" color="text.secondary">{linha.telefone}</Typography></Box></> : <Typography color="text.secondary">Abrindo a conversa…</Typography>}
      </Stack>
      <Stack role="status" aria-label="Abrindo a conversa" sx={{ ...FUNDO, flex: 1, p: 3, gap: 1.5, justifyContent: 'flex-end' }}>
        {[210, 280, 160, 240].map((w, i) => <Skeleton key={w} variant="rounded" width={w} height={44} sx={{ alignSelf: i % 2 ? 'flex-end' : 'flex-start' }} />)}
      </Stack>
    </Stack>
  );
}

function ConversaAberta({ conversa: c, usuario, respostas, loja, comFicha, inserir, rascunhos, atualizar, voltar, verFicha, verContato, verFotos }: {
  conversa: Aberta; usuario: UsuarioLogado; respostas: DadosDoChat['respostas']; loja: string; comFicha: boolean; inserir: Pronto | null; rascunhos: Map<number, Rascunho>; atualizar: () => Promise<void>; voltar: () => void; verFicha: () => void; verContato: () => void; verFotos: (imagens: Imagem[], inicio: number) => void;
}) {
  const [antigas, setAntigas] = useState<{ lista: Mensagem[]; tem: boolean } | null>(null);
  const [respondendo, setRespondendo] = useState<Mensagem | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [longe, setLonge] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const [solto, setSolto] = useState<{ arquivo: File } | null>(null);
  // Onde a pessoa parou de ler, ao abrir: a linha "mensagens novas" não anda enquanto a conversa está na tela.
  const [novas] = useState(() => ({ quantas: c.naoLidas, desde: c.naoLidas ? c.mensagens.filter(m => m.direcao === 'entrada').at(-c.naoLidas)?.id : undefined }));
  const [vistaAte, setVistaAte] = useState(0);
  const rolagem = useRef<HTMLDivElement>(null);
  const noFim = useRef(true);
  const guardada = useRef<number | null>(null);
  // As recentes vêm a cada consulta; as que saíram da última página continuam aqui.
  const vistas = useRef(new Map<number, Mensagem>());
  c.mensagens.forEach(m => vistas.current.set(m.id, m));
  (antigas?.lista ?? []).forEach(m => { if (!vistas.current.has(m.id)) vistas.current.set(m.id, m); });
  const mensagens = [...vistas.current.values()].sort((a, b) => a.horarioEm.localeCompare(b.horarioEm) || a.id - b.id);
  const ultima = mensagens.at(-1)?.id;

  useLayoutEffect(() => {
    const el = rolagem.current;
    if (!el) return;
    if (guardada.current !== null) { el.scrollTop = el.scrollHeight - guardada.current; guardada.current = null; }
    else if (noFim.current) { el.scrollTop = el.scrollHeight; setVistaAte(ultima ?? 0); }
  }, [ultima, mensagens.length]);

  // Foto que carrega ou campo que cresce empurram a conversa: quem está no fim continua no fim.
  const medida = useRef('');
  const conteudo = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!conteudo.current) return;
    const o = new ResizeObserver(() => { const el = rolagem.current; if (el && noFim.current) el.scrollTop = el.scrollHeight; });
    o.observe(conteudo.current);
    if (rolagem.current) o.observe(rolagem.current);
    return () => o.disconnect();
  }, []);

  const minha = c.responsavel?.id === usuario.id;
  useEffect(() => {
    const ler = () => { if (minha && c.naoLidas > 0 && !document.hidden) postJson(`/painel/conversas/${c.id}/lida`, {}).catch(() => {}); };
    ler();
    document.addEventListener('visibilitychange', ler);
    return () => document.removeEventListener('visibilitychange', ler);
  }, [c.id, c.naoLidas, minha]);

  const verAntigas = async () => {
    const r = await semQueda(getJson<Resultado & { mensagens: Mensagem[]; temAntigas: boolean }>(`/painel/conversas/${c.id}/antigas?antes=${mensagens[0].id}`));
    if (!r.ok) { setErro(r.erro ?? 'Não foi possível carregar.'); return; }
    guardada.current = (rolagem.current?.scrollHeight ?? 0) - (rolagem.current?.scrollTop ?? 0);
    setAntigas(a => ({ lista: [...r.mensagens, ...(a?.lista ?? [])], tem: r.temAntigas }));
  };
  const tentar = async (m: Mensagem) => {
    const r = await semQueda(postJson<Resultado>(`/painel/conversas/${c.id}/tentar/${m.id}`, {}));
    setErro(r.ok ? null : (r.erro ?? null));
    await atualizar();
  };
  const assumir = async () => { const r = await semQueda(postJson<Resultado>(`/painel/conversas/${c.id}/assumir`, {})); setErro(r.ok ? null : (r.erro ?? null)); await atualizar(); };

  const mudarStatus = async (status: Status) => { const r = await semQueda(postJson<Resultado>(`/painel/conversas/${c.id}/status`, { status })); setErro(r.ok ? null : (r.erro ?? 'Não foi possível mudar o status.')); await atualizar(); return r.ok; };
  const imagens = mensagens.filter(m => m.midia?.url && m.midia.naTela && (m.tipo === 'imagem' || m.tipo === 'figurinha')).map(m => ({ url: m.midia!.url!, legenda: m.texto }));
  const abaixo = mensagens.filter(m => m.id > vistaAte && m.direcao === 'entrada').length;
  const aoRolar = () => {
    const el = rolagem.current;
    if (!el) return;
    // O tamanho mudou desde a última vez: não foi a pessoa que saiu do fim.
    const agora = `${el.scrollHeight}x${el.clientHeight}`;
    const mudou = agora !== medida.current;
    medida.current = agora;
    if (mudou && noFim.current) { el.scrollTop = el.scrollHeight; return; }
    noFim.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    setLonge(!noFim.current);
    if (noFim.current && ultima) setVistaAte(ultima);
  };
  const irAoFim = () => { const el = rolagem.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  const comArquivo = (e: React.DragEvent) => !c.naoEnvia && e.dataTransfer.types.includes('Files');

  const dias: { dia: string; lista: Mensagem[] }[] = [];
  mensagens.forEach(m => { const d = diaDe(new Date(m.horarioEm)); if (dias.at(-1)?.dia === d) dias.at(-1)!.lista.push(m); else dias.push({ dia: d, lista: [m] }); });
  return (
    <Stack sx={{ height: '100%', minHeight: 0, position: 'relative' }}
      onDragOver={e => { if (comArquivo(e)) { e.preventDefault(); setArrastando(true); } }} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setArrastando(false); }}
      onDrop={e => { if (!comArquivo(e)) return; e.preventDefault(); setArrastando(false); const a = e.dataTransfer.files[0]; if (a) setSolto({ arquivo: a }); }}>
      <Stack direction="row" sx={CABECALHO}>
        <IconButton onClick={voltar} aria-label="Voltar para a lista" sx={{ display: { md: 'none' } }}><ArrowBack /></IconButton>
        <FotoContato nome={c.nome} foto={c.foto} lado={46} ampliar={verContato} />
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography noWrap component="h2" sx={{ fontWeight: 700, fontSize: 17, lineHeight: 1.3 }}>{c.nome}</Typography>
          <Stack direction="row" sx={{ alignItems: 'center', gap: 1, fontSize: 13, color: 'text.secondary', whiteSpace: 'nowrap', overflow: 'hidden' }}>
            <Box component="span" title={`Conversa pelo número ${c.numero}`} sx={{ px: 1, borderRadius: 9, bgcolor: COR.principal, color: '#fff', fontSize: 12, fontWeight: 700, lineHeight: '20px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.numero}</Box>
            {c.telefone && <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>{c.telefone}</Box>}
            {c.responsavel ? <Stack component="span" direction="row" sx={{ alignItems: 'center', gap: 0.5, minWidth: 0 }}><AvatarEquipe nome={c.responsavel.nome} id={c.responsavel.id} tamanho={20} />{minha ? 'Com você' : `Com ${c.responsavel.nome.split(' ')[0]}`}</Stack> : <Box component="span" sx={{ px: 1, borderRadius: 9, bgcolor: '#fdeccb', color: '#7a4b00', fontWeight: 600 }}>Sem responsável</Box>}
          </Stack>
        </Box>
        <IconButton aria-label="Mais ações" aria-haspopup="menu" aria-expanded={!!menu} onClick={e => setMenu(e.currentTarget)}><MoreVert /></IconButton>
        <Tooltip title={comFicha ? 'Esconder os dados' : 'Dados do contato'} arrow><IconButton onClick={verFicha} aria-label="Dados do contato" aria-pressed={comFicha} color={comFicha ? 'secondary' : 'default'} sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>{comFicha ? <ViewSidebar /> : <ViewSidebarOutlined />}</IconButton></Tooltip>
      </Stack>
      <Menu open={!!menu} anchorEl={menu} onClose={() => setMenu(null)} slotProps={{ paper: { sx: { borderRadius: 1.4 } } }}>
        <MenuItem onClick={() => { setMenu(null); verFicha(); }} sx={{ display: { sm: 'none' } }}><ListItemIcon><ViewSidebarOutlined fontSize="small" /></ListItemIcon>Dados do contato</MenuItem>
        {c.ficha && <MenuItem component="a" href={`/painel/clientes/${c.ficha.id}`}><ListItemIcon><Person fontSize="small" /></ListItemIcon>Abrir a ficha da cliente</MenuItem>}
        {c.telefone && <MenuItem onClick={() => { void navigator.clipboard?.writeText(c.telefone!); setMenu(null); }}><ListItemIcon><ContentCopy fontSize="small" /></ListItemIcon>Copiar telefone</MenuItem>}
        {c.telefoneLink && <MenuItem component="a" href={linkWhatsApp(c.telefoneLink, '')} target="_blank" rel="noopener" data-fora onClick={() => setMenu(null)}><ListItemIcon><WhatsApp fontSize="small" /></ListItemIcon>Abrir no WhatsApp<OpenInNew sx={{ fontSize: 14, ml: 1, color: 'text.secondary' }} /></MenuItem>}
      </Menu>
      {c.tipoContato === 'contato' && (c.mensagens.length > 0 || !c.responsavel) && (
        <Stack direction="row" useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, px: { xs: 1, md: 2 }, py: 0.9, flexShrink: 0, bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider' }}>
          {c.mensagens.length > 0 && <BotoesStatus status={c.status} mudar={mudarStatus} />}
          {!c.responsavel && usuario.permissoes.carteira && <Button variant="contained" onClick={assumir} sx={{ borderRadius: 99, flexShrink: 0, bgcolor: COR.principal, color: '#fff', '&:hover': { bgcolor: COR.escura } }}>Assumir</Button>}
        </Stack>
      )}
      {erro && <Alert severity="error" onClose={() => setErro(null)} sx={{ borderRadius: 0 }}>{erro}</Alert>}
      <Box sx={{ ...FUNDO, flex: 1, minHeight: 0, position: 'relative' }}>
        <Box ref={rolagem} tabIndex={0} role="region" aria-label="Conversa" onScroll={aoRolar}
          sx={{ position: 'absolute', inset: 0, overflowY: 'auto', overscrollBehavior: 'contain', px: { xs: 1.5, md: 3 }, py: 1.5, '&:focus-visible': { outline: 2, outlineColor: 'secondary.main', outlineOffset: -2 } }}>
          {(antigas ? antigas.tem : c.temAntigas) && <Box sx={{ textAlign: 'center', mb: 1 }}><Button size="small" onClick={verAntigas} sx={{ bgcolor: 'background.paper', px: 2, borderRadius: 9 }}>Ver mensagens anteriores</Button></Box>}
          <Stack ref={conteudo} component="ul" role="log" aria-label="Mensagens" sx={{ m: 0, p: 0, listStyle: 'none', maxWidth: 980, mx: 'auto', pb: 1 }}>
            {dias.map(({ dia, lista }) => (
              <Stack key={dia} component="li">
                <Box sx={{ position: 'sticky', top: 0, zIndex: 1, alignSelf: 'center', my: 1.25, px: 1.75, py: 0.5, borderRadius: 9, bgcolor: 'background.paper', boxShadow: '0 2px 6px -2px rgba(58,46,39,.25)', fontSize: 12.5, fontWeight: 600, color: 'text.secondary', '&::first-letter': { textTransform: 'uppercase' } }}>{rotuloDia(lista[0].horarioEm)}</Box>
                {lista.map((m, i) => {
                  const marco = m.id === novas.desde;
                  const antes = lista[i - 1];
                  return (
                    <Fragment key={m.id}>
                      {marco && <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, my: 1, color: COR.escura, fontSize: 13, fontWeight: 700, '&::before, &::after': { content: '""', flex: 1, height: '1px', bgcolor: COR.principal, opacity: 0.5 } }}>{novas.quantas === 1 ? '1 mensagem nova' : `${novas.quantas} mensagens novas`}</Stack>}
                      <Balao m={m} primeira={marco || antes?.direcao !== m.direcao || antes?.autor !== m.autor} responder={setRespondendo} tentar={tentar} ampliar={url => verFotos(imagens, imagens.findIndex(x => x.url === url))} />
                    </Fragment>
                  );
                })}
              </Stack>
            ))}
          </Stack>
        </Box>
        {longe && <Badge badgeContent={abaixo} color="whatsapp" sx={{ position: 'absolute', right: 18, bottom: 16, zIndex: 2 }}><Fab size="small" onClick={irAoFim} aria-label="Ir para a última mensagem" sx={{ bgcolor: 'background.paper', boxShadow: '0 2px 6px rgba(58,46,39,.3)', '&:hover': { bgcolor: 'background.paper' } }}><KeyboardArrowDown /></Fab></Badge>}
      </Box>
      <Escrever conversa={c} respostas={respostas} variaveis={{ nome: c.clienteId ? c.nome.split(' ')[0] : undefined, vendedora: usuario.nome.split(' ')[0], loja }} rascunho={rascunhos.get(c.id) ?? { texto: '', nota: false }} guardar={r => { rascunhos.set(c.id, r); }} inserir={inserir} solto={solto}
        respondendo={respondendo} pararDeResponder={() => setRespondendo(null)} enviou={() => { noFim.current = true; void atualizar(); }} />
      {arrastando && <Stack sx={{ position: 'absolute', inset: 12, zIndex: 5, alignItems: 'center', justifyContent: 'center', gap: 1, borderRadius: 1.6, border: '2px dashed', borderColor: COR.principal, bgcolor: 'rgba(255,253,249,.94)', color: COR.escura, fontWeight: 700, pointerEvents: 'none' }}><FileDownloadOutlined sx={{ fontSize: 44 }} />Solte a foto ou o documento aqui</Stack>}
    </Stack>
  );
}
