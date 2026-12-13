import { useForm } from '@inertiajs/react';
import { Alert, Box, Button, Stack, TextField, Typography } from '@mui/material';
import { FormVendedor, FUNCOES } from '@/Components/painel/vendedor/FormVendedor';
import { Secao } from '@/Components/painel/vendedor/Secao';
import type { PessoaDaEquipe } from '@/Components/painel/vendedor/tipos';
import { confirmar } from '@/lib/confirmar';
import { formatarData } from '@/lib/datas';
import { temCarteira } from '@/lib/papeis';
import { plural } from '@/lib/pedido';

type Outro = { id: string; nome: string };
type Erros = Record<string, string>;

/** Dados de cadastro, função na equipe e acesso ao painel (aba "Dados e acesso" do perfil). */
export function AcessoDaPessoa({ pessoa: v, outros, euMesmo, funcoes }: { pessoa: PessoaDaEquipe; outros: Outro[]; euMesmo: boolean; funcoes: { descricao: string; em: string }[] }) {
  return (
    <Stack spacing={2}>
      <Secao titulo="Dados e senha" texto="Nome, contato e o que a pessoa usa para entrar no painel.">
        <FormVendedor vendedor={v} pedirSenha={v.papel === 'gestor' && !euMesmo} />
      </Secao>
      <Secao titulo="Função na equipe" texto="Define o que a pessoa vê e pode fazer no painel.">
        {euMesmo ? <Typography variant="body2">Você não pode mudar a sua própria função. Peça a outro gestor.</Typography> : <Funcao key={v.papel} v={v} outros={outros} />}
        {funcoes.length > 0 && (
          <Box sx={{ mt: 3 }}>
            <Typography component="h3" variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>Trocas de função</Typography>
            {funcoes.map(f => (
              <Stack key={f.em} direction="row" sx={{ py: 0.75, gap: 2, justifyContent: 'space-between', fontSize: 14 }}>
                <span>{f.descricao}</span><Box component="span" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>{formatarData(f.em)}</Box>
              </Stack>
            ))}
          </Box>
        )}
      </Secao>
      {!euMesmo && (v.ativo ? (
        <Secao titulo="Desativar acesso" texto="A pessoa deixa de entrar no painel. Vendas e pedidos continuam registrados."><Desativar v={v} outros={outros} /></Secao>
      ) : (
        <Secao titulo="Acesso desativado" texto="A pessoa não entra no painel. Ao reativar, ela volta a entrar com a mesma senha."><Reativar id={v.id} /></Secao>
      ))}
    </Stack>
  );
}

const carteiraDe = (v: PessoaDaEquipe) => [v.clientes && plural(v.clientes, 'cliente', 'clientes'), v.pendentes && plural(v.pendentes, 'pedido em aberto', 'pedidos em aberto')].filter(Boolean).join(' e ');

function QuemRecebe({ rotulo, valor, mudar, erro, outros }: { rotulo: string; valor: string; mudar: (id: string) => void; erro?: string; outros: Outro[] }) {
  return (
    <TextField slotProps={{ select: { native: true }, inputLabel: { shrink: true } }} name="transferirPara" select label={rotulo} value={valor} onChange={e => mudar(e.target.value)} error={!!erro} helperText={erro}>
      <option value="">Escolha…</option>
      {outros.map(o => <option key={o.id} value={o.id}>{o.nome}</option>)}
    </TextField>
  );
}

function SuaSenha({ valor, mudar, erro, ajuda }: { valor: string; mudar: (s: string) => void; erro?: string; ajuda?: string }) {
  return <TextField name="senhaAtual" type="password" autoComplete="current-password" label="Sua senha, para confirmar" value={valor} onChange={e => mudar(e.target.value)} error={!!erro} helperText={erro ?? ajuda} />;
}

