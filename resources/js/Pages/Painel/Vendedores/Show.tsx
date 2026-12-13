import type { ReactNode } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { Alert, Box, Button, Card, LinearProgress, Link, Stack, Tab, Tabs, Typography } from '@mui/material';
import { ArrowBack, ChevronRight, GroupsOutlined, MailOutlined, PaidOutlined, PhoneOutlined, ReceiptLongOutlined, ScheduleOutlined, WarningAmberRounded, WhatsApp } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { AvatarEquipe, Etiqueta, EtiquetaTipo } from '@/Components/ui/Basicos';
import { AcessoDaPessoa } from '@/Components/painel/vendedor/AcessoDaPessoa';
import { MetasDaPessoa } from '@/Components/painel/vendedor/MetasDaPessoa';
import type { PessoaDaEquipe } from '@/Components/painel/vendedor/tipos';
import { formatarData, formatarDataHora, nomeDoMes } from '@/lib/datas';
import { brl } from '@/lib/dinheiro';
import { tempoDesde } from '@/lib/atividade';
import { plural } from '@/lib/pedido';
import { formatarTelefone } from '@/lib/telefone';
import { ACOES, type Acao } from '@/lib/equipe';
import { corDaMeta } from '@/lib/metas';
import { rotuloPapel, temCarteira } from '@/lib/papeis';

type Perfil = {
  vendidoMes: number; vendasMes: number; clientes: number; comAcesso: number; compraram: number; nuncaCompraram: number; paradas: number; nAbertos: number;
  melhores: { id: string; nome: string; total: number; ultima: string | null }[];
  abertos: { id: string; codigo: string; tipo: 'compra' | 'condicional'; nomeCliente: string; clienteId: string; total: number; criadoEm: string }[];
  recentes: { id: string; valor: number; data: string; observacao: string | null; cliente: { id: string; nome: string } | null; pedido: { id: string; codigo: string } | null }[];
};
type AcaoFeita = { id: string; tipo: Acao; descricao: string | null; clienteId: string | null; criadoEm: string };
type Props = {
  vendedor: PessoaDaEquipe; meta: number | null; mes: string; outros: { id: string; nome: string }[]; euMesmo: boolean;
  funcoes: { descricao: string; em: string }[]; perfil: Perfil; acoes: AcaoFeita[];
};
type Aba = 'geral' | 'metas' | 'acesso';

/** Perfil de quem é da equipe (só o gestor): identificação no alto e três abas (visão geral, metas e dados/acesso), guardadas em `?aba=`. */
export default function PerfilVendedor({ vendedor: v, meta, mes, outros, euMesmo, funcoes, perfil, acoes }: Props) {
  const { props: { flash }, url } = usePage();
  const atende = temCarteira(v.papel);
  const pedida = new URLSearchParams(url.split('?')[1] ?? '').get('aba');
  const aba: Aba = pedida === 'acesso' || (pedida === 'metas' && atende) ? pedida : 'geral';
  const endereco = `/painel/vendedores/${v.id}`;
  const abrir = (nova: Aba) => router.get(endereco, nova === 'geral' ? {} : { aba: nova }, { preserveScroll: true, preserveState: true, replace: true });
  return (
    <PainelLayout titulo={v.nome}>
      <Head title={v.nome} />
      <Link href="/painel/vendedores" variant="body2" color="text.secondary" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, mb: 1.5 }}><ArrowBack fontSize="small" />Pessoas da equipe</Link>
      <Identificacao v={v} atende={atende} />
      <Tabs value={aba} onChange={(_, nova: Aba) => abrir(nova)} sx={{ mt: 2, mb: 3, borderBottom: 1, borderColor: 'divider', '& .MuiTab-root': { px: { xs: 1.5, sm: 2 } } }}>
        <Tab value="geral" label="Visão geral" />
        {atende && <Tab value="metas" label="Metas" />}
        <Tab value="acesso" label="Dados e acesso" />
      </Tabs>
      {flash.sucesso && <Alert severity="success" sx={{ mb: 2 }}>{flash.sucesso}</Alert>}
      {!v.ativo && aba !== 'acesso' && (
        <Alert severity="warning" variant="outlined" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={() => abrir('acesso')}>Ver acesso</Button>}>Esta pessoa está inativa e não entra no painel.</Alert>
      )}
      {aba === 'geral' && <VisaoGeral v={v} atende={atende} meta={meta ?? 0} mes={mes} p={perfil} acoes={acoes} verMetas={() => abrir('metas')} />}
      {aba === 'metas' && <MetasDaPessoa pessoa={v} meta={meta ?? 0} vendido={perfil.vendidoMes} mes={mes} />}
      {aba === 'acesso' && <AcessoDaPessoa pessoa={v} outros={outros} euMesmo={euMesmo} funcoes={funcoes} />}
    </PainelLayout>
  );
}

