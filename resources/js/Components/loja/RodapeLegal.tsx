import { usePage } from '@inertiajs/react';
import { Box, Stack, Typography } from '@mui/material';
import { LinkSimples } from './LinkSimples';

/**
 * Dados legais e links das políticas (Decreto 7.962/2013 e docs/31): razão social, CNPJ, endereço e contato, e os links
 * de Trocas, Termos e Privacidade. `escuro`: no rodapé marrom da loja.
 */
export function RodapeLegal({ escuro = false }: { escuro?: boolean }) {
  const { identidade } = usePage().props;
  const e = identidade.empresa;
  const partes = [e?.razaoSocial || identidade.nome, e?.cnpj && `CNPJ ${e.cnpj}`, e?.endereco, e?.email, e?.horario && `Atendimento: ${e.horario}`].filter(Boolean);
  const cor = escuro ? 'marca.areia' : 'text.secondary';
  const link = { color: cor, fontSize: 13, textDecoration: 'underline', textUnderlineOffset: 3, '&:hover': { color: escuro ? 'marca.creme' : 'text.primary' } } as const;
  return (
    <Box sx={{ borderTop: 1, borderColor: escuro ? 'rgba(246,242,236,.12)' : 'divider', pt: 2.5, display: 'grid', gap: 1 }}>
      <Stack component="nav" aria-label="Políticas da loja" direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 2 }}>
        <LinkSimples href="/trocas" sx={link}>Trocas e devoluções</LinkSimples>
        <LinkSimples href="/termos" sx={link}>Termos de uso</LinkSimples>
        <LinkSimples href="/privacidade" sx={link}>Política de privacidade</LinkSimples>
      </Stack>
      <Typography sx={{ fontSize: 12, color: cor, lineHeight: 1.6 }}>{partes.join(' · ')}</Typography>
    </Box>
  );
}