function Funcao({ v, outros }: { v: PessoaDaEquipe; outros: Outro[] }) {
  const form = useForm({ papel: v.papel as string, transferirPara: '', senhaAtual: '' });
  const e = form.errors as Erros;
  const mudou = form.data.papel !== v.papel;
  // Dar ou tirar acesso de gestor pede a senha de quem está fazendo.
  const pedeSenha = mudou && (form.data.papel === 'gestor' || v.papel === 'gestor');
  // Quem vira gestor deixa a carteira (D-14): escolher para quem vão os clientes e os pedidos em aberto.
  const passaCarteira = !temCarteira(form.data.papel) && temCarteira(v.papel) && carteiraDe(v) !== '';
  return (
    <Box component="form" onSubmit={ev => { ev.preventDefault(); form.post(`/painel/vendedores/${v.id}/funcao`, { preserveScroll: true, onFinish: () => form.reset('senhaAtual') }); }} sx={{ display: 'grid', gap: 2 }}>
      <TextField slotProps={{ select: { native: true }, inputLabel: { shrink: true } }} name="papel" select label="Função" value={form.data.papel} onChange={ev => form.setData('papel', ev.target.value)} error={!!e.papel} helperText={e.papel ?? FUNCOES.find(f => f[0] === form.data.papel)?.[2]}>
        {FUNCOES.map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}
      </TextField>
      {passaCarteira && <QuemRecebe rotulo={`Passar ${carteiraDe(v)} para`} valor={form.data.transferirPara} mudar={id => form.setData('transferirPara', id)} erro={e.transferirPara} outros={outros} />}
      {pedeSenha && <SuaSenha valor={form.data.senhaAtual} mudar={s => form.setData('senhaAtual', s)} erro={e.senhaAtual} ajuda="Mudanças que envolvem o acesso de gestor pedem a sua senha." />}
      {e.erro && <Alert severity="error">{e.erro}</Alert>}
      <Box><Button type="submit" variant="contained" disabled={!mudou} loading={form.processing}>Mudar função</Button></Box>
    </Box>
  );
}

function Desativar({ v, outros }: { v: PessoaDaEquipe; outros: Outro[] }) {
  const form = useForm({ transferirPara: '', senhaAtual: '' });
  const e = form.errors as Erros;
  const carteira = carteiraDe(v);
  const enviar = async () => {
    const destino = outros.find(o => o.id === form.data.transferirPara);
    const texto = `${v.nome} sai do painel na hora.${carteira && destino ? ` ${destino.nome} recebe ${carteira}.` : ''}`;
    if (await confirmar({ titulo: 'Desativar o acesso?', texto, acao: 'Desativar', perigo: true })) {
      form.post(`/painel/vendedores/${v.id}/desativar`, { preserveScroll: true, onFinish: () => form.reset('senhaAtual') });
    }
  };
  return (
    <Box component="form" onSubmit={ev => { ev.preventDefault(); void enviar(); }} sx={{ display: 'grid', gap: 2 }}>
      {carteira && <QuemRecebe rotulo={`Transferir ${carteira} para`} valor={form.data.transferirPara} mudar={id => form.setData('transferirPara', id)} erro={e.transferirPara} outros={outros} />}
      {v.papel === 'gestor' && <SuaSenha valor={form.data.senhaAtual} mudar={s => form.setData('senhaAtual', s)} erro={e.senhaAtual} />}
      {e.erro && <Alert severity="error">{e.erro}</Alert>}
      <Box><Button type="submit" variant="outlined" color="error" disabled={!!carteira && !form.data.transferirPara} loading={form.processing}>Desativar acesso</Button></Box>
    </Box>
  );
}

function Reativar({ id }: { id: string }) {
  const form = useForm({});
  const e = form.errors as Erros;
  return (
    <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
      {e.erro && <Alert severity="error">{e.erro}</Alert>}
      <Button variant="contained" color="success" loading={form.processing} onClick={() => form.post(`/painel/vendedores/${id}/reativar`, { preserveScroll: true })}>Reativar acesso</Button>
    </Stack>
  );
}
