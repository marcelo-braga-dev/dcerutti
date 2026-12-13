import { useRef, useState, type ChangeEvent } from 'react';
import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Alert, Avatar, Box, Button, Card, Chip, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import { DeleteOutlined, PhotoCamera } from '@mui/icons-material';
import { AcessoGoogle, type SituacaoGoogle } from '@/Components/conta/Google';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina } from '@/Components/ui/Basicos';
import { confirmar as pedirConfirmacao } from '@/lib/confirmar';
import { formatarData } from '@/lib/datas';
import { rotuloPapel } from '@/lib/papeis';

type Props = { perfil: { nome: string; email: string; telefone: string | null; foto: string | null; papel: string; desde: string | null }; google: SituacaoGoogle };

/** Meu perfil (equipe): foto, nome e WhatsApp. A foto aparece no topo do painel e no menu do perfil. */
export default function Perfil({ perfil, google }: Props) {
  const { flash, errors } = usePage().props as ReturnType<typeof usePage>['props'] & { errors: Record<string, string> };
  const form = useForm({ nome: perfil.nome, telefone: perfil.telefone ?? '' });
  const entrada = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [previa, setPrevia] = useState<string | null>(null);
  const foto = previa ?? perfil.foto;
  const iniciais = perfil.nome.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase()).join('');

  const escolher = (e: ChangeEvent<HTMLInputElement>) => {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    setPrevia(URL.createObjectURL(arquivo));
    setEnviando(true);
    router.post('/painel/perfil/foto', { foto: arquivo }, { forceFormData: true, preserveScroll: true, onFinish: () => { setEnviando(false); setPrevia(null); } });
  };
  const remover = async () => {
    if (await pedirConfirmacao({ titulo: 'Remover a foto do perfil?', texto: 'No lugar dela aparecem as suas iniciais.', acao: 'Remover foto', perigo: true }))
      router.delete('/painel/perfil/foto', { preserveScroll: true });
  };

  return (
    <PainelLayout titulo="Meu perfil">
      <Head title="Meu perfil" />
      <CabecalhoPagina sobre="Conta" titulo="Meu perfil" />
      {flash.sucesso && <Alert severity="success" sx={{ mb: 2 }}>{flash.sucesso}</Alert>}
      <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { md: '320px 1fr' }, alignItems: 'start', maxWidth: 960 }}>
        <Card sx={{ p: 3, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 1.5 }}>
          <Box sx={{ position: 'relative' }}>
            <Avatar src={foto ?? undefined} alt={perfil.nome} sx={{ width: 148, height: 148, fontSize: 48, fontWeight: 700, bgcolor: 'secondary.main', border: '4px solid', borderColor: 'background.paper', boxShadow: '0 12px 30px -14px rgba(46,37,32,.6)' }}>{iniciais}</Avatar>
            {enviando && <Box sx={{ position: 'absolute', inset: 0, borderRadius: '50%', bgcolor: 'rgba(255,255,255,.6)', display: 'grid', placeItems: 'center' }}><CircularProgress color="secondary" /></Box>}
            <Button onClick={() => entrada.current?.click()} disabled={enviando} aria-label="Trocar a foto" variant="contained" color="secondary"
              sx={{ position: 'absolute', right: 4, bottom: 4, minWidth: 0, width: 44, height: 44, borderRadius: '50%', p: 0, boxShadow: 3 }}><PhotoCamera fontSize="small" /></Button>
          </Box>
          <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp,image/avif" hidden onChange={escolher} aria-label="Foto do perfil" />
          <Box>
            <Typography variant="h6">{perfil.nome}</Typography>
            <Chip size="small" label={rotuloPapel(perfil.papel)} sx={{ mt: 0.5, fontWeight: 700 }} />
          </Box>
          <Stack direction="row" spacing={1}>
            <Button size="small" variant="outlined" startIcon={<PhotoCamera />} onClick={() => entrada.current?.click()} disabled={enviando}>{perfil.foto ? 'Trocar foto' : 'Enviar foto'}</Button>
            {perfil.foto && <Button size="small" color="error" startIcon={<DeleteOutlined />} onClick={remover} disabled={enviando}>Remover</Button>}
          </Stack>
          {errors.foto && <Alert severity="error" sx={{ width: '100%' }}>{errors.foto}</Alert>}
          <Typography variant="caption" color="text.secondary">JPG, PNG, WebP ou AVIF, até 8 MB. A foto é cortada em quadrado no centro.</Typography>
        </Card>

        <Card component="form" onSubmit={e => { e.preventDefault(); form.put('/painel/perfil', { preserveScroll: true }); }} sx={{ p: 3, display: 'grid', gap: 2 }}>
          <Typography variant="h6">Seus dados</Typography>
          <TextField label="Nome" name="nome" value={form.data.nome} onChange={e => form.setData('nome', e.target.value)} error={!!form.errors.nome} helperText={form.errors.nome} required />
          <TextField label="WhatsApp" name="telefone" value={form.data.telefone} onChange={e => form.setData('telefone', e.target.value)} error={!!form.errors.telefone}
            helperText={form.errors.telefone ?? 'Com DDD. Usado nos avisos da equipe.'} placeholder="(49) 99999-0000" slotProps={{ htmlInput: { inputMode: 'tel' } }} />
          <TextField label="E-mail (login)" value={perfil.email} disabled helperText="Para trocar o e-mail, fale com o gestor." />
          <AcessoGoogle google={google} />
          {perfil.desde && <Typography variant="body2" color="text.secondary">Na equipe desde {formatarData(perfil.desde)}.</Typography>}
          <Box><Button type="submit" variant="contained" loading={form.processing} disabled={!form.isDirty}>Salvar</Button></Box>
        </Card>
      </Box>
    </PainelLayout>
  );
}
