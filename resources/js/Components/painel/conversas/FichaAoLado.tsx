import { useEffect, useState, type ReactNode } from 'react';
import { usePage } from '@inertiajs/react';
import { Alert, Box, Button, IconButton, Link, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { Checkroom, Close, ContentCopy, OpenInNew, PlaceOutlined, ShoppingBagOutlined } from '@mui/icons-material';
import { EtiquetaStatus, Pessoa } from '@/Components/ui/Basicos';
import { brl } from '@/lib/dinheiro';
import { getJson, postJson } from '@/lib/http';
import { mensagemLinkPagamento } from '@/lib/pagamento';
import { mensagemDaSugestao, mensagemLembrete, type Situacao } from '@/lib/sugestoes';
import { confirmar } from '@/lib/confirmar';
import { COR } from '@/lib/cor-numero';
import { FotoContato } from './FotoContato';
import { EtiquetaStatusConversa } from './Status';
import { semQueda, type Aberta, type Resultado } from './tipos';

/** Bloco da ficha: título pequeno e conteúdo num cartão. */
function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <Box component="section">
      <Typography component="h3" sx={{ fontSize: 12, fontWeight: 700, color: 'text.secondary', mb: 0.75, px: 0.5 }}>{titulo}</Typography>
      <Stack sx={{ gap: 1, p: 1.5, borderRadius: 1.6, bgcolor: 'background.paper', border: 1, borderColor: 'divider', boxShadow: '0 4px 14px -10px rgba(58,46,39,.35)', fontSize: 14 }}>{children}</Stack>
    </Box>
  );
}

