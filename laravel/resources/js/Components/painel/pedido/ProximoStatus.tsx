import { useState } from 'react';
import { Alert, Button, Stack, Typography } from '@mui/material';
import { ArrowForward } from '@mui/icons-material';
import { confirmar as pedirConfirmacao } from '@/lib/confirmar';
import { enviarAcao } from '@/lib/acao';
import { ETAPAS, etapaDoPedido, type Etapa } from '@/lib/etapa-pedido';

export type PedidoStatus = { id: string; codigo: string; status: string; tipo: string; origem: string; pagamentoSituacao: string; entregaSituacao: string };

type Acao = { rotulo: string; para: Etapa; fazer: () => Promise<string | null> | null };

/**
 * Ações de avanço do pedido (docs/31): a etapa seguinte do fluxo, num clique. Novo → Aguardando pagamento → Pago →
 * A enviar (confirma a venda) → Enviado → Finalizado. Condicional: leva ao bloco de fechamento.
 */
export function acoesDoPedido(p: PedidoStatus): { principal: Acao | null; outras: Acao[] } {
  const situacao = (dados: { pagamento?: string; entrega?: string }) => enviarAcao(`/painel/pedidos/${p.id}/situacao`, { pagamento: dados.pagamento ?? p.pagamentoSituacao, entrega: dados.entrega ?? p.entregaSituacao });
  const etapa = etapaDoPedido(p);
  const recebi: Acao = {
    rotulo: 'Recebi o pagamento', para: 'pago',
    fazer: async () => ((await pedirConfirmacao({ titulo: `Recebeu o pagamento de ${p.codigo}?`, texto: 'Marque só quando o dinheiro já tiver caído. Depois é só confirmar a venda.', acao: 'Recebi o pagamento' })) ? situacao({ pagamento: 'pago' }) : null),
  };
  const entregue = (rotulo: string, pergunta: boolean): Acao => ({
    rotulo, para: 'concluido',
    fazer: async () => (!pergunta || (await pedirConfirmacao({ titulo: `${p.codigo} já está com a cliente?`, texto: 'Use para retirada na loja ou entrega em mãos. Se vai pelo correio ou motoboy, marque antes como enviado.', acao: 'Sim, entregue' })) ? situacao({ entrega: 'entregue' }) : null),
  });
  switch (etapa) {
    case 'novo': return { principal: { rotulo: 'Combinado: aguardando pagamento', para: 'aguardandoPagamento', fazer: () => situacao({ pagamento: 'aguardando' }) }, outras: [recebi] };
    case 'aguardandoPagamento': return { principal: recebi, outras: [] };
    case 'pago': return {
      principal: {
        rotulo: 'Confirmar a venda', para: 'aEnviar',
        fazer: async () => ((await pedirConfirmacao({ titulo: `Confirmar a venda ${p.codigo}?`, texto: 'As peças saem do estoque, a venda conta na meta e o pedido vai para A enviar.', acao: 'Confirmar venda' })) ? enviarAcao(`/painel/pedidos/${p.id}/confirmar`) : null),
      }, outras: [],
    };
    case 'condicional': return { principal: { rotulo: 'Fechar o condicional', para: 'concluido', fazer: () => { document.getElementById('fechar-pedido')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return null; } }, outras: [] };
    case 'aEnviar': return { principal: { rotulo: 'Marcar como enviado', para: 'enviado', fazer: () => situacao({ entrega: 'enviado' }) }, outras: [entregue('Retirou na loja / entregue em mãos', true)] };
    case 'enviado': return { principal: entregue('Entregue à cliente: finalizar', false), outras: [{ rotulo: 'Voltar para A enviar', para: 'aEnviar', fazer: () => situacao({ entrega: 'separando' }) }] };
    default: return { principal: null, outras: [] };
  }
}

/** Botão do topo da página do pedido: avança para a próxima etapa. */
export function BotaoProximoStatus({ p }: { p: PedidoStatus }) {
  const { principal } = acoesDoPedido(p);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  if (!principal) return null;
  const cor = ETAPAS[principal.para].cor.forte;
  const clicar = async () => {
    setErro(null); setEnviando(true);
    const r = principal.fazer();
    setErro(r ? await r : null);
    setEnviando(false);
  };
  return (
    <Stack sx={{ gap: 0.5, alignItems: 'flex-end' }}>
      <Typography variant="caption" color="text.secondary">Próximo passo · vai para <strong>{ETAPAS[principal.para].rotuloCurto}</strong></Typography>
      <Button variant="contained" size="large" endIcon={<ArrowForward />} onClick={clicar} loading={enviando}
        sx={{ height: 48, px: 3, fontWeight: 800, borderRadius: 99, bgcolor: cor, color: '#fff', boxShadow: `0 10px 24px -10px ${cor}`, '&:hover': { bgcolor: cor, filter: 'brightness(.92)' } }}>
        {principal.rotulo}
      </Button>
      {erro && <Alert severity="error" sx={{ mt: 0.5 }}>{erro}</Alert>}
    </Stack>
  );
}

/** Bloco "Envio" para a venda confirmada que ainda não chegou à cliente: as duas saídas possíveis. */
export function PassosDoEnvio({ p }: { p: PedidoStatus }) {
  const { principal, outras } = acoesDoPedido(p);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState<string | null>(null);
  if (!principal) return null;
  const rodar = async (a: Acao) => { setErro(null); setEnviando(a.rotulo); const r = a.fazer(); setErro(r ? await r : null); setEnviando(null); };
  return (
    <Stack sx={{ gap: 1 }}>
      <Typography variant="body2" color="text.secondary">{ETAPAS[etapaDoPedido(p)].ajuda}</Typography>
      <Button variant="contained" size="large" fullWidth endIcon={<ArrowForward />} loading={enviando === principal.rotulo} disabled={!!enviando} onClick={() => rodar(principal)}>{principal.rotulo}</Button>
      {outras.map(a => <Button key={a.rotulo} variant="outlined" fullWidth loading={enviando === a.rotulo} disabled={!!enviando} onClick={() => rodar(a)}>{a.rotulo}</Button>)}
      {erro && <Alert severity="error">{erro}</Alert>}
    </Stack>
  );
}
