import { useState } from 'react';
import { Head, useForm, usePage } from '@inertiajs/react';
import { Alert, Box, Button, Card, Checkbox, FormControlLabel, FormHelperText, Stack, TextField, Typography } from '@mui/material';
import PainelLayout from '@/Layouts/PainelLayout';
import { TutorialGoogle } from '@/Components/painel/google/TutorialGoogle';
import { CabecalhoPagina, Etiqueta } from '@/Components/ui/Basicos';
import { postJson } from '@/lib/http';

type Cfg = { ligado: boolean; clientId: string; cadastro: boolean; equipe: boolean };
type Props = {
  cfg: Cfg; segredoFinal: string | null; segredoIlegivel: boolean; pronto: boolean; retorno: string; origem: string; contas: { clientes: number; equipe: number };
};

/** Configurações → Login com Google: credenciais, quem pode usar e o passo a passo no Google. */
export default function ConfigLoginGoogle({ cfg, segredoFinal, segredoIlegivel, pronto, retorno, origem, contas }: Props) {
  const { flash, identidade } = usePage().props;
  const form = useForm({ ...cfg, segredo: '' });
  const d = form.data;
  const e = form.errors;
  const mudou = d.segredo !== '' || (Object.keys(cfg) as (keyof Cfg)[]).some(k => d[k] !== cfg[k]);
  const [teste, setTeste] = useState<{ ok: boolean; mensagem: string } | null>(null);
  const [testando, setTestando] = useState(false);
  const testar = async () => {
    setTeste(null);
    setTestando(true);
    const r = await postJson<{ ok: boolean; mensagem?: string; erro?: string }>('/painel/configuracoes/google/testar', {}).catch(() => ({ ok: false, mensagem: 'Sem conexão.', erro: undefined }));
    setTeste({ ok: r.ok, mensagem: r.mensagem ?? r.erro ?? 'Não foi possível testar.' });
    setTestando(false);
  };
  const salvar = (ev: React.FormEvent) => {
    ev.preventDefault();
    setTeste(null);
    form.put('/painel/configuracoes/google', { preserveScroll: true, onSuccess: () => form.setData('segredo', '') });
  };
  const situacao = !pronto ? { cor: 'cinza' as const, texto: 'Sem credenciais', detalhe: 'Siga o passo a passo e informe o ID do cliente e a chave secreta.' }
    : !cfg.ligado ? { cor: 'cinza' as const, texto: 'Desligado', detalhe: 'As credenciais estão salvas. Ligue para o botão aparecer em Entrar.' }
    : { cor: 'oliva' as const, texto: 'Ligado', detalhe: 'O botão "Continuar com o Google" aparece em Entrar.' };
  const marcar = (k: 'ligado' | 'cadastro' | 'equipe', rotulo: string, ajuda: string) => (
    <Box>
      <FormControlLabel control={<Checkbox name={k} checked={d[k]} onChange={x => form.setData(k, x.target.checked)} />} label={rotulo} />
      <FormHelperText error={!!e[k]} sx={{ mt: -0.5, ml: 4 }}>{e[k] ?? ajuda}</FormHelperText>
    </Box>
  );
  return (
    <PainelLayout>
      <Head title="Login com Google" />
      <CabecalhoPagina sobre="Configurações" titulo="Login com Google">
        <Stack component="span" direction="row" useFlexGap sx={{ display: 'inline-flex', flexWrap: 'wrap', gap: 1, alignItems: 'center' }}><Etiqueta cor={situacao.cor}>{situacao.texto}</Etiqueta><span>{situacao.detalhe}</span></Stack>
      </CabecalhoPagina>
      {flash.sucesso && <Alert severity="success" sx={{ mb: 2 }}>{flash.sucesso}</Alert>}
      {segredoIlegivel && <Alert severity="error" sx={{ mb: 2 }}>A chave secreta salva não pode mais ser lida (a APP_KEY do servidor mudou). Informe a chave de novo.</Alert>}
      <Box sx={{ display: 'grid', gridTemplateColumns: { lg: '1.1fr 1fr' }, gap: 3, alignItems: 'start' }}>
        <Card variant="outlined" component="form" noValidate onSubmit={salvar} sx={{ p: { xs: 2.5, sm: 3 }, display: 'grid', gap: 2.5 }}>
          <Typography component="h2" variant="h6">Credenciais e acesso</Typography>
          <TextField name="clientId" label="ID do cliente" value={d.clientId} onChange={x => form.setData('clientId', x.target.value.trim())} error={!!e.clientId} helperText={e.clientId ?? 'Termina com .apps.googleusercontent.com.'} autoComplete="off" />
          <TextField name="segredo" label="Chave secreta do cliente" type="password" value={d.segredo} onChange={x => form.setData('segredo', x.target.value.trim())} error={!!e.segredo} autoComplete="new-password"
            helperText={e.segredo ?? (segredoFinal ? `Em uso: ${segredoFinal}. Deixe em branco para manter.` : 'Fica criptografada no servidor e não aparece de novo aqui.')} />
          {marcar('ligado', 'Login com Google ligado', 'Desligado, o botão some e quem usa o Google precisa entrar com a senha.')}
          {marcar('cadastro', 'Clientes novas podem criar conta pelo Google', 'Nome, e-mail e foto vêm do Google; a cliente informa só o WhatsApp e aceita a política de privacidade.')}
          {marcar('equipe', 'A equipe também pode entrar pelo Google', 'Vale para vendedores, gerentes e gestores. Quem tiver acesso ao Google da pessoa entra no painel: peça a verificação em duas etapas.')}
          <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
            <Button type="submit" variant="contained" loading={form.processing}>Salvar</Button>
            <Button variant="outlined" onClick={testar} loading={testando} disabled={!pronto || mudou}>Testar credenciais</Button>
            {mudou && pronto && <Typography variant="caption" color="text.secondary">Salve para testar.</Typography>}
          </Stack>
          {teste && <Alert severity={teste.ok ? 'success' : 'error'}>{teste.mensagem}</Alert>}
          <Typography variant="body2" color="text.secondary">Contas ligadas ao Google: {contas.clientes} de clientes e {contas.equipe} da equipe.</Typography>
        </Card>

        <Card variant="outlined" sx={{ p: { xs: 2.5, sm: 3 } }}>
          <TutorialGoogle retorno={retorno} origem={origem} loja={identidade.nome} pronto={pronto} ligado={cfg.ligado} />
        </Card>
      </Box>
    </PainelLayout>
  );
}