/** A ficha e as ações da conversa: quem é, o que já comprou, pedido novo, atendimento e troca de responsável. */
export function FichaAoLado({ conversa: c, atendimentoLigado, pagamentoOnline, mudou, escrever, fechar, ampliar }: { conversa: Aberta; atendimentoLigado: boolean; pagamentoOnline: boolean; mudou: () => void; escrever: (texto: string) => void; fechar: () => void; ampliar: () => void }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = () => { void navigator.clipboard?.writeText(c.telefone ?? '').then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 2000); }); };
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [nome, setNome] = useState(c.nome.startsWith('(') ? '' : c.nome);
  const [ocupado, setOcupado] = useState(false);
  const fazer = async (acao: string, dados: object, pronto?: string | ((r: Resultado & { para?: string | null; codigo?: string }) => string)) => {
    setOcupado(true); setErro(null); setAviso(null);
    const r = await semQueda(postJson<Resultado & { para?: string | null; codigo?: string }>(`/painel/conversas/${c.id}/${acao}`, dados));
    setOcupado(false);
    if (!r.ok) { setErro(r.erro ?? null); return; }
    if (pronto) setAviso(typeof pronto === 'string' ? pronto : pronto(r));
    mudou();
  };
  // O link de pagamento vai para o campo de escrever: a pessoa confere antes de enviar.
  const cobrar = async (pedidoId: string) => {
    setOcupado(true); setErro(null); setAviso(null);
    const r = await semQueda(postJson<Resultado & { link: string; valor: number; nomeCliente: string; nomeVendedor: string; codigo: string; pix: boolean; cartao: boolean }>(`/painel/pedidos/${pedidoId}/pagamento/link`, {}));
    setOcupado(false);
    if (r.ok) escrever(mensagemLinkPagamento({ ...r, brl })); else setErro(r.erro ?? null);
  };
  const naoCliente = async () => {
    if (await confirmar({ titulo: 'Esta pessoa não é cliente?', texto: 'A conversa vai para "Não clientes", fotos e arquivos novos não são guardados e, depois de 30 dias parada, ela é apagada do painel.', acao: 'Não é cliente' })) await fazer('contato', { tipo: 'nao_cliente' });
  };
  return (
    <Stack sx={{ height: '100%', bgcolor: 'background.default' }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', pl: 2, pr: 1, height: 68, flexShrink: 0, bgcolor: COR.principal, color: '#fff' }}>
        <Typography component="h2" sx={{ fontWeight: 700 }}>Dados do contato</Typography>
        <IconButton color="inherit" onClick={fechar} aria-label="Fechar os dados do contato"><Close /></IconButton>
      </Stack>
      <Box sx={{ overflowY: 'auto', flex: 1, overscrollBehavior: 'contain' }}>
        <Stack sx={{ alignItems: 'center', textAlign: 'center', gap: 0.5, px: 2, pb: 2.5, bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider', position: 'relative', '&::before': { content: '""', position: 'absolute', top: 0, left: 0, right: 0, height: 52, bgcolor: COR.principal } }}>
          <Box sx={{ position: 'relative', borderRadius: '50%', p: 0.5, bgcolor: 'background.paper', boxShadow: '0 8px 20px -10px rgba(58,46,39,.5)' }}><FotoContato nome={c.nome} foto={c.foto} lado={100} ampliar={ampliar} /></Box>
          <Typography sx={{ fontSize: 19, fontWeight: 700, mt: 1, lineHeight: 1.25, overflowWrap: 'anywhere' }}>{c.nome}</Typography>
          {c.telefone
            ? <Stack direction="row" sx={{ alignItems: 'center', gap: 0.25, color: 'text.secondary', fontSize: 14.5 }}>{c.telefone}<Tooltip title={copiado ? 'Copiado' : 'Copiar telefone'} arrow><IconButton size="small" aria-label="Copiar telefone" onClick={copiar}><ContentCopy sx={{ fontSize: 15 }} /></IconButton></Tooltip></Stack>
            : <Typography variant="body2" color="text.secondary">Telefone não informado pelo WhatsApp</Typography>}
          {c.ficha?.cidade && <Stack direction="row" sx={{ alignItems: 'center', gap: 0.25, color: 'text.secondary', fontSize: 14 }}><PlaceOutlined sx={{ fontSize: 16 }} />{c.ficha.cidade}</Stack>}
          <Stack direction="row" sx={{ flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 0.75, mt: 1, fontSize: 13, fontWeight: 600 }}>
            {c.tipoContato === 'contato' && c.mensagens.length > 0 && <EtiquetaStatusConversa c={c} />}
            <Box sx={{ px: 1.25, py: 0.5, borderRadius: 9, bgcolor: COR.principal, color: '#fff' }}>{c.numero}</Box>
            {c.responsavel ? <Box sx={{ pl: 0.5, pr: 1.25, py: 0.4, borderRadius: 9, bgcolor: 'rgba(109,64,42,.09)' }}><Pessoa nome={c.responsavel.nome} id={c.responsavel.id} curto /></Box> : <Box sx={{ px: 1.25, py: 0.5, borderRadius: 9, bgcolor: '#fdeccb', color: '#7a4b00' }}>Sem responsável</Box>}
          </Stack>
        </Stack>
        <Stack sx={{ gap: 2, p: 2 }}>
          {erro && <Alert severity="error">{erro}</Alert>}
          {aviso && <Alert severity="success">{aviso}</Alert>}
          {c.ficha ? (
            <>
              <Stack sx={{ gap: 1 }}>
                <Button variant="contained" color="success" size="large" startIcon={<ShoppingBagOutlined />} href={`/painel/pedidos/novo?cliente=${c.ficha.id}`}>Montar pedido</Button>
                <Button variant="outlined" startIcon={<Checkroom />} href={`/painel/condicional/nova?cliente=${c.ficha.id}`} sx={{ bgcolor: 'background.paper' }}>Sugerir peças</Button>
              </Stack>
              <Bloco titulo="Cliente">
                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}><span>Já comprou</span><Box component="strong" sx={{ fontSize: 17 }}>{brl(c.ficha.totalComprado)}</Box></Stack>
                {c.ficha.preferencias && <Box sx={{ color: 'text.secondary', whiteSpace: 'pre-wrap' }}>{c.ficha.preferencias}</Box>}
                <Button size="small" endIcon={<OpenInNew />} href={`/painel/clientes/${c.ficha.id}`} sx={{ alignSelf: 'flex-start', ml: -0.75 }}>Abrir a ficha</Button>
              </Bloco>
              {c.ficha.pedidos.length > 0 && (
                <Bloco titulo="Últimos pedidos">
                  {c.ficha.pedidos.map(p => (
                    <Stack key={p.id} direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1, '& + &': { borderTop: 1, borderColor: 'divider', pt: 1 } }}>
                      <Box sx={{ minWidth: 0 }}><Link href={`/painel/pedidos/${p.id}`} sx={{ fontWeight: 600 }}>{p.codigo}</Link><Box sx={{ color: 'text.secondary' }}>{brl(p.total)}</Box></Box>
                      <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5 }}><EtiquetaStatus status={p.status} />{pagamentoOnline && p.status === 'pendente' && p.tipo === 'compra' && <Button size="small" variant="outlined" disabled={ocupado || !!c.naoEnvia} onClick={() => cobrar(p.id)}>Cobrar</Button>}</Stack>
                    </Stack>
                  ))}
                </Bloco>
              )}
              {!c.naoEnvia && <Ofertas conversaId={c.id} nome={c.ficha.nome} escrever={escrever} />}
            </>
          ) : c.clienteId ? <Typography variant="body2" color="text.secondary">A ficha desta cliente é de outra carteira.</Typography> : null}
          {atendimentoLigado && c.tipoContato === 'contato' && (
            <Bloco titulo="Atendimento">
              {c.atendimento ? <Button variant="outlined" href={`/painel/atendimento/${c.atendimento.id}`}>Abrir {c.atendimento.codigo}</Button> : (
                <>
                  {!c.clienteId && <TextField size="small" label="Nome da cliente" value={nome} onChange={e => setNome(e.target.value)} slotProps={{ htmlInput: { maxLength: 120 } }} sx={{ mt: 0.5 }} />}
                  <Button variant="outlined" disabled={ocupado || (!c.clienteId && nome.trim().length < 2)} onClick={() => fazer('atendimento', { nome }, r => (r.para ? `Esta cliente é de ${r.para}: o atendimento ${r.codigo} foi para lá.` : `Atendimento ${r.codigo} aberto.`))}>{c.clienteId ? 'Abrir atendimento' : 'Cadastrar e abrir atendimento'}</Button>
                </>
              )}
            </Bloco>
          )}
          {c.equipe && c.equipe.length > 0 && (
            <Bloco titulo="Responsável">
              <TextField select size="small" label="Passar a conversa para" value="" disabled={ocupado} onChange={e => { if (e.target.value) void fazer('passar', { para: e.target.value }, 'Conversa passada.'); }} slotProps={{ select: { native: true }, inputLabel: { shrink: true } }} helperText="Só quem atende por este número. A carteira da cliente não muda." sx={{ mt: 0.5 }}>
                <option value="">Escolha…</option>
                {c.equipe.filter(p => p.id !== c.responsavel?.id).map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </TextField>
            </Bloco>
          )}
          {!c.clienteId && (c.tipoContato === 'contato' ? <Button size="small" color="inherit" disabled={ocupado} onClick={naoCliente} sx={{ alignSelf: 'center', color: 'text.secondary' }}>Não é cliente</Button>
            : <Button size="small" disabled={ocupado} onClick={() => fazer('contato', { tipo: 'contato' })} sx={{ alignSelf: 'center' }}>Voltar para as conversas</Button>)}
        </Stack>
      </Box>
    </Stack>
  );
}

