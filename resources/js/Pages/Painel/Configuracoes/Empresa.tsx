import { Head, useForm, usePage } from '@inertiajs/react';
import { Alert, Box, Button, Card, Stack, TextField, Typography } from '@mui/material';
import { OpenInNew } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina } from '@/Components/ui/Basicos';
import type { DadosEmpresa } from '@/types/inertia';

type Politicas = { trocas: string; termos: string };

/**
 * Empresa e políticas (docs/31, L1 e L2): dados legais que aparecem no rodapé da loja (obrigatórios para quem vende pela
 * internet) e os textos de Trocas e devoluções e Termos de uso. Texto vazio = o modelo do sistema.
 */
export default function Empresa({ empresa, politicas, modelos }: { empresa: DadosEmpresa; politicas: Politicas; modelos: Politicas }) {
  const { flash } = usePage().props as unknown as { flash: { sucesso: string | null } };
  const form = useForm({ ...empresa, trocas: politicas.trocas || modelos.trocas, termos: politicas.termos || modelos.termos });
  const e = form.errors as Record<string, string>;
  const campo = (k: keyof DadosEmpresa, rotulo: string, ajuda: string, extra: object = {}) => (
    <TextField name={k} label={rotulo} value={form.data[k]} onChange={x => form.setData(k, x.target.value)} error={!!e[k]} helperText={e[k] ?? ajuda} slotProps={{ inputLabel: { shrink: true } }} {...extra} />
  );
  const texto = (k: 'trocas' | 'termos', rotulo: string, href: string) => (
    <Box sx={{ display: 'grid', gap: 1 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography sx={{ fontWeight: 600 }}>{rotulo}</Typography>
        <Stack direction="row" spacing={1}>
          <Button size="small" onClick={() => form.setData(k, modelos[k])}>Voltar ao modelo</Button>
          <Button size="small" href={href} target="_blank" endIcon={<OpenInNew sx={{ fontSize: 14 }} />}>Ver página</Button>
        </Stack>
      </Stack>
      <TextField name={k} multiline minRows={10} maxRows={24} value={form.data[k]} onChange={x => form.setData(k, x.target.value)} error={!!e[k]}
        helperText={e[k] ?? 'Linha começando com "## " vira título; linha em branco separa parágrafos. Marcadores: {loja}, {cidade}, {whatsapp}, {email}, {razao}, {cnpj}.'}
        slotProps={{ htmlInput: { style: { fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 13, lineHeight: 1.6 } } }} />
    </Box>
  );
  return (
    <PainelLayout>
      <Head title="Empresa e políticas" />
      <CabecalhoPagina sobre="Configurações" titulo="Empresa e políticas">Os dados da empresa aparecem no rodapé da loja e das páginas abertas; quem vende pela internet é obrigado a mostrá-los (Decreto 7.962/2013).</CabecalhoPagina>
      {flash.sucesso && <Alert severity="success" sx={{ mb: 2, maxWidth: 900 }}>{flash.sucesso}</Alert>}
      <Box component="form" onSubmit={ev => { ev.preventDefault(); form.put('/painel/configuracoes/empresa', { preserveScroll: true }); }} sx={{ display: 'grid', gap: 3, maxWidth: 900 }}>
        <Card variant="outlined" sx={{ p: { xs: 2.5, sm: 3 }, display: 'grid', gridTemplateColumns: { sm: '1fr 1fr' }, gap: 2.5 }}>
          <Typography component="h2" variant="h6" sx={{ gridColumn: { sm: 'span 2' } }}>Dados da empresa</Typography>
          {campo('razaoSocial', 'Razão social', 'Como está no cartão do CNPJ.')}
          {campo('cnpj', 'CNPJ', '14 números; a pontuação é automática.', { placeholder: '00.000.000/0000-00' })}
          {campo('endereco', 'Endereço', 'Rua, número, bairro, cidade e estado.', { sx: { gridColumn: { sm: 'span 2' } } })}
          {campo('email', 'E-mail de atendimento', 'Aparece no rodapé e nas políticas.', { type: 'email' })}
          {campo('horario', 'Horário de atendimento', 'Ex.: seg. a sex., 9h às 18h; sáb., 9h às 13h.')}
        </Card>
        <Card variant="outlined" sx={{ p: { xs: 2.5, sm: 3 }, display: 'grid', gap: 3 }}>
          <Box>
            <Typography component="h2" variant="h6">Políticas da loja</Typography>
            <Alert severity="warning" sx={{ mt: 1.5 }}>Os textos vêm de um modelo: revise prazos e regras com a loja (e, se possível, com quem cuida da parte jurídica) antes do lançamento. O direito de arrependimento de 7 dias vale por lei para compras feitas fora da loja física.</Alert>
          </Box>
          {texto('trocas', 'Trocas e devoluções', '/trocas')}
          {texto('termos', 'Termos de uso', '/termos')}
        </Card>
        <Box><Button type="submit" variant="contained" disabled={form.processing}>Salvar</Button></Box>
      </Box>
    </PainelLayout>
  );
}
