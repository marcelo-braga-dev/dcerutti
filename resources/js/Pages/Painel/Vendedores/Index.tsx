import { Head } from '@inertiajs/react';
import { Box, Button, Card, LinearProgress, Link, Stack, Typography } from '@mui/material';
import { ChevronRight, GroupsOutlined, PaidOutlined, ReceiptLongOutlined, WarningAmberRounded, WhatsApp } from '@mui/icons-material';

import PainelLayout from '@/Layouts/PainelLayout';
import { AvatarEquipe, BotaoNovo, CabecalhoPagina, Etiqueta, Vazio } from '@/Components/ui/Basicos';
import { formatarDataHora } from '@/lib/datas';
import { brl } from '@/lib/dinheiro';
import { tempoDesde } from '@/lib/atividade';
import { formatarTelefone } from '@/lib/telefone';
import { corDaMeta } from '@/lib/metas';
import { rotuloPapel, temCarteira } from '@/lib/papeis';
import { plural } from '@/lib/pedido';

type Vendedor = { id: string; nome: string; email: string; papel: 'vendedor' | 'gerente' | 'gestor'; ativo: boolean; clientes: number; online: boolean; ultimoAcessoEm: string | null; ultimoLoginEm: string | null; numero: { apelido: string; telefone: string } | null; meta: number; vendido: number };

const mesAtual = () => new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'America/Sao_Paulo' }).format(new Date());

/** Pessoas da equipe (só o gestor): o resumo do mês e uma linha por pessoa, separadas entre quem atende, gestores e inativos. */
export default function Vendedores({ vendedores }: { vendedores: Vendedor[] }) {
  const ativos = vendedores.filter(v => v.ativo);
  const atendem = ativos.filter(v => temCarteira(v.papel));
  const grupos = [
    { titulo: 'Vendas e atendimento', pessoas: atendem },
    { titulo: 'Gestão', pessoas: ativos.filter(v => !temCarteira(v.papel)) },
    { titulo: 'Inativos', pessoas: vendedores.filter(v => !v.ativo) },
  ].filter(g => g.pessoas.length);
  return (
    <PainelLayout>
      <Head title="Pessoas da equipe" />
      <CabecalhoPagina sobre="Equipe" titulo="Pessoas da equipe" acoes={<BotaoNovo href="/painel/vendedores/novo">Nova pessoa</BotaoNovo>}>Vendedores, gerentes e gestores. Abra o perfil para mudar a função, a meta ou os dados.</CabecalhoPagina>
      {vendedores.length === 0 ? <Vazio>Ninguém cadastrado.</Vazio> : <>
        {atendem.length > 0 && <Resumo pessoas={atendem} online={ativos.filter(v => v.online).length} />}
        <Stack spacing={4}>
          {grupos.map(g => (
            <Box component="section" key={g.titulo} aria-label={g.titulo}>
              <Typography component="h2" variant="h6" sx={{ fontSize: 17, mb: 1.25 }}>{g.titulo} <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>{g.pessoas.length}</Box></Typography>
              <Stack spacing={1.5}>{g.pessoas.map(v => <CartaoPessoa key={v.id} v={v} />)}</Stack>
            </Box>
          ))}
        </Stack>
      </>}
    </PainelLayout>
  );
}

function Resumo({ pessoas, online }: { pessoas: Vendedor[]; online: number }) {
  const meta = pessoas.reduce((t, v) => t + v.meta, 0);
  // Contra a meta só conta quem tem meta: as vendas dos outros inflariam o percentual.
  const contraMeta = pessoas.filter(v => v.meta).reduce((t, v) => t + v.vendido, 0);
  const semNumero = pessoas.filter(v => !v.numero).length;
  const item = (rotulo: string, valor: string, detalhe: string, alerta = false) => (
    <Box sx={{ px: 3, py: 2.25, minWidth: 0 }}>
      <Typography variant="body2" color="text.secondary">{rotulo}</Typography>
      <Typography sx={{ fontSize: 24, fontWeight: 700, lineHeight: 1.3, fontVariantNumeric: 'tabular-nums' }}>{valor}</Typography>
      <Typography variant="body2" sx={{ color: alerta ? 'error.main' : 'text.secondary' }}>{detalhe}</Typography>
    </Box>
  );
  return (
    <Card variant="outlined" sx={{ mb: 4, display: 'grid', gridTemplateColumns: { sm: 'repeat(3, 1fr)' }, '& > * + *': { borderStyle: 'solid', borderColor: 'divider', borderWidth: { xs: '1px 0 0', sm: '0 0 0 1px' } } }}>
      {item(`Vendido em ${mesAtual()}`, brl(pessoas.reduce((t, v) => t + v.vendido, 0)), meta ? `${Math.round((contraMeta / meta) * 100)}% da meta de ${brl(meta)}` : 'Ninguém tem meta neste mês')}
      {item('Clientes nas carteiras', pessoas.reduce((t, v) => t + v.clientes, 0).toLocaleString('pt-BR'), `Divididos entre ${plural(pessoas.length, 'pessoa', 'pessoas')}`)}
      {item('Online agora', String(online), semNumero ? `${plural(semNumero, 'pessoa', 'pessoas')} sem número de WhatsApp` : 'Todos com número de WhatsApp', semNumero > 0)}
    </Card>
  );
}