function Identificacao({ v, atende }: { v: PessoaDaEquipe; atende: boolean }) {
  const dado = (icone: ReactNode, texto: ReactNode, titulo?: string) => (
    <Stack direction="row" title={titulo} sx={{ gap: 0.75, alignItems: 'center', minWidth: 0, color: 'text.secondary', fontSize: 14, '& svg': { fontSize: 18, flexShrink: 0 } }}>{icone}<Box component="span" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{texto}</Box></Stack>
  );
  return (
    <Card variant="outlined">
      <Stack direction="row" sx={{ px: { xs: 2, sm: 3 }, py: { xs: 2, sm: 3 }, gap: { xs: 2, sm: 2.5 }, alignItems: { xs: 'flex-start', sm: 'center' } }}>
        <Box sx={{ position: 'relative', flexShrink: 0 }}>
          <AvatarEquipe nome={v.nome} id={v.id} tamanho={76} sx={{ width: { xs: 56, sm: 76 }, height: { xs: 56, sm: 76 }, ...(v.ativo ? {} : { filter: 'grayscale(1)', opacity: 0.7 }) }} />
          {v.online && <Box aria-hidden sx={{ position: 'absolute', right: 2, bottom: 2, width: 16, height: 16, borderRadius: '50%', bgcolor: 'success.main', border: '2px solid', borderColor: 'background.paper' }} />}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Stack direction="row" sx={{ columnGap: 1.25, rowGap: 0.5, alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
            <Typography variant="h4" component="h1" sx={{ fontSize: { xs: 22, sm: 28 }, overflowWrap: 'anywhere' }}>{v.nome}</Typography>
            <Etiqueta cor={v.papel === 'vendedor' ? 'cinza' : 'oliva'}>{rotuloPapel(v.papel)}</Etiqueta>
            {!v.ativo && <Etiqueta cor="vermelho">Inativo</Etiqueta>}
          </Stack>
          <Stack direction="row" sx={{ columnGap: 2.5, rowGap: 0.5, flexWrap: 'wrap' }}>
            {dado(<ScheduleOutlined />, v.online ? <Box component="span" sx={{ color: 'success.main', fontWeight: 600 }}>Online agora</Box> : v.ultimoAcessoEm ? `Último acesso ${tempoDesde(v.ultimoAcessoEm)}` : 'Ainda não acessou', v.ultimoLoginEm ? `Último login em ${formatarDataHora(v.ultimoLoginEm)}` : undefined)}
            {dado(<MailOutlined />, v.email)}
            {v.telefone && dado(<PhoneOutlined />, formatarTelefone(v.telefone), 'Telefone de contato')}
          </Stack>
        </Box>
      </Stack>
      {atende && (
        <Stack direction="row" sx={{ px: { xs: 1, sm: 2 }, py: 0.75, borderTop: 1, borderColor: 'divider', flexWrap: 'wrap', alignItems: 'center', columnGap: 0.5 }}>
          <Button size="small" href={`/painel/clientes?vendedor=${v.id}`} startIcon={<GroupsOutlined />}>Clientes</Button>
          <Button size="small" href={`/painel/pedidos?vendedor=${v.id}`} startIcon={<ReceiptLongOutlined />}>Pedidos</Button>
          <Button size="small" href={`/painel/vendas?vendedor=${v.id}`} startIcon={<PaidOutlined />}>Vendas</Button>
          {v.ativo && (
            <Button size="small" href="/painel/numeros" startIcon={v.numero ? <WhatsApp /> : <WarningAmberRounded />} color={v.numero ? 'inherit' : 'error'} sx={{ ml: { sm: 'auto' } }}>
              {v.numero ? `${v.numero.apelido} · ${formatarTelefone(v.numero.telefone)}` : 'Ligar um número de WhatsApp'}
            </Button>
          )}
        </Stack>
      )}
    </Card>
  );
}

function VisaoGeral({ v, atende, meta, mes, p, acoes, verMetas }: { v: PessoaDaEquipe; atende: boolean; meta: number; mes: string; p: Perfil; acoes: AcaoFeita[]; verMetas: () => void }) {
  const primeiro = v.nome.split(' ')[0];
  const clientes = `/painel/clientes?vendedor=${v.id}`;
  // Quem virou gestor não tem carteira, mas o que vendeu antes continua aparecendo.
  const principal = atende || p.abertos.length > 0 || p.recentes.length > 0;
  return (
    <Stack spacing={3}>
      {atende && <Numeros v={v} meta={meta} mes={mes} p={p} verMetas={verMetas} />}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: principal ? 'minmax(0, 1.5fr) minmax(0, 1fr)' : 'minmax(0, 1fr)' }, gap: 3, alignItems: 'start' }}>
        {principal && (
          <Stack spacing={3}>
            <Bloco titulo="Pedidos em aberto" link={{ href: `/painel/pedidos?vendedor=${v.id}`, texto: 'Ver pedidos' }} vazio={p.abertos.length === 0 && 'Nenhum pedido em aberto.'}>
              {p.abertos.map(o => (
                <Linha key={o.id} valor={brl(o.total)} detalhe={<><Link href={`/painel/pedidos/${o.id}`} color="inherit">{o.codigo}</Link> · {formatarData(o.criadoEm)}</>}>
                  <Link href={`/painel/clientes/${o.clienteId}`} color="text.primary" sx={{ fontWeight: 600 }}>{o.nomeCliente}</Link> <EtiquetaTipo tipo={o.tipo} />
                </Linha>
              ))}
            </Bloco>
            <Bloco titulo="Vendas recentes" link={{ href: `/painel/vendas?vendedor=${v.id}`, texto: 'Ver vendas' }} vazio={p.recentes.length === 0 && 'Nenhuma venda ainda.'}>
              {p.recentes.map(x => (
                <Linha key={x.id} valor={brl(x.valor)} detalhe={<>{x.pedido && <><Link href={`/painel/pedidos/${x.pedido.id}`} color="inherit">{x.pedido.codigo}</Link> · </>}{formatarData(x.data)}{!x.pedido && x.observacao && ` · ${x.observacao}`}</>}>
                  {x.cliente ? <Link href={`/painel/clientes/${x.cliente.id}`} color="text.primary" sx={{ fontWeight: 600 }}>{x.cliente.nome}</Link> : <Box component="span" sx={{ fontWeight: 600 }}>Sem cliente</Box>}
                </Linha>
              ))}
            </Bloco>
            {atende && (
              <Bloco titulo="Melhores clientes" link={{ href: `${clientes}&ordem=total`, texto: 'Ver por total' }} vazio={p.melhores.length === 0 && `Nenhum cliente de ${primeiro} comprou ainda.`}>
                {p.melhores.map(c => (
                  <Linha key={c.id} valor={brl(c.total)} detalhe={c.ultima && `Última compra em ${formatarData(c.ultima)}`}>
                    <Link href={`/painel/clientes/${c.id}`} color="text.primary" sx={{ fontWeight: 600 }}>{c.nome}</Link>
                  </Linha>
                ))}
              </Bloco>
            )}
          </Stack>
        )}
        <Stack spacing={3}>
          {atende && (
            <Bloco titulo="Clientes para chamar">
              <Atalho href={`${clientes}&compra=nunca`} texto="Nunca compraram" n={p.nuncaCompraram} />
              <Atalho href={`${clientes}&compra=parada`} texto="Sem comprar há 90 dias" n={p.paradas} />
              <Atalho href={`${clientes}&sacola=1`} texto="Com sacola aberta" />
            </Bloco>
          )}
          <Bloco titulo="Últimas ações" link={{ href: `/painel/equipe?pessoa=${v.id}#historico`, texto: 'Ver histórico' }} vazio={acoes.length === 0 && 'Nenhuma ação registrada ainda.'}>
            {acoes.slice(0, 8).map(a => (
              <Stack key={a.id} direction="row" sx={{ px: { xs: 2, sm: 3 }, py: 1.25, justifyContent: 'space-between', gap: 2 }}>
                <Box sx={{ minWidth: 0, fontSize: 14, overflowWrap: 'anywhere' }}>
                  <Box sx={{ fontWeight: 600 }}>{ACOES[a.tipo]?.rotulo ?? a.tipo}</Box>
                  {a.descricao && <Box sx={{ color: 'text.secondary' }}>{a.clienteId ? <Link href={`/painel/clientes/${a.clienteId}`} color="inherit">{a.descricao}</Link> : a.descricao}</Box>}
                </Box>
                <Typography variant="body2" color="text.secondary" title={formatarDataHora(a.criadoEm)} sx={{ whiteSpace: 'nowrap' }}>{tempoDesde(a.criadoEm)}</Typography>
              </Stack>
            ))}
          </Bloco>
        </Stack>
      </Box>
    </Stack>
  );
}

