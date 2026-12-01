import { usePage } from '@inertiajs/react';
import { Box, Stack, Typography } from '@mui/material';
import { LinkSimples } from './LinkSimples';

/**
 * Dados legais e links das políticas (Decreto 7.962/2013 e docs/31): razão social, CNPJ, endereço e contato, e os links
 * de Trocas, Termos e Privacidade. `escuro`: no rodapé marrom da loja. `linha`: dados à esquerda e políticas à direita
 * (barra fina do rodapé), com o `copyright` à frente dos dados.
 */
export function RodapeLegal({ escuro = false, linha = false, copyright }: { escuro?: boolean; linha?: boolean; copyright?: string }) {
  const { identidade } = usePage().props;
  const e = identidade.empresa;
  const partes = [copyright, e?.razaoSocial || (copyright ? null : identidade.nome), e?.cnpj && `CNPJ ${e.cnpj}`, e?.endereco, e?.email, e?.horario && `Atendimento: ${e.horario}`].filter(Boolean);
  const cor = escuro ? 'marca.areia' : 'text.secondary';
  const link = { color: cor, fontSize: 13, textDecoration: 'underline', textUnderlineOffset: 3, '&:hover': { color: escuro ? 'marca.creme' : 'text.primary' } } as const;
  return (
    <Box sx={{ borderTop: 1, borderColor: escuro ? 'rgba(246,242,236,.12)' : 'divider', pt: 2.5, display: 'grid', gap: 1, ...(linha ? { display: { xs: 'grid', md: 'flex' }, flexDirection: { md: 'row-reverse' }, justifyContent: 'space-between', alignItems: { md: 'baseline' }, gap: { xs: 1.25, md: 4 }, pb: 3 } : {}) }}>
      <Stack component="nav" aria-label="Políticas da loja" direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 2, flexShrink: 0 }}>
        <LinkSimples href="/trocas" sx={link}>Trocas e devoluções</LinkSimples>
        <LinkSimples href="/termos" sx={link}>Termos de uso</LinkSimples>
        <LinkSimples href="/privacidade" sx={link}>Política de privacidade</LinkSimples>
      </Stack>
      <Typography sx={{ fontSize: 12, color: cor, lineHeight: 1.6 }}>{partes.join(' · ')}</Typography>
    </Box>
  );
}
