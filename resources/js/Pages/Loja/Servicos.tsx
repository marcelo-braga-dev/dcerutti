import { useState, type ReactNode } from 'react';
import { Head, usePage } from '@inertiajs/react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Stack, TextField, Typography } from '@mui/material';
import { ArrowForward, ChatBubbleOutlined, ExpandMore, LocalShippingOutlined, StorefrontOutlined, WhatsApp } from '@mui/icons-material';
import { ComTema } from '@/tema/ComTema';
import LojaLayout from '@/Layouts/LojaLayout';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { LARGURA } from '@/Components/loja/MenuLoja';
import { MovimentoLoja, Revelar } from '@/Components/loja/Movimento';
import { RodapeLegal } from '@/Components/loja/RodapeLegal';
import { estiloTitulo } from '@/Components/loja/Vitrine';
import { brl } from '@/lib/dinheiro';
import { formatarCep, somenteDigitos } from '@/lib/telefone';
import { linkWhatsApp } from '@/lib/whatsapp';

type Props = { cepsCondicional: string[]; cidade: string; whatsapp: string; frete: { valor: number; gratisAcima: number } | null };

const PASSOS = [
  ['Monte sua sacola', 'Escolha as peças e os tamanhos no catálogo.'],
  ['Envie como condicional', 'Na sacola, escolha “Condicional”. A mensagem vai pronta para o WhatsApp de quem te atende.'],
  ['Receba e prove', 'Experimente em casa, com as suas roupas e o seu espelho.'],
  ['Pague só o que ficar', 'O que não servir volta para a loja e não é cobrado.'],
];

const botao = { borderRadius: 2.5, height: 50, px: 3, fontWeight: 700 } as const;
const tituloSecao = { ...estiloTitulo, fontSize: { xs: 28, sm: 36 }, lineHeight: 1.1 } as const;