function Numeros({ v, meta, mes, p, verMetas }: { v: PessoaDaEquipe; meta: number; mes: string; p: Perfil; verMetas: () => void }) {
  const pct = meta ? (p.vendidoMes / meta) * 100 : 0;
  const item = (rotulo: string, valor: string, detalhe: string) => (
    <Box sx={{ px: { xs: 2, sm: 3 }, py: 2.25, minWidth: 0 }}>
      <Typography variant="body2" color="text.secondary">{rotulo}</Typography>
      <Typography sx={{ fontSize: 24, fontWeight: 700, lineHeight: 1.3, fontVariantNumeric: 'tabular-nums' }}>{valor}</Typography>
      <Typography variant="body2" color="text.secondary">{detalhe}</Typography>
    </Box>
  );
  return (
    <Card variant="outlined">
      <Box sx={{ px: { xs: 2, sm: 3 }, py: 2.5 }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'flex-end', gap: 2 }}>
          <Box>
            <Typography variant="body2" color="text.secondary">Vendido em {nomeDoMes(mes).split(' ')[0].toLowerCase()}</Typography>
            <Typography sx={{ fontSize: { xs: 28, sm: 34 }, fontWeight: 700, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums' }}>{brl(p.vendidoMes)}</Typography>
          </Box>
          {meta > 0 ? <Typography sx={{ fontSize: 22, fontWeight: 700, color: corDaMeta(pct) }}>{Math.round(pct)}%</Typography> : v.ativo && <Button variant="outlined" onClick={verMetas}>Definir meta</Button>}
        </Stack>
        {meta > 0 && <>
          <LinearProgress variant="determinate" value={Math.min(100, pct)} aria-label="Meta do mês" sx={{ my: 1.25, height: 10, borderRadius: 5, bgcolor: 'marca.bege', '& .MuiLinearProgress-bar': { bgcolor: corDaMeta(pct), borderRadius: 5 } }} />
          <Stack direction="row" sx={{ justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 2, fontSize: 14, color: 'text.secondary' }}>
            <span>Meta de {brl(meta)}</span>
            <span>{p.vendidoMes >= meta ? p.vendidoMes > meta ? `Meta batida, ${brl(p.vendidoMes - meta)} a mais` : 'Meta batida' : `Faltam ${brl(meta - p.vendidoMes)}`}</span>
          </Stack>
        </>}
      </Box>
      <Box sx={{ borderTop: 1, borderColor: 'divider', display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
        {item('Vendas no mês', String(p.vendasMes), 'Registradas')}
        {item('Valor médio', brl(p.vendasMes ? p.vendidoMes / p.vendasMes : 0), 'Por venda no mês')}
        {item('Pedidos em aberto', String(p.nAbertos), 'Para confirmar')}
        {item('Clientes', String(p.clientes), `${p.compraram} já ${p.compraram === 1 ? 'comprou' : 'compraram'}`)}
      </Box>
    </Card>
  );
}

function Bloco({ titulo, link, vazio, children }: { titulo: string; link?: { href: string; texto: string }; vazio?: string | false; children: ReactNode }) {
  return (
    <Card variant="outlined" component="section" aria-label={titulo}>
      <Stack direction="row" sx={{ px: { xs: 2, sm: 3 }, py: 1.75, justifyContent: 'space-between', alignItems: 'baseline', gap: 2, borderBottom: 1, borderColor: 'divider' }}>
        <Typography component="h2" variant="h6" sx={{ fontSize: 17 }}>{titulo}</Typography>
        {link && <Link href={link.href} variant="body2" sx={{ whiteSpace: 'nowrap' }}>{link.texto}</Link>}
      </Stack>
      {vazio ? <Typography variant="body2" color="text.secondary" sx={{ px: { xs: 2, sm: 3 }, py: 2.5 }}>{vazio}</Typography>
        : <Box sx={{ '& > * + *': { borderTop: '1px solid', borderColor: 'divider' } }}>{children}</Box>}
    </Card>
  );
}

function Linha({ valor, detalhe, children }: { valor: string; detalhe: ReactNode; children: ReactNode }) {
  return (
    <Stack direction="row" sx={{ px: { xs: 2, sm: 3 }, py: 1.5, justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
      <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{children}<Typography variant="body2" color="text.secondary">{detalhe}</Typography></Box>
      <Box sx={{ fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{valor}</Box>
    </Stack>
  );
}

function Atalho({ href, texto, n }: { href: string; texto: string; n?: number }) {
  return (
    <Link href={href} color="text.primary" underline="none" aria-label={n === undefined ? texto : `${texto}: ${plural(n, 'cliente', 'clientes')}`} sx={{ px: { xs: 2, sm: 3 }, py: 1.5, display: 'flex', alignItems: 'center', gap: 1, fontSize: 15, '&:hover': { bgcolor: 'action.hover' } }}>
      <Box component="span" sx={{ flex: 1 }}>{texto}</Box>
      {n !== undefined && <Box component="span" sx={{ fontWeight: 700 }}>{n}</Box>}
      <ChevronRight fontSize="small" sx={{ color: 'text.secondary' }} />
    </Link>
  );
}