type Condicional = { id: string; codigo: string; titulo: string; situacao: Situacao; mensagem: string | null; link: string; pecas: number | null; validaAte: string; enviadaEm: string | null; cupomCodigo: string | null };
type Cupom = { codigo: string; regra: string; naSacola: boolean };

/** Condicionais abertos e cupons desta cliente: um toque põe o texto pronto no campo de escrever. */
function Ofertas({ conversaId, nome, escrever }: { conversaId: number; nome: string; escrever: (texto: string) => void }) {
  const { usuario, identidade } = usePage().props;
  const [o, setO] = useState<{ condicionais: Condicional[]; cupons: Cupom[] } | null>(null);
  useEffect(() => { getJson<{ ok: boolean; condicionais: Condicional[]; cupons: Cupom[] }>(`/painel/conversas/${conversaId}/ofertas`).then(r => { if (r.ok) setO(r); }).catch(() => {}); }, [conversaId]);
  if (!o) return null;
  const eu = usuario?.nome ?? '';
  const condicional = (s: Condicional) => {
    const comum = { nomeCliente: nome, nomeVendedor: eu, link: s.link, validaAte: new Date(s.validaAte), temOferta: false };
    escrever(s.enviadaEm ? mensagemLembrete({ ...comum, situacao: s.situacao }) : mensagemDaSugestao({ ...comum, loja: identidade.nome, titulo: s.titulo, mensagem: s.mensagem, pecas: s.pecas ?? 0, cupom: s.cupomCodigo }));
    postJson(`/painel/condicional/${s.id}/${s.enviadaEm ? 'lembrar' : 'enviada'}`, {}).catch(() => {});
    setO(a => a && { ...a, condicionais: a.condicionais.map(x => (x.id === s.id ? { ...x, enviadaEm: x.enviadaEm ?? new Date().toISOString() } : x)) });
  };
  return (
    <>
      {o.condicionais.length > 0 && (
        <Bloco titulo="Condicionais abertos">
          {o.condicionais.map(s => (
            <Stack key={s.id} direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1, fontSize: 14 }}>
              <Link href={`/painel/condicional/${s.id}`} noWrap sx={{ minWidth: 0 }}>{s.titulo}</Link>
              <Button size="small" sx={{ flexShrink: 0 }} onClick={() => condicional(s)}>{s.enviadaEm ? 'Lembrar' : 'Enviar'}</Button>
            </Stack>
          ))}
        </Bloco>
      )}
      {o.cupons.length > 0 && (
        <Bloco titulo="Cupons que valem para ela">
          {o.cupons.map(x => (
            <Stack key={x.codigo} direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1, fontSize: 14 }}>
              <Box sx={{ minWidth: 0 }}><strong>{x.codigo}</strong><Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{x.regra}</Typography></Box>
              <Button size="small" sx={{ flexShrink: 0 }} onClick={() => escrever(`Você tem o cupom *${x.codigo}*: ${x.regra}.\n${x.naSacola ? 'É só usar na sacola do site.' : 'Me avise que eu aplico no seu pedido.'}`)}>Usar</Button>
            </Stack>
          ))}
        </Bloco>
      )}
    </>
  );
}
