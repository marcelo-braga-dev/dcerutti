import { useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import { Alert, Box, Button, Divider, Typography } from '@mui/material';
import { confirmar as pedirConfirmacao } from '@/lib/confirmar';

/** A marca "G" nas cores oficiais (as regras do Google não permitem mudar as cores nem redesenhar). */
function LogoGoogle() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** "Continuar com o Google". É um <a> comum: a ida sai do site, então não pode passar pelo Inertia. */
export function BotaoGoogle({ volta, convite, divisor }: { volta: string | null; convite?: string | null; divisor: string }) {
  const q = new URLSearchParams({ ...(volta ? { volta } : {}), ...(convite ? { v: convite } : {}) }).toString();
  return (
    <>
      <Button component="a" href={`/entrar/google${q ? `?${q}` : ''}`} variant="outlined" size="large" fullWidth startIcon={<LogoGoogle />}
        sx={{ bgcolor: '#fff', color: '#1f1f1f', borderColor: '#747775', textTransform: 'none', '&:hover': { bgcolor: '#f7f8f8', borderColor: '#747775' } }}>
        Continuar com o Google
      </Button>
      <Divider sx={{ my: 2.5, fontSize: 13, color: 'text.secondary' }}>{divisor}</Divider>
    </>
  );
}

export type SituacaoGoogle = { disponivel: boolean; ligado: boolean; temSenha: boolean };

/** Situação do Google na conta da própria pessoa (Minha conta e Meu perfil), com o "Desligar". */
export function AcessoGoogle({ google }: { google: SituacaoGoogle }) {
  const { errors } = usePage().props as unknown as { errors: Record<string, string> };
  const [enviando, setEnviando] = useState(false);
  if (!google.disponivel && !google.ligado) return null;
  const desligar = async () => {
    if (!(await pedirConfirmacao({ titulo: 'Desligar o Google?', texto: 'Você passa a entrar só com e-mail e senha.', acao: 'Desligar', perigo: true }))) return;
    router.delete('/conta/google', { preserveScroll: true, onStart: () => setEnviando(true), onFinish: () => setEnviando(false) });
  };
  return (
    <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: 'divider', textAlign: 'left' }}>
      <Typography variant="body2" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}><LogoGoogle /> Google: <strong>{google.ligado ? 'ligado' : 'não ligado'}</strong></Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
        {!google.ligado ? 'Para ligar, saia e toque em "Continuar com o Google" usando este mesmo e-mail.'
          : !google.disponivel ? 'A loja desligou a entrada pelo Google; use e-mail e senha.'
          : google.temSenha ? 'Você pode entrar pelo Google ou com a senha.'
          : 'Você entra só pelo Google. Para ter também uma senha, use "Esqueci a senha".'}
      </Typography>
      {errors.google && <Alert severity="error" sx={{ mt: 1 }}>{errors.google}</Alert>}
      {google.ligado && google.temSenha && <Button size="small" color="error" onClick={desligar} loading={enviando} sx={{ mt: 1, px: 0 }}>Desligar o Google</Button>}
    </Box>
  );
}
