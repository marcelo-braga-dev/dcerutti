import { Head, useForm } from '@inertiajs/react';
import { Alert, Avatar, Box, Button, Checkbox, FormControlLabel, FormHelperText, Link, Stack, TextField, Typography } from '@mui/material';
import { Check } from '@mui/icons-material';
import { BotaoGoogle } from '@/Components/conta/Google';
import ContaLayout from '@/Layouts/ContaLayout';
import { formatarTelefone } from '@/lib/telefone';

type Props = { convite: { id: string; nome: string } | null; vendedores: { id: string; nome: string }[]; volta: string | null; google: { ligado: boolean; identidade: { nome: string; email: string; foto: string | null } | null } };

const rotulo = { fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'secondary.main' } as const;

/** A cliente cria a conta (porta de src/app/(conta)/cadastro/page.tsx); `?v=` é o convite da vendedora. */
export default function Cadastro({ convite, volta, google }: Props) {
  const g = google.identidade;
  // Cadastro mínimo (docs/31): nome, WhatsApp, e-mail e senha. Endereço, CPF e ofertas ela completa depois em Minha conta.
  const form = useForm({ google: !!g, nome: g?.nome ?? '', telefone: '', email: g?.email ?? '', senha: '', vendedorId: convite?.id ?? '', aceite: true, volta: volta ?? '' });
  const erros = form.errors as Record<string, string>;
  return (
    <ContaLayout>
      <Head title="Criar conta" />
      {convite ? (
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 3, p: 1.5, bgcolor: 'marca.bege', borderRadius: 3 }}>
          <Box sx={{ width: 40, height: 40, display: 'grid', placeItems: 'center', bgcolor: 'marca.marrom-950', color: 'marca.creme', fontWeight: 800, borderRadius: 2 }}>{convite.nome[0]}</Box>
          <Box><Typography sx={rotulo}>Convite de {convite.nome.split(' ')[0]}</Typography><Typography variant="body2" color="text.secondary">Quem vai te atender: {convite.nome}.</Typography></Box>
        </Stack>
      ) : <Typography sx={{ ...rotulo, mb: 1 }}>Cliente</Typography>}
      <Typography variant="h5" component="h1">Criar conta</Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>{g ? 'Falta só o seu WhatsApp.' : 'Só 4 dados e pronto.'} Endereço e o resto você completa depois, quando precisar.</Typography>
      <Stack spacing={0.75} sx={{ mb: 3 }}>
        {['Preços exclusivos de quem é de casa', 'Prove em casa e pague só o que ficar (em Maravilha)', 'Atendimento de pessoa para pessoa, sem robô'].map(t => (
          <Stack key={t} direction="row" spacing={1} sx={{ alignItems: 'center', fontSize: 14 }}><Check sx={{ fontSize: 16, color: 'success.main' }} /><span>{t}</span></Stack>
        ))}
      </Stack>
      {erros.erro && <Alert severity="error" sx={{ mb: 2 }}>{erros.erro}</Alert>}
      {g && (
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2.5 }}>
          <Avatar src={g.foto ?? undefined} alt="" slotProps={{ img: { referrerPolicy: 'no-referrer' } }} sx={{ width: 52, height: 52, bgcolor: 'secondary.main' }}>{g.nome[0]?.toUpperCase()}</Avatar>
          <Box><Typography sx={{ fontWeight: 600 }}>{g.nome}</Typography><Typography variant="body2" color="text.secondary">Nome, e-mail{g.foto ? ' e foto' : ''} da sua conta Google.</Typography></Box>
        </Stack>
      )}
      {google.ligado && (!g || erros.erro) && <BotaoGoogle volta={volta} convite={convite?.id} divisor="ou preencha os dados" />}
      <Box component="form" noValidate onSubmit={e => {
        e.preventDefault();
        // A senha não volta preenchida depois de um erro: vai na requisição e o campo se limpa já no envio. Limpar na
        // resposta apagaria o que a pessoa (ou o teste) já tivesse digitado de novo enquanto ela chegava.
        const senha = form.data.senha;
        form.transform(d => ({ ...d, senha }));
        form.setData('senha', '');
        form.post('/cadastro');
      }}>
        <Stack spacing={2.5}>
          <TextField name="nome" label="Nome completo" autoComplete="name" value={form.data.nome} onChange={e => form.setData('nome', e.target.value)} error={!!erros.nome} helperText={erros.nome} />
          <TextField name="telefone" label="WhatsApp" type="tel" autoComplete="tel" placeholder="(49) 99999-9999" value={form.data.telefone} onChange={e => form.setData('telefone', formatarTelefone(e.target.value))} error={!!erros.telefone} helperText={erros.telefone ?? 'É por ele que quem te atende fala com você.'} />
          <TextField name="email" label="E-mail" type="email" autoComplete="email" placeholder="voce@email.com" value={form.data.email} onChange={e => form.setData('email', e.target.value)} disabled={!!g} error={!!erros.email} helperText={erros.email ?? (g ? 'Confirmado pelo Google.' : 'Para entrar e recuperar a senha.')} />
          {!g && <TextField name="senha" label="Senha" type="password" autoComplete="new-password" value={form.data.senha} onChange={e => form.setData('senha', e.target.value)} error={!!erros.senha} helperText={erros.senha ?? 'Pelo menos 8 caracteres.'} />}
          <Box>
            <FormControlLabel control={<Checkbox name="aceite" checked={form.data.aceite} onChange={e => form.setData('aceite', e.target.checked)} />} label="Li e aceito a política de privacidade" />
            <FormHelperText error={!!erros.aceite}>{erros.aceite ?? <>Veja como usamos seus dados na <Link href="/privacidade" target="_blank">política de privacidade</Link>. Ao criar a conta, você concorda com os <Link href="/termos" target="_blank">termos de uso</Link>.</>}</FormHelperText>
          </Box>
          <Button type="submit" variant="contained" size="large" fullWidth loading={form.processing} loadingPosition="start">{form.processing ? 'Criando conta…' : 'Criar conta'}</Button>
        </Stack>
      </Box>
      <Typography variant="caption" color="text.secondary" align="center" sx={{ display: 'block', mt: 3 }}>Seus dados ficam só com a loja e servem para o seu atendimento.</Typography>
      <Typography align="center" color="text.secondary" sx={{ mt: 2 }}>Já tem conta? <Link href={volta ? `/entrar?volta=${encodeURIComponent(volta)}` : '/entrar'} sx={{ fontWeight: 600 }}>Entrar</Link></Typography>
    </ContaLayout>
  );
}