function CartaoPessoa({ v }: { v: Vendedor }) {
  const atende = temCarteira(v.papel);
  const perfil = `/painel/vendedores/${v.id}`;
  return (
    <Card variant="outlined" sx={{ bgcolor: v.ativo ? undefined : 'transparent' }}>
      <Box sx={{ px: { xs: 2, sm: 3 }, py: 2.25, display: 'grid', alignItems: 'center', columnGap: { xs: 1.5, md: 4 }, rowGap: 2, gridTemplateColumns: { xs: 'minmax(0, 1fr) auto', md: atende && v.ativo ? 'minmax(0, 1.15fr) minmax(0, 1fr) auto' : 'minmax(0, 1fr) auto' } }}>
        <Stack direction="row" sx={{ gap: 2, alignItems: 'center', minWidth: 0 }}>
          <Box sx={{ position: 'relative', flexShrink: 0 }}>
            <AvatarEquipe nome={v.nome} id={v.id} tamanho={52} sx={v.ativo ? undefined : { filter: 'grayscale(1)', opacity: 0.7 }} />
            {v.online && <Box aria-hidden sx={{ position: 'absolute', right: 0, bottom: 0, width: 14, height: 14, borderRadius: '50%', bgcolor: 'success.main', border: '2px solid', borderColor: 'background.paper' }} />}
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
              <Link href={perfil} sx={{ fontWeight: 700, fontSize: 17, color: 'text.primary', overflowWrap: 'anywhere' }}>{v.nome}</Link>
              <Etiqueta cor={v.papel === 'vendedor' ? 'cinza' : 'oliva'}>{rotuloPapel(v.papel)}</Etiqueta>
            </Stack>
            <Typography variant="body2" color="text.secondary" noWrap title={v.email}>{v.email}</Typography>
            {v.online ? <Typography variant="body2" sx={{ color: 'success.main', fontWeight: 600 }}>Online agora</Typography>
              : <Typography variant="body2" color="text.secondary" title={v.ultimoAcessoEm ? formatarDataHora(v.ultimoAcessoEm) : undefined}>{v.ultimoAcessoEm ? `Último acesso ${tempoDesde(v.ultimoAcessoEm)}` : 'Ainda não acessou'}</Typography>}
          </Box>
        </Stack>
        {atende && v.ativo && <Meta v={v} perfil={perfil} />}
        <Button variant="outlined" href={perfil} endIcon={<ChevronRight />} aria-label={`Abrir o perfil de ${v.nome}`} sx={{ gridRow: 1, gridColumn: -2 }}>Perfil</Button>
      </Box>
      {atende && (
        <Stack direction="row" sx={{ px: { xs: 1, sm: 2 }, py: 0.75, borderTop: 1, borderColor: 'divider', flexWrap: 'wrap', alignItems: 'center', columnGap: 0.5 }}>
          <Button size="small" href={`/painel/clientes?vendedor=${v.id}`} startIcon={<GroupsOutlined />}>{plural(v.clientes, 'cliente', 'clientes')}</Button>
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

function Meta({ v, perfil }: { v: Vendedor; perfil: string }) {
  const pct = v.meta ? (v.vendido / v.meta) * 100 : 0;
  return (
    <Box sx={{ minWidth: 0, gridColumn: { xs: '1 / -1', md: 'auto' } }}>
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', gap: 1.5 }}>
        <Typography component="span" sx={{ fontWeight: 700, fontSize: 17, fontVariantNumeric: 'tabular-nums' }}>{brl(v.vendido)}</Typography>
        {v.meta ? <Typography component="span" sx={{ fontWeight: 700, color: corDaMeta(pct) }}>{Math.round(pct)}%</Typography> : <Link href={`${perfil}?aba=metas`} variant="body2">Definir meta</Link>}
      </Stack>
      {v.meta > 0 && <LinearProgress variant="determinate" value={Math.min(100, pct)} aria-label={`Meta de ${v.nome}`} sx={{ my: 0.75, height: 8, borderRadius: 4, bgcolor: 'marca.bege', '& .MuiLinearProgress-bar': { bgcolor: corDaMeta(pct), borderRadius: 4 } }} />}
      <Typography variant="body2" color="text.secondary">{v.meta ? `Meta de ${mesAtual()}: ${brl(v.meta)}` : `Vendido em ${mesAtual()}, sem meta`}</Typography>
    </Box>
  );
}