/** "Como funciona": o condicional em destaque, as outras formas de comprar e as trocas. */
export default function Servicos({ cepsCondicional, cidade, whatsapp, frete }: Props) {
  const { identidade } = usePage().props;
  const zap = linkWhatsApp(whatsapp, `Olá! Vi no site da ${identidade.nome} como funciona o condicional e quero saber mais.`);
  const botaoZap = <Button href={zap} target="_blank" rel="noopener" variant="contained" color="whatsapp" startIcon={<WhatsApp />} sx={botao}>Falar com a loja</Button>;
  const duvidas = [
    ['Preciso pagar antes de provar?', 'Não. Você prova primeiro e paga só as peças que ficarem com você.'],
    ['Quanto custa provar em casa?', 'Provar não tem custo, e o que voltar não é cobrado. A entrega é combinada com quem te atende.'],
    ['Por quanto tempo posso ficar com as peças?', 'O dia de devolver é combinado com quem te atende.'],
    ['E se eu não ficar com nenhuma?', 'Você devolve todas e não paga por elas.'],
    ['Que cuidados preciso ter?', 'Prove com calma, mas devolva as peças sem uso, sem lavagem e com a etiqueta.'],
    [`Moro fora de ${cidade}. Posso comprar?`, 'Sim. O condicional não chega até aí, mas você pode enviar a sacola como pedido e combinar a entrega com quem te atende.'],
  ];
  return (
    <Moldura>
      <Head title="Como funciona" />
      <Box sx={{ pt: { xs: 4, sm: 7 }, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: { xs: 8, sm: 11 } }}>
        <Box component="section" sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1.2fr) minmax(0, 1fr)' }, gap: { xs: 4, md: 8 }, alignItems: 'center' }}>
          <Box>
            <Typography component="h1" sx={{ ...estiloTitulo, fontSize: { xs: 40, sm: 56, lg: 68 }, lineHeight: 1, letterSpacing: '-0.03em' }}>Prove em casa, pague só o que ficar</Typography>
            <Typography sx={{ mt: 2.5, maxWidth: 540, fontSize: { xs: 16, sm: 18 }, lineHeight: 1.6, color: 'marca.marrom-900' }}>
              É o nosso condicional: em {cidade}, você recebe as peças em casa, experimenta com calma e devolve o que não quiser.
            </Typography>
            <Stack direction="row" useFlexGap sx={{ mt: 3.5, flexWrap: 'wrap', gap: 1.25 }}>
              <Button href="/catalogo" variant="contained" endIcon={<ArrowForward />} sx={botao}>Montar minha sacola</Button>
              {botaoZap}
            </Stack>
          </Box>
          <ConsultaCep ceps={cepsCondicional} cidade={cidade} />
        </Box>

        <Revelar>
          <Box component="section" className="loja-grao" sx={{ borderRadius: { xs: 5, sm: 6 }, bgcolor: 'marca.marrom-950', color: 'marca.creme', p: { xs: 3, sm: 6 } }}>
            <Typography component="h2" sx={{ ...tituloSecao, color: 'marca.creme' }}>Como funciona o condicional</Typography>
            <Box component="ol" sx={{ m: 0, mt: { xs: 3.5, sm: 5 }, p: 0, listStyle: 'none', display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: 'repeat(4, 1fr)' }, gap: { xs: 3, sm: 4 } }}>
              {PASSOS.map(([titulo, texto], i) => (
                <Stack component="li" key={titulo} direction={{ xs: 'row', sm: 'column' }} spacing={2}>
                  <Box aria-hidden sx={{ width: 44, height: 44, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: '50%', border: '1px solid rgba(246,242,236,.4)', fontFamily: estiloTitulo.fontFamily, fontSize: 19 }}>{i + 1}</Box>
                  <Box>
                    <Typography component="h3" sx={{ fontWeight: 700, fontSize: 17 }}>{titulo}</Typography>
                    <Typography sx={{ mt: 0.5, fontSize: 14.5, lineHeight: 1.55, color: 'marca.areia' }}>{texto}</Typography>
                  </Box>
                </Stack>
              ))}
            </Box>
            <Typography sx={{ mt: { xs: 4, sm: 5 }, pt: 3, borderTop: '1px solid rgba(246,242,236,.18)', fontSize: { xs: 16, sm: 18 }, lineHeight: 1.5 }}>
              <strong>Por exemplo:</strong> você recebe 5 peças, gosta de 2 e devolve 3. Paga só as 2.
            </Typography>
          </Box>
        </Revelar>

        <Box component="section" sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1.8fr)' }, gap: { xs: 2, md: 8 } }}>
          <Typography component="h2" sx={tituloSecao}>Dúvidas sobre o condicional</Typography>
          <Box>
            {duvidas.map(([pergunta, resposta]) => (
              <Accordion key={pergunta} disableGutters elevation={0} sx={{ bgcolor: 'transparent', borderBottom: 1, borderColor: 'divider', '&:before': { display: 'none' } }}>
                <AccordionSummary expandIcon={<ExpandMore />} sx={{ px: 0, minHeight: 60 }}><Typography component="span" sx={{ fontWeight: 700, color: 'marca.marrom-950' }}>{pergunta}</Typography></AccordionSummary>
                <AccordionDetails sx={{ px: 0, pt: 0, pb: 2.5 }}><Typography sx={{ lineHeight: 1.6, color: 'marca.marrom-900', maxWidth: 620 }}>{resposta}</Typography></AccordionDetails>
              </Accordion>
            ))}
          </Box>
        </Box>

        <Box component="section">
          <Typography component="h2" sx={tituloSecao}>Outras formas de comprar</Typography>
          <Box sx={{ mt: { xs: 3, sm: 4 }, display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' }, gap: { xs: 3, md: 5 } }}>
            <Servico icone={<LocalShippingOutlined />} titulo="Entrega">
              Envie a sacola como pedido e receba no seu endereço. {frete ? (frete.gratisAcima > 0 ? `O frete é ${brl(frete.valor)}, e grátis acima de ${brl(frete.gratisAcima)}.` : `O frete é ${brl(frete.valor)} por pedido.`) : 'O frete e o prazo são combinados antes da confirmação.'}
            </Servico>
            <Servico icone={<StorefrontOutlined />} titulo="Retirada na loja">
              Compre pelo site e busque na loja, em {cidade}, sem frete. Quem te atende avisa quando o pedido estiver separado.
            </Servico>
            <Servico icone={<ChatBubbleOutlined />} titulo="Atendimento pelo WhatsApp">
              Uma pessoa da loja cuida do seu pedido: tira dúvidas de tamanho e cor e combina o pagamento e a entrega.
            </Servico>
          </Box>
        </Box>

        <Box component="section" sx={{ borderRadius: { xs: 5, sm: 6 }, bgcolor: 'marca.bege', p: { xs: 3, sm: 6 }, display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 3, alignItems: { md: 'center' }, justifyContent: 'space-between' }}>
          <Box sx={{ maxWidth: 620 }}>
            <Typography component="h2" sx={tituloSecao}>Comprou e precisa trocar?</Typography>
            <Typography sx={{ mt: 1.5, lineHeight: 1.6, color: 'marca.marrom-900' }}>
              Chame quem te atende com o número do pedido. Os prazos e as condições estão em <LinkSimples href="/trocas" sx={{ fontWeight: 700, textDecoration: 'underline', textUnderlineOffset: 3 }}>Trocas e devoluções</LinkSimples>.
            </Typography>
          </Box>
          <Box sx={{ flexShrink: 0 }}>{botaoZap}</Box>
        </Box>
      </Box>
    </Moldura>
  );
}

