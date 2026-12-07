import { useForm } from '@inertiajs/react';
import { Alert, Box, Button, TextField } from '@mui/material';
import { formatarTelefone } from '@/lib/telefone';
import { temCarteira } from '@/lib/papeis';

/** O que cada função faz, para o gestor escolher no cadastro e em "Função na equipe". */
export const FUNCOES = [
  ['vendedor', 'Vendedor', 'Atende a própria carteira de clientes: pedidos, condicional, caixa e atendimento.'],
  ['gerente', 'Gerente', 'Tudo do vendedor e mais: produtos, preços, promoções, estoque e cupons. Não vê o custo das peças.'],
  ['gestor', 'Gestor', 'Vê a loja toda, resultados e lucro, equipe e configurações. Não tem carteira de clientes.'],
] as const;

/** Cadastro e edição de quem é da equipe (src/components/painel/form-vendedor.tsx). A função só se escolhe no cadastro; depois, em "Função na equipe". */
export function FormVendedor({ vendedor, meta, pedirSenha = false }: { vendedor?: { id: string; nome: string; email: string; telefone: string | null; papel?: string }; meta?: number | null; pedirSenha?: boolean }) {
  const form = useForm({ nome: vendedor?.nome ?? '', telefone: vendedor?.telefone ?? '', meta: meta ? String(meta).replace('.', ',') : '', email: vendedor?.email ?? '', senha: '', papel: 'vendedor', senhaAtual: '' });
  // Outro gestor: trocar o e-mail ou a senha dele pede a senha de quem está editando.
  const mudaAcesso = pedirSenha && (form.data.senha !== '' || form.data.email.trim().toLowerCase() !== (vendedor?.email ?? ''));
  const e = form.errors as Record<string, string>;
  const comMeta = temCarteira(vendedor ? vendedor.papel : form.data.papel);
  form.transform(dados => (vendedor ? Object.fromEntries(Object.entries(dados).filter(([k]) => k !== 'papel')) as typeof dados : dados));
  const enviar = () => (vendedor ? form.put(`/painel/vendedores/${vendedor.id}`, { preserveScroll: true, onSuccess: () => form.reset('senha', 'senhaAtual') }) : form.post('/painel/vendedores'));
  return (
    <Box component="form" noValidate onSubmit={ev => { ev.preventDefault(); enviar(); }} sx={{ display: 'grid', gridTemplateColumns: { sm: '1fr 1fr' }, gap: 2.5 }}>
      {!vendedor && (
        <TextField slotProps={{ select: { native: true }, inputLabel: { shrink: true } }} name="papel" select label="Função" value={form.data.papel} onChange={ev => form.setData('papel', ev.target.value)}
          error={!!e.papel} helperText={e.papel ?? FUNCOES.find(f => f[0] === form.data.papel)?.[2]} sx={{ gridColumn: { sm: '1 / -1' } }}>
          {FUNCOES.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </TextField>
      )}
      <TextField name="nome" label="Nome completo" value={form.data.nome} onChange={ev => form.setData('nome', ev.target.value)} error={!!e.nome} helperText={e.nome} sx={{ gridColumn: { sm: '1 / -1' } }} />
      <TextField name="telefone" label="Telefone de contato (opcional)" type="tel" placeholder="(49) 99999-9999" value={form.data.telefone} onChange={ev => form.setData('telefone', formatarTelefone(ev.target.value))}
        error={!!e.telefone} helperText={e.telefone ?? 'Só para a loja falar com a pessoa. O WhatsApp de atendimento é ligado em Números de WhatsApp.'} />
      {comMeta && <TextField name="meta" label="Meta deste mês (R$)" placeholder="15000" value={form.data.meta} onChange={ev => form.setData('meta', ev.target.value)} error={!!e.meta} helperText={e.meta} />}
      <TextField name="email" label="E-mail de acesso" type="email" placeholder="nome@dcerutti.com.br" value={form.data.email} onChange={ev => form.setData('email', ev.target.value)} error={!!e.email} helperText={e.email} />
      <TextField name="senha" label={vendedor ? 'Nova senha (em branco mantém)' : 'Senha'} type="password" autoComplete="new-password" value={form.data.senha} onChange={ev => form.setData('senha', ev.target.value)} error={!!e.senha} helperText={e.senha ?? 'Mínimo de 8 caracteres.'} />
      {mudaAcesso && (
        <TextField name="senhaAtual" label="Sua senha, para confirmar" type="password" autoComplete="current-password" value={form.data.senhaAtual} onChange={ev => form.setData('senhaAtual', ev.target.value)}
          error={!!e.senhaAtual} helperText={e.senhaAtual ?? 'Mudar o e-mail ou a senha de outro gestor pede a sua senha.'} sx={{ gridColumn: { sm: '1 / -1' } }} />
      )}
      {form.recentlySuccessful && <Alert severity="success" sx={{ gridColumn: { sm: '1 / -1' } }}>Dados salvos.</Alert>}
      <Box sx={{ gridColumn: { sm: '1 / -1' } }}><Button type="submit" variant="contained" loading={form.processing}>{vendedor ? 'Salvar alterações' : 'Cadastrar'}</Button></Box>
    </Box>
  );
}
