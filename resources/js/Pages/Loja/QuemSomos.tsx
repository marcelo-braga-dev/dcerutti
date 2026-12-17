import type { ReactNode } from 'react';
import { Head, usePage } from '@inertiajs/react';
import { Box, Button, Stack, Typography } from '@mui/material';
import { ArrowForward, Instagram, PlaceOutlined, StorefrontOutlined, WhatsApp } from '@mui/icons-material';
import { MolduraPublica } from '@/Components/loja/MolduraPublica';
import { Revelar } from '@/Components/loja/Movimento';
import { estiloRotulo, estiloTitulo } from '@/Components/loja/Vitrine';
import { linkWhatsApp } from '@/lib/whatsapp';

type Props = { whatsapp: string; instagram: string };

const botao = { borderRadius: 2.5, height: 50, px: 3, fontWeight: 700 } as const;
const tituloSecao = { ...estiloTitulo, fontSize: { xs: 28, sm: 36 }, lineHeight: 1.1 } as const;
const paragrafo = { fontSize: { xs: 16, sm: 17 }, lineHeight: 1.7, color: 'marca.marrom-900' } as const;

/** "Quem somos": a apresentação da loja, a loja física, a on-line e os dados da empresa. */
export default function QuemSomos({ whatsapp, instagram }: Props) {
  const { identidade } = usePage().props;
  const empresa = identidade.empresa;
  const zap = linkWhatsApp(whatsapp, `Olá! Conheci a ${identidade.nome} pelo site e quero saber mais.`);
  const insta = instagram ? `https://instagram.com/${instagram}` : '';
  const mapa = empresa?.endereco ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(empresa.endereco)}` : '';
  const dados = [['Razão social', empresa?.razaoSocial], ['CNPJ', empresa?.cnpj], ['Endereço', empresa?.endereco], ['E-mail', empresa?.email], ['Atendimento', empresa?.horario]]
    .filter((d): d is [string, string] => Boolean(d[1]));
  return (
    <MolduraPublica>
      <Head title="Quem somos" />
      <Box sx={{ pt: { xs: 4, sm: 7 }, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: { xs: 8, sm: 11 } }}>
        <Box component="section" sx={{ maxWidth: 820 }}>
          <Typography sx={estiloRotulo}>Quem somos</Typography>
          <Typography component="h1" sx={{ ...estiloTitulo, mt: 1.5, fontSize: { xs: 40, sm: 56, lg: 68 }, lineHeight: 1, letterSpacing: '-0.03em' }}>
            Qualidade e preço justo, do básico ao esporte fino
          </Typography>
          <Typography sx={{ ...paragrafo, mt: 3, fontSize: { xs: 17, sm: 19 } }}>
            A Loja {identidade.nome} se apresenta como importante opção para mulheres e homens que buscam produtos com qualidade e com preço justo.
          </Typography>
          <Typography sx={{ ...paragrafo, mt: 2 }}>
            A {identidade.nome} oferece roupas desde a linha básica ao esporte fino, facilitando ao cliente produzir o seu próprio estilo com elegância e personalidade.
          </Typography>
          <Stack direction="row" useFlexGap sx={{ mt: 3.5, flexWrap: 'wrap', gap: 1.25 }}>
            <Button href="/catalogo" variant="contained" endIcon={<ArrowForward />} sx={botao}>Ver o catálogo</Button>
            <Button href={zap} target="_blank" rel="noopener" variant="contained" color="whatsapp" startIcon={<WhatsApp />} sx={botao}>Falar com a loja</Button>
          </Stack>
        </Box>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'repeat(2, minmax(0, 1fr))' }, gap: { xs: 3, md: 4 } }}>
          <Revelar>
            <Cartao escuro icone={<StorefrontOutlined />} titulo="Nossa loja física">
              <Typography sx={{ fontSize: { xs: 16, sm: 17 }, lineHeight: 1.7, color: 'marca.areia' }}>
                Nossa loja física transmite aconchego e uma experiência única para quem nos visita: um café, uma curadoria de moda, montagens de looks e as boas conversas!
              </Typography>
              {empresa?.endereco && (
                <Stack direction="row" spacing={1.25} sx={{ mt: 3, pt: 3, borderTop: '1px solid rgba(246,242,236,.18)', alignItems: 'flex-start' }}>
                  <PlaceOutlined sx={{ mt: 0.25, color: 'marca.creme' }} />
                  <Box>
                    <Typography sx={{ color: 'marca.creme', lineHeight: 1.5 }}>{empresa.endereco}</Typography>
                    {empresa.horario && <Typography sx={{ mt: 0.5, fontSize: 14, color: 'marca.areia' }}>{empresa.horario}</Typography>}
                    <Box component="a" href={mapa} target="_blank" rel="noopener" sx={{ mt: 1, display: 'inline-block', color: 'marca.creme', fontWeight: 700, fontSize: 14, textUnderlineOffset: 3 }}>Como chegar</Box>
                  </Box>
                </Stack>
              )}
            </Cartao>
          </Revelar>
          <Revelar atraso={0.08}>
            <Cartao icone={<WhatsApp />} titulo="Nossa loja on-line">
              <Typography sx={paragrafo}>
                Nossa loja on-line disponibiliza uma equipe treinada, com mentorias atualizadas, para um atendimento de excelência pelos canais do WhatsApp e do Instagram.
              </Typography>
              <Stack direction="row" useFlexGap sx={{ mt: 3, flexWrap: 'wrap', gap: 1.25 }}>
                <Button href={zap} target="_blank" rel="noopener" variant="contained" color="whatsapp" startIcon={<WhatsApp />} sx={botao}>WhatsApp</Button>
                {insta && <Button href={insta} target="_blank" rel="noopener" variant="outlined" startIcon={<Instagram />} sx={botao}>@{instagram}</Button>}
              </Stack>
            </Cartao>
          </Revelar>
        </Box>

        {dados.length > 0 && (
          <Box component="section" sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1.8fr)' }, gap: { xs: 2.5, md: 8 } }}>
            <Typography component="h2" sx={tituloSecao}>Dados da empresa</Typography>
            <Box component="dl" sx={{ m: 0 }}>
              {dados.map(([rotulo, valor]) => (
                <Box key={rotulo} sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '160px minmax(0, 1fr)' }, gap: { xs: 0.25, sm: 2 }, py: 1.75, borderBottom: 1, borderColor: 'divider' }}>
                  <Typography component="dt" sx={{ fontWeight: 700, color: 'marca.marrom-950' }}>{rotulo}</Typography>
                  <Typography component="dd" sx={{ m: 0, color: 'marca.marrom-900' }}>{valor}</Typography>
                </Box>
              ))}
            </Box>
          </Box>
        )}
      </Box>
    </MolduraPublica>
  );
}

function Cartao({ escuro = false, icone, titulo, children }: { escuro?: boolean; icone: ReactNode; titulo: string; children: ReactNode }) {
  return (
    <Box component="section" className={escuro ? 'loja-grao' : undefined} sx={{ height: '100%', borderRadius: { xs: 5, sm: 6 }, p: { xs: 3, sm: 5 }, ...(escuro ? { bgcolor: 'marca.marrom-950', color: 'marca.creme' } : { bgcolor: 'marca.bege' }) }}>
      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', color: escuro ? 'marca.creme' : 'marca.marrom-950', mb: 2 }}>
        {icone}
        <Typography component="h2" sx={{ ...tituloSecao, color: 'inherit' }}>{titulo}</Typography>
      </Stack>
      {children}
    </Box>
  );
}