/** Com acesso à loja, o topo e o rodapé de sempre. Sem acesso (catálogo privado), só a marca, a entrada e os dados legais. */
function Moldura({ children }: { children: ReactNode }) {
  const { loja, identidade, usuario } = usePage().props;
  if (loja) return <LojaLayout>{children}</LojaLayout>;
  return (
    <ComTema area="loja">
      <MovimentoLoja>
        <Box sx={{ bgcolor: 'background.paper', minHeight: '100dvh' }}>
          <Box sx={{ maxWidth: LARGURA, mx: 'auto', px: 'clamp(20px, 5vw, 72px)' }}>
            <Stack component="header" direction="row" sx={{ height: 80, alignItems: 'center', justifyContent: 'space-between', borderBottom: 1, borderColor: 'divider' }}>
              <LinkSimples href="/" sx={{ display: 'flex' }}><Box component="img" src={identidade.logo.url} alt={identidade.nome} sx={{ height: 44 }} /></LinkSimples>
              {!usuario && (
                <Stack direction="row" spacing={1}>
                  <Button href="/entrar">Entrar</Button>
                  <Button href="/cadastro" variant="outlined" sx={{ borderRadius: 2.5 }}>Criar conta</Button>
                </Stack>
              )}
            </Stack>
            <main>{children}</main>
            <Box component="footer" sx={{ mt: { xs: 8, sm: 11 }, pb: 4 }}><RodapeLegal /></Box>
          </Box>
        </Box>
      </MovimentoLoja>
    </ComTema>
  );
}

function Servico({ icone, titulo, children }: { icone: ReactNode; titulo: string; children: ReactNode }) {
  return (
    <Box sx={{ borderTop: 2, borderColor: 'marca.marrom-950', pt: 2.5 }}>
      <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', color: 'marca.marrom-950' }}>{icone}<Typography component="h3" sx={{ ...estiloTitulo, fontSize: 22 }}>{titulo}</Typography></Stack>
      <Typography sx={{ mt: 1.25, lineHeight: 1.6, color: 'marca.marrom-900' }}>{children}</Typography>
    </Box>
  );
}

/** Responde na hora se o condicional chega ao CEP (a mesma lista que a sacola confere). */
function ConsultaCep({ ceps, cidade }: { ceps: string[]; cidade: string }) {
  const [cep, setCep] = useState('');
  const [resposta, setResposta] = useState<'atende' | 'fora' | 'incompleto' | null>(null);
  return (
    <Box component="form" noValidate onSubmit={e => {
      e.preventDefault();
      setResposta(somenteDigitos(cep).length < 8 ? 'incompleto' : ceps.map(somenteDigitos).includes(somenteDigitos(cep)) ? 'atende' : 'fora');
    }} sx={{ borderRadius: { xs: 5, sm: 6 }, bgcolor: 'background.default', border: 1, borderColor: 'divider', p: { xs: 3, sm: 4 } }}>
      <Typography component="h2" sx={{ ...estiloTitulo, fontSize: 24 }}>Atende o meu endereço?</Typography>
      <Typography sx={{ mt: 0.5, fontSize: 14, color: 'text.secondary' }}>Digite seu CEP para saber se o condicional chega até você.</Typography>
      <Stack direction="row" spacing={1} sx={{ mt: 2.5, alignItems: 'flex-start' }}>
        <TextField label="CEP" value={cep} onChange={e => { setCep(formatarCep(e.target.value)); setResposta(null); }} error={resposta === 'incompleto'} helperText={resposta === 'incompleto' ? 'O CEP tem 8 números.' : undefined}
          fullWidth slotProps={{ htmlInput: { inputMode: 'numeric', autoComplete: 'postal-code' } }} />
        <Button type="submit" variant="contained" sx={{ ...botao, height: 40, flexShrink: 0 }}>Consultar</Button>
      </Stack>
      <Box aria-live="polite">
        {resposta === 'atende' && <Alert severity="success" sx={{ mt: 2 }}>Atende, sim! Monte a sacola e envie como condicional.</Alert>}
        {resposta === 'fora' && <Alert severity="info" sx={{ mt: 2 }}>O condicional ainda não chega a esse CEP, só em {cidade}. Você pode enviar como pedido e combinar a entrega.</Alert>}
      </Box>
    </Box>
  );
}
