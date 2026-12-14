import type { ReactNode } from 'react';
import { Head, useForm, usePage } from '@inertiajs/react';
import { Alert, Box, Button, Card, FormControlLabel, FormHelperText, Stack, Switch, TextField, Typography } from '@mui/material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina } from '@/Components/ui/Basicos';

type Dia = { abre: string; fecha: string };
type Horario = { semana: Dia; sabado: Dia; domingo: Dia };
type Cfg = {
  diasResposta: number; retomadasPorDia: number; mesesMensagens: number; mesesArquivos: number; horario: Horario;
  avisos: { foraDoHorario: boolean; pagamento: boolean; pedido: boolean; textoForaDoHorario: string };
};
type Numero = 'diasResposta' | 'retomadasPorDia' | 'mesesMensagens' | 'mesesArquivos';

function Secao({ titulo, sobre, children }: { titulo: string; sobre: string; children: ReactNode }) {
  return (
    <Card variant="outlined" component="section" sx={{ p: { xs: 2.25, sm: 3 }, display: 'grid', gap: 2 }}>
      <Box><Typography component="h2" variant="h6" sx={{ fontSize: 17 }}>{titulo}</Typography><Typography variant="body2" color="text.secondary">{sobre}</Typography></Box>
      {children}
    </Card>
  );
}

/** Configurações → WhatsApp (docs/33): horário, o que sai sozinho, limites que protegem o número e prazos de guarda. */
export default function ConfigWhatsApp({ cfg }: { cfg: Cfg }) {
  const { flash } = usePage().props;
  const form = useForm<Cfg>(cfg);
  const d = form.data;
  const e = form.errors as Record<string, string>;
  const dia = (k: keyof Horario, rotulo: string) => (
    <Box>
      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
        <Typography sx={{ width: 130, fontSize: 15 }}>{rotulo}</Typography>
        {(['abre', 'fecha'] as const).map(c => <TextField key={c} size="small" type="time" name={`${k}-${c}`} label={c === 'abre' ? 'Abre' : 'Fecha'} value={d.horario[k][c]} error={!!e[`horario.${k}`]} onChange={x => form.setData('horario', { ...d.horario, [k]: { ...d.horario[k], [c]: x.target.value } })} slotProps={{ inputLabel: { shrink: true } }} sx={{ width: 145 }} />)}
        {d.horario[k].abre || d.horario[k].fecha ? <Button size="small" onClick={() => form.setData('horario', { ...d.horario, [k]: { abre: '', fecha: '' } })}>Fechar neste dia</Button> : <Typography variant="body2" color="text.secondary">Não atende</Typography>}
      </Stack>
      {e[`horario.${k}`] && <FormHelperText error>{e[`horario.${k}`]}</FormHelperText>}
    </Box>
  );
  const aviso = (k: 'foraDoHorario' | 'pagamento' | 'pedido', rotulo: string, ajuda: string) => (
    <Box>
      <FormControlLabel control={<Switch name={k} checked={d.avisos[k]} onChange={x => form.setData('avisos', { ...d.avisos, [k]: x.target.checked })} />} label={rotulo} />
      <FormHelperText sx={{ mt: -0.25, ml: 6 }}>{ajuda}</FormHelperText>
    </Box>
  );
  const numero = (k: Numero, rotulo: string, ajuda: string) => (
    <TextField name={k} type="number" label={rotulo} value={d[k]} onChange={x => form.setData(k, x.target.value as unknown as number)} error={!!e[k]} helperText={e[k] ?? ajuda} slotProps={{ inputLabel: { shrink: true } }} />
  );
  const grade = { display: 'grid', gridTemplateColumns: { sm: '1fr 1fr' }, gap: 2.5 } as const;
  return (
    <PainelLayout>
      <Head title="Configurações do WhatsApp" />
      <CabecalhoPagina sobre="Configurações" titulo="WhatsApp">Horário, avisos automáticos e limites das conversas. Para conectar um número, abra Números de WhatsApp.</CabecalhoPagina>
      {flash.sucesso && <Alert severity="success" sx={{ mb: 2 }}>{flash.sucesso}</Alert>}
      <Stack component="form" noValidate spacing={2.5} sx={{ maxWidth: 860 }} onSubmit={(ev: React.FormEvent) => { ev.preventDefault(); form.put('/painel/configuracoes/whatsapp', { preserveScroll: true, onSuccess: () => form.setDefaults() }); }}>
        <Secao titulo="Horário de atendimento" sobre="Usado na resposta fora do horário e no tempo de resposta dos indicadores.">
          {dia('semana', 'Segunda a sexta')}
          {dia('sabado', 'Sábado')}
          {dia('domingo', 'Domingo')}
        </Secao>
        <Secao titulo="Avisos automáticos" sobre="Saem sem ninguém clicar, só para quem já escreveu para o número da loja. Comece por um e acompanhe por alguns dias.">
          {aviso('foraDoHorario', 'Responder fora do horário', 'Uma resposta por período fechado. A cliente continua na fila para a equipe responder.')}
          {d.avisos.foraDoHorario && <TextField name="textoForaDoHorario" label="Resposta fora do horário" multiline minRows={3} value={d.avisos.textoForaDoHorario} onChange={x => form.setData('avisos', { ...d.avisos, textoForaDoHorario: x.target.value })} error={!!e['avisos.textoForaDoHorario']} helperText={e['avisos.textoForaDoHorario']} slotProps={{ htmlInput: { maxLength: 600 } }} />}
          {aviso('pagamento', 'Pagamento aprovado', 'Quando o Mercado Pago confirma. Sai entre 8h e 20h.')}
          {aviso('pedido', 'Andamento do pedido', 'Quando a equipe marca o pedido como separando, enviado ou entregue. Sai entre 8h e 20h.')}
        </Secao>
        <Secao titulo="Proteção do número" sobre="Limites mais altos aumentam o risco de o WhatsApp bloquear o número.">
          <Box sx={grade}>
            {numero('diasResposta', 'Dias para responder sem limite', 'Contados da última mensagem da cliente. Depois disso, escrever para ela conta como chamar.')}
            {numero('retomadasPorDia', 'Pessoas chamadas por dia', 'Por número: quem nunca escreveu ou parou de escrever. 0 desliga.')}
          </Box>
        </Secao>
        <Secao titulo="Por quanto tempo guardar" sobre="Depois do prazo, o conteúdo é apagado do painel e não volta.">
          <Box sx={grade}>
            {numero('mesesMensagens', 'Meses das mensagens', 'De 1 a 24.')}
            {numero('mesesArquivos', 'Meses de fotos, áudios e arquivos', 'De 1 a 24.')}
          </Box>
        </Secao>
        <Box><Button type="submit" variant="contained" loading={form.processing} disabled={!form.isDirty}>Salvar</Button></Box>
      </Stack>
    </PainelLayout>
  );
}
