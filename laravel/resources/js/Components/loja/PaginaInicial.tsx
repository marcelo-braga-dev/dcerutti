import type { ReactNode } from 'react';
import { usePage } from '@inertiajs/react';
import { motion } from 'motion/react';
import { Box, Stack, Typography } from '@mui/material';
import { ArrowForward, ChatBubbleOutlined, HomeOutlined, LocalShippingOutlined, NorthEast, VerifiedOutlined } from '@mui/icons-material';
import { brl } from '@/lib/dinheiro';
import { nomeComSlogan } from '@/lib/loja';
import { linkDe, preencher, SECOES_INICIO, textoBruto, type CampoImagem, type CampoTexto, type ConteudoInicio, type Secao } from '@/lib/conteudo-inicio';
import { FONTE_TITULO } from '@/tema/tema';
import { ImagemEditavel, LinkEditavel, SecaoEditavel, Texto, useEdicao } from './Editavel';
import { Escalonar, ItemEscalonado, Revelar, SUAVE } from './Movimento';
import { Trilho } from './Trilho';
import { estiloRotulo, estiloTitulo, FotoCheia, TituloSecao, Vitrine, type Cartao } from './Vitrine';

/** App\Services\Loja\PaginaInicial::dados. */
export type DadosInicio = {
  novidades: Cartao[]; imperdiveis: Cartao[]; promocoes: Cartao[];
  ofertas: { imperdivel: Oferta; promocoes: Oferta; maiorDesconto: number };
  modelos: number;
  categorias: { nome: string; slug: string; n: number; foto: string | null }[];
  marcas: { slug: string; nome: string; n: number; foto: string | null }[];
  faixas: { valor: string; rotulo: string; n: number }[];
  fotos: Record<CampoImagem, string | null>;
};
type Oferta = { n: number; desconto: number; fotos: string[] };

const escuro = { color: 'marca.creme' } as const;
const pilula = { height: { xs: 50, sm: 54 }, px: { xs: 2.5, sm: 3.5 }, display: 'inline-flex', alignItems: 'center', gap: 1, borderRadius: 2.5, fontWeight: 600, transition: 'transform .25s, box-shadow .25s', '&:hover': { transform: 'translateY(-2px)' } } as const;

/**
 * Página inicial da loja (docs/30). Textos, fotos do banner, links e seções vêm do conteúdo editável; no editor
 * (ProvedorEdicao) todas as seções aparecem e os textos e links ficam editáveis.
 */
export function PaginaInicial({ dados, conteudo }: { dados: DadosInicio; conteudo: ConteudoInicio }) {
  const { loja } = usePage().props;
  const editando = !!useEdicao();
  const cidade = (loja?.cidadeCondicional ?? '').split('/')[0];
  const parcelas = loja?.parcelas ?? 0;
  const vars = {
    cidade,
    frete: loja?.frete?.gratisAcima ? `Frete grátis acima de ${brl(loja.frete.gratisAcima)}.` : 'Entrega combinada com você.',
    parcelas: String(parcelas),
  };
  const t = (campo: CampoTexto) => { const bruto = textoBruto(conteudo, campo); return <Texto campo={campo} bruto={bruto} valor={preencher(bruto, vars)} />; };
  const ver = (s: Secao) => editando || !conteudo.ocultas.includes(s);
  const secao = (s: Secao, filho: ReactNode) => (ver(s) ? <SecaoEditavel key={s} secao={s} rotulo={SECOES_INICIO[s]}><Revelar>{filho}</Revelar></SecaoEditavel> : null);
  const l = (campo: string) => linkDe(conteudo, campo);
  const { ofertas } = dados;
  const temOfertas = ofertas.imperdivel.n + ofertas.promocoes.n > 0;
  const titulo = (tamanho: object) => ({ ...estiloTitulo, ...tamanho });
  const entrada = (campo: CampoImagem, rotulo: string, sx: object, i: number) => (
    <Entrada key={campo} href={l(campo)} rotulo={rotulo} titulo={t(campo as CampoTexto)} campo={campo} salva={conteudo.imagens[campo] ?? null} automatica={dados.fotos[campo]} sx={sx} atraso={0.15 + i * 0.08} />
  );

  return (
    <Box sx={{ pt: { xs: 1.5, sm: 3 }, display: 'grid', gap: { xs: 10, sm: 14 }, '& > *': { minWidth: 0 } }}>
      <Typography component="h1" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{nomeComSlogan()}, com estoque pronto em {cidade} (SC)</Typography>

      {/* Banner: mensagem da loja e as entradas por gênero (mosaico no computador, deslizando no celular). */}
      <Box component="section" sx={{ display: 'grid', gridTemplateColumns: { lg: '1.1fr 1fr' }, gap: { xs: 1.5, sm: 2 } }}>
        <Box className="loja-grao" sx={{ position: 'relative', overflow: 'hidden', borderRadius: { xs: 5, sm: 5 }, bgcolor: 'marca.marrom-950', ...escuro, p: { xs: 3.5, sm: 6, xl: 8 }, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 6, minHeight: { xs: '30rem', lg: 'min(78vh, 46rem)' } }}>
          <Box aria-hidden sx={{ position: 'absolute', right: '-12%', top: '-18%', width: '70%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(circle, rgba(109,64,42,.75), rgba(109,64,42,0) 65%)', filter: 'blur(20px)', animation: 'flutua 14s ease-in-out infinite alternate', '@keyframes flutua': { to: { transform: 'translate(-8%, 10%) scale(1.1)' } }, '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }} />
          <Box aria-hidden sx={{ position: 'absolute', left: '-20%', bottom: '-30%', width: '60%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(circle, rgba(221,205,179,.14), rgba(221,205,179,0) 65%)' }} />
          <Box sx={{ position: 'relative' }}>
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: SUAVE }}>
              <Stack direction="row" spacing={1} sx={{ display: 'inline-flex', alignItems: 'center', height: 34, px: 1.75, borderRadius: 2.5, bgcolor: 'rgba(246,242,236,.08)', border: '1px solid rgba(246,242,236,.14)', fontSize: '0.78rem', fontWeight: 500, color: 'marca.areia' }}>
                <Box sx={{ position: 'relative', width: 8, height: 8 }}>
                  <Box sx={{ position: 'absolute', inset: 0, borderRadius: '50%', bgcolor: 'success.light', animation: 'vivo 2s ease-out infinite', '@keyframes vivo': { '0%': { transform: 'scale(1)', opacity: 0.8 }, '100%': { transform: 'scale(2.6)', opacity: 0 } }, '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }} />
                  <Box sx={{ position: 'absolute', inset: 0, borderRadius: '50%', bgcolor: 'success.light' }} />
                </Box>
                {t('banner.selo')}
              </Stack>
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 28 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease: SUAVE, delay: 0.08 }}>
              <Typography sx={{ ...titulo({ fontSize: 'clamp(3rem, 1.6rem + 5.2vw, 6.25rem)' }), ...escuro, mt: 3.5, lineHeight: 0.92, letterSpacing: '-0.03em' }}>
                {t('banner.titulo')}<br /><Box component="em" sx={{ color: 'marca.areia', fontWeight: 400 }}>{t('banner.destaque')}</Box>
              </Typography>
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: SUAVE, delay: 0.2 }}>
              <Typography sx={{ mt: 3.5, color: 'rgba(221,205,179,.9)', maxWidth: 460, fontSize: { xs: '1rem', sm: '1.1rem' }, lineHeight: 1.65 }}>{t('banner.texto')}</Typography>
              <Stack direction="row" useFlexGap sx={{ mt: 4.5, flexWrap: 'wrap', gap: 1.5 }}>
                <LinkEditavel campo="banner.botao1" rotulo="Botão principal do banner" href={l('banner.botao1')} sx={{ ...pilula, display: 'inline-flex', bgcolor: 'marca.creme', color: 'marca.marrom-950', boxShadow: '0 12px 30px -12px rgba(0,0,0,.5)', '&:hover .seta': { transform: 'translateX(4px)' } }}>
                  {t('banner.botao1')}<ArrowForward className="seta" sx={{ fontSize: 17, transition: 'transform .25s' }} />
                </LinkEditavel>
                {temOfertas && (
                  <LinkEditavel campo="banner.botao2" rotulo="Segundo botão do banner" href={l('banner.botao2')} sx={{ ...pilula, display: 'inline-flex', border: '1px solid rgba(246,242,236,.3)', ...escuro, '&:hover': { bgcolor: 'rgba(246,242,236,.08)', transform: 'translateY(-2px)' } }}>{t('banner.botao2')}</LinkEditavel>
                )}
              </Stack>
            </motion.div>
          </Box>
          <Escalonar style={{ position: 'relative' }}>
            <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 2, pt: 3.5, m: 0, borderTop: '1px solid rgba(246,242,236,.15)', maxWidth: 540 }}>
              <ItemEscalonado><Numero valor={`${dados.modelos}+`} rotulo="modelos prontos" /></ItemEscalonado>
              <ItemEscalonado><Numero valor={ofertas.maiorDesconto ? `−${ofertas.maiorDesconto}%` : '100%'} rotulo={ofertas.maiorDesconto ? 'de desconto, até' : 'peças originais'} /></ItemEscalonado>
              <ItemEscalonado><Numero valor={parcelas > 1 ? `${parcelas}x` : 'Grátis'} rotulo={parcelas > 1 ? 'para parcelar' : 'para provar em casa'} /></ItemEscalonado>
            </Box>
          </Escalonar>
        </Box>
        <Box sx={{ display: { xs: 'flex', lg: 'grid' }, gridTemplateColumns: '1fr 1fr', gridTemplateRows: '1fr 1fr', gap: { xs: 1.5, sm: 2 }, overflowX: { xs: 'auto', lg: 'visible' }, scrollSnapType: 'x mandatory', scrollbarWidth: 'none', mx: { xs: -2, sm: -4, lg: 0 }, px: { xs: 2, sm: 4, lg: 0 } }}>
          {entrada('banner.feminino', 'Card Feminino do banner', { flex: { xs: '0 0 78%', sm: '0 0 46%' }, aspectRatio: { xs: '4 / 5', lg: 'auto' }, gridRow: { lg: 'span 2' }, scrollSnapAlign: 'start' }, 0)}
          {entrada('banner.masculino', 'Card Masculino do banner', { flex: { xs: '0 0 78%', sm: '0 0 46%' }, aspectRatio: { xs: '4 / 5', lg: 'auto' }, scrollSnapAlign: 'start' }, 1)}
          {entrada('banner.novidades', 'Card Novidades do banner', { flex: { xs: '0 0 78%', sm: '0 0 46%' }, aspectRatio: { xs: '4 / 5', lg: 'auto' }, scrollSnapAlign: 'start' }, 2)}
        </Box>
      </Box>

      {ver('confianca') && (
        <SecaoEditavel secao="confianca" rotulo={SECOES_INICIO.confianca}>
          <Escalonar style={{ marginTop: -56 }}>
            <Box component="ul" sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(4, 1fr)' }, gap: { xs: 1, sm: 1.5 } }}>
              {([['1', 'Card Prove em casa', <HomeOutlined key="i" />], ['2', 'Card Atendimento humano', <ChatBubbleOutlined key="i" />], ['3', 'Card Peças originais', <VerifiedOutlined key="i" />], ['4', 'Card Pronta-entrega', <LocalShippingOutlined key="i" />]] as const).map(([n, rotulo, icone]) => (
                <Box component="li" key={n} sx={{ minWidth: 0 }}>
                  <ItemEscalonado style={{ height: '100%' }}>
                    <LinkEditavel campo={`confianca.${n}`} rotulo={rotulo} posicao="dentro" href={l(`confianca.${n}`)}
                      sx={{ height: '100%', display: 'flex', flexDirection: { xs: 'column', sm: 'row' }, gap: 1.5, p: { xs: 2, sm: 2.5 }, borderRadius: 5, bgcolor: 'rgba(255,253,249,.88)', backdropFilter: 'blur(14px)', border: 1, borderColor: 'divider', boxShadow: '0 18px 40px -28px rgba(46,37,32,.5)', transition: 'transform .3s, box-shadow .3s', '&:hover': { transform: 'translateY(-3px)', boxShadow: '0 24px 44px -26px rgba(46,37,32,.55)' } }}>
                      <Box sx={{ width: 46, height: 46, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: '50%', bgcolor: 'marca.bege', color: 'secondary.main' }}>{icone}</Box>
                      <Box><Typography sx={{ fontSize: 14, fontWeight: 700, color: 'marca.marrom-950' }}>{t(`confianca.${n}.titulo` as CampoTexto)}</Typography><Typography sx={{ fontSize: { xs: 12, sm: '0.82rem' }, color: 'text.secondary', mt: 0.5, lineHeight: 1.4 }}>{t(`confianca.${n}.texto` as CampoTexto)}</Typography></Box>
                    </LinkEditavel>
                  </ItemEscalonado>
                </Box>
              ))}
            </Box>
          </Escalonar>
        </SecaoEditavel>
      )}

      {dados.categorias.length > 0 && secao('categorias', (
        <Box component="section">
          <Trilho rotulo="Categorias" larguras={{ xs: '42%', sm: '28%', md: '22%', lg: '15.8%' }} espaco={{ xs: 10, sm: 14, lg: 18 }}
            cabecalho={setas => <TituloSecao sobre={t('categorias.sobre')} titulo={t('categorias.titulo')} link={l('categorias.link')} rotuloLink="Ver todas" setas={setas} extra={<LinkCampo campo="categorias.link" rotulo="Ver todas as categorias" />} />}
            itens={dados.categorias.map(c => ({
              chave: c.slug,
              no: (
                <LinkEditavel campo={`categoria.${c.slug}`} rotulo={`Categoria ${c.nome}`} posicao="dentro" href={l(`categoria.${c.slug}`)}
                  sx={{ display: 'block', position: 'relative', aspectRatio: '3 / 4', borderRadius: 5, overflow: 'hidden', bgcolor: 'marca.bege', '&:hover .zoom': { transform: 'scale(1.08)' }, '&:hover .seta-cat': { opacity: 1, transform: 'none' } }}>
                  <FotoCheia src={c.foto} className="zoom" sx={{ transition: 'transform .8s cubic-bezier(.2,.8,.2,1)' }} />
                  <Box aria-hidden sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(46,37,32,.78), rgba(46,37,32,0) 55%)' }} />
                  <Box className="seta-cat" sx={{ position: 'absolute', right: 10, top: 10, width: 34, height: 34, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'rgba(255,253,249,.92)', color: 'marca.marrom-950', opacity: 0, transform: 'translateY(-6px)', transition: 'all .3s' }}><NorthEast sx={{ fontSize: 16 }} /></Box>
                  <Box sx={{ position: 'absolute', left: 14, right: 14, bottom: 12 }}>
                    <Typography sx={{ fontFamily: FONTE_TITULO, fontSize: { xs: '1.15rem', sm: '1.35rem' }, color: 'marca.creme', lineHeight: 1.1 }}>{c.nome}</Typography>
                    <Typography sx={{ fontSize: 12, color: 'marca.areia', mt: 0.25 }}>{c.n} peças</Typography>
                  </Box>
                </LinkEditavel>
              ),
            }))} />
        </Box>
      ))}

      {dados.novidades.length > 0 && secao('novidades', <Vitrine titulo={t('novidades.titulo')} sobre={t('novidades.sobre')} produtos={dados.novidades} parcelas={parcelas} link={l('novidades.link')} extra={<LinkCampo campo="novidades.link" rotulo="Ver tudo de Novidades" />} />)}

      {temOfertas && secao('ofertas', (
        <Box component="section" sx={{ display: 'grid', gap: { xs: 1.5, sm: 2 }, gridTemplateColumns: { md: ofertas.imperdivel.n && ofertas.promocoes.n ? '1fr 1fr' : '1fr' } }}>
          {ofertas.imperdivel.n > 0 && <FaixaOferta campo="ofertas.imperdivel" rotulo="Faixa Imperdível" href={l('ofertas.imperdivel')} vermelha sobre={t('ofertas.imperdivel.sobre')} titulo={t('ofertas.imperdivel.titulo')} botao={t('ofertas.botao')} texto={t('ofertas.imperdivel.texto')} o={ofertas.imperdivel} />}
          {ofertas.promocoes.n > 0 && <FaixaOferta campo="ofertas.promocoes" rotulo="Faixa Promoções" href={l('ofertas.promocoes')} sobre={t('ofertas.promocoes.sobre')} titulo={t('ofertas.promocoes.titulo')} botao={t('ofertas.botao')} texto={t('ofertas.promocoes.texto')} o={ofertas.promocoes} />}
        </Box>
      ))}

      {dados.imperdiveis.length > 0 && secao('imperdivel', (
        <Box sx={{ borderRadius: { xs: 5, sm: 5 }, bgcolor: 'marca.creme', px: { xs: 2, sm: 4, lg: 6 }, py: { xs: 5, sm: 7 }, mx: { xs: -1, sm: 0 } }}>
          <Vitrine titulo={t('imperdivel.titulo')} sobre={t('imperdivel.sobre')} produtos={dados.imperdiveis} parcelas={parcelas} link={l('imperdivel.link')} extra={<LinkCampo campo="imperdivel.link" rotulo="Ver tudo de Imperdível" />} />
        </Box>
      ))}

      {secao('condicional', (
        <Box component="section" sx={{ position: 'relative', overflow: 'hidden', borderRadius: { xs: 5, sm: 5 }, bgcolor: 'marca.bege', p: { xs: 3.5, sm: 6, xl: 8 }, display: 'grid', gridTemplateColumns: { lg: '1fr 1.4fr' }, gap: { xs: 5, lg: 8 }, alignItems: 'center' }}>
          <Box aria-hidden sx={{ position: 'absolute', right: -80, bottom: -120, width: 360, height: 360, borderRadius: '50%', border: '1px solid', borderColor: 'marca.borda-forte', opacity: 0.6 }} />
          <Box sx={{ position: 'relative' }}>
            <Typography sx={estiloRotulo}>{t('condicional.sobre')}</Typography>
            <Typography component="h2" sx={{ ...titulo({ fontSize: 'clamp(2.25rem, 1.5rem + 2.6vw, 3.75rem)' }), mt: 1.5, lineHeight: 1 }}>{t('condicional.titulo')}<br /><Box component="em" sx={{ color: 'secondary.main' }}>{t('condicional.destaque')}</Box></Typography>
            <Typography sx={{ mt: 2.5, color: 'marca.marrom-900', maxWidth: 440, lineHeight: 1.65, fontSize: '1.02rem' }}>{t('condicional.texto')}</Typography>
            <LinkEditavel campo="condicional.botao" rotulo="Botão do Prove em casa" href={l('condicional.botao')} sx={{ ...pilula, display: 'inline-flex', mt: 4, bgcolor: 'marca.marrom-950', ...escuro, boxShadow: '0 14px 30px -14px rgba(46,37,32,.6)', '&:hover .seta': { transform: 'translateX(4px)' } }}>
              {t('condicional.botao')}<ArrowForward className="seta" sx={{ fontSize: 17, transition: 'transform .25s' }} />
            </LinkEditavel>
          </Box>
          <Escalonar>
            <Box component="ol" sx={{ position: 'relative', m: 0, p: 0, listStyle: 'none', display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: { xs: 1.5, sm: 2 } }}>
              {([1, 2, 3, 4] as const).map(n => (
                <Box component="li" key={n} sx={{ minWidth: 0 }}>
                  <ItemEscalonado style={{ height: '100%' }}>
                    <Box sx={{ height: '100%', bgcolor: 'background.paper', borderRadius: 5, p: { xs: 2.5, sm: 3 }, display: { xs: 'flex', sm: 'block' }, gap: 2, alignItems: 'center', boxShadow: '0 16px 36px -28px rgba(46,37,32,.5)' }}>
                      <Box sx={{ width: 44, height: 44, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: '50%', bgcolor: 'marca.marrom-950', color: 'marca.creme', fontFamily: FONTE_TITULO, fontSize: 20 }}>{n}</Box>
                      <Box>
                        <Typography sx={{ mt: { sm: 2 }, fontWeight: 700, color: 'marca.marrom-950' }}>{t(`condicional.${n}.titulo`)}</Typography>
                        <Typography sx={{ mt: 0.5, fontSize: 14, color: 'text.secondary', lineHeight: 1.4 }}>{t(`condicional.${n}.texto`)}</Typography>
                      </Box>
                    </Box>
                  </ItemEscalonado>
                </Box>
              ))}
            </Box>
          </Escalonar>
        </Box>
      ))}

      {dados.promocoes.length > 0 && secao('promocoes', <Vitrine titulo={t('promocoes.titulo')} sobre={t('promocoes.sobre')} produtos={dados.promocoes} parcelas={parcelas} link={l('promocoes.link')} extra={<LinkCampo campo="promocoes.link" rotulo="Ver tudo de Promoções" />} />)}

      {dados.faixas.length > 1 && secao('precos', (
        <Box component="section">
          <TituloSecao sobre={t('precos.sobre')} titulo={t('precos.titulo')} />
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(4, 1fr)' }, gap: { xs: 1.5, sm: 2 } }}>
            {dados.faixas.map(f => (
              <LinkEditavel key={f.valor} campo={`preco.${f.valor}`} rotulo={`Card de preço ${f.rotulo}`} href={l(`preco.${f.valor}`)}
                sx={{ position: 'relative', overflow: 'hidden', isolation: 'isolate', borderRadius: 5, border: 1, borderColor: 'divider', bgcolor: 'marca.creme', p: { xs: 2.5, sm: 3.5 }, minHeight: { sm: 180 }, display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
                  '&::before': { content: '""', position: 'absolute', inset: 0, zIndex: -1, bgcolor: 'marca.marrom-950', transform: 'translateY(101%)', transition: 'transform .45s cubic-bezier(.2,.8,.2,1)' },
                  '&:hover::before': { transform: 'none' }, '& *': { transition: 'color .3s' }, '&:hover *': { color: 'marca.creme' }, '&:hover .seta': { transform: 'translateX(6px)' } }}>
                <Typography sx={{ fontSize: 12, fontWeight: 600, color: 'text.secondary' }}>{f.n} {f.n === 1 ? 'modelo' : 'modelos'}</Typography>
                <Box>
                  <Typography sx={{ ...titulo({ fontSize: { xs: '1.5rem', sm: '2rem' } }), mt: 1, lineHeight: 1.05 }}>{f.rotulo}</Typography>
                  <ArrowForward className="seta" sx={{ mt: 1.5, color: 'marca.marrom-950', transition: 'transform .3s, color .3s' }} />
                </Box>
              </LinkEditavel>
            ))}
          </Box>
        </Box>
      ))}

      {dados.marcas.length > 1 && secao('marcas', (
        <Box component="section">
          <TituloSecao sobre={t('marcas.sobre')} titulo={t('marcas.titulo')} />
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', lg: 'repeat(4, 1fr)' }, gap: { xs: 1.5, sm: 2 } }}>
            {dados.marcas.map(m => (
              <LinkEditavel key={m.slug} campo={`marca.${m.slug}`} rotulo={`Marca ${m.nome}`} posicao="dentro" href={l(`marca.${m.slug}`)} sx={{ position: 'relative', aspectRatio: '4 / 3', borderRadius: 5, overflow: 'hidden', bgcolor: 'marca.marrom-950', '&:hover .zoom': { transform: 'scale(1.06)', opacity: 0.9 } }}>
                <FotoCheia src={m.foto} className="zoom" sx={{ opacity: 0.7, transition: 'all .8s cubic-bezier(.2,.8,.2,1)' }} />
                <Box sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(46,37,32,.85), rgba(46,37,32,.15), transparent)' }} />
                <Box sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, p: { xs: 2, sm: 2.5 }, ...escuro }}>
                  <Typography sx={{ fontFamily: FONTE_TITULO, fontSize: { xs: '1.3rem', sm: '1.7rem' }, ...escuro, lineHeight: 1.05 }}>{m.nome}</Typography>
                  <Typography sx={{ fontSize: 14, color: 'marca.areia' }}>{m.n} modelos</Typography>
                </Box>
              </LinkEditavel>
            ))}
          </Box>
        </Box>
      ))}
    </Box>
  );
}

/** No editor, o botão de trocar o destino do "Ver tudo" de uma seção (fora do editor, nada). */
function LinkCampo({ campo, rotulo }: { campo: string; rotulo: string }) {
  const e = useEdicao();
  if (!e) return null;
  return <LinkEditavel campo={campo} rotulo={rotulo} posicao="lado" href=""><Box sx={{ width: 0, height: 28 }} /></LinkEditavel>;
}

function Numero({ valor, rotulo }: { valor: string; rotulo: string }) {
  return (
    <Box>
      <Box component="dt" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{rotulo}</Box>
      <Box component="dd" sx={{ m: 0, fontFamily: FONTE_TITULO, fontSize: { xs: '1.75rem', sm: '2.25rem' }, fontWeight: 500, letterSpacing: '-0.02em', color: 'marca.creme', lineHeight: 1 }}>{valor}</Box>
      <Box component="dd" sx={{ m: 0, fontSize: 12, color: 'rgba(221,205,179,.8)', mt: 0.75 }}>{rotulo}</Box>
    </Box>
  );
}

function Entrada({ href, rotulo, titulo, campo, salva, automatica, sx, atraso }: { href: string; rotulo: string; titulo: ReactNode; campo: CampoImagem; salva: string | null; automatica: string | null; sx?: object; atraso: number }) {
  return (
    <LinkEditavel campo={campo} rotulo={rotulo} posicao="seta" href={href}
      sx={{ position: 'relative', overflow: 'hidden', borderRadius: { xs: 5, sm: 5 }, bgcolor: 'marca.bege', animation: 'entrada-sobe .9s cubic-bezier(.2,.8,.2,1) both', animationDelay: `${atraso}s`, '@keyframes entrada-sobe': { from: { opacity: 0, transform: 'translateY(24px) scale(.98)' } }, '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
        '&:hover .zoom': { transform: 'scale(1.06)' }, '&:hover .seta-entrada': { bgcolor: 'marca.marrom-950', color: 'marca.creme', transform: 'rotate(-45deg)' }, ...sx }}>
      <ImagemEditavel campo={campo} salva={salva} automatica={automatica} sx={{ transition: 'transform 1s cubic-bezier(.2,.8,.2,1)' }} />
      <Box sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(46,37,32,.72), rgba(46,37,32,0) 52%)', pointerEvents: 'none' }} />
      <Stack direction="row" sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, p: { xs: 2.25, sm: 3 }, alignItems: 'flex-end', justifyContent: 'space-between', gap: 1 }}>
        <Typography sx={{ fontFamily: FONTE_TITULO, fontSize: 'clamp(1.6rem, 1.1rem + 1.6vw, 2.6rem)', color: 'marca.creme', lineHeight: 1 }}>{titulo}</Typography>
        <Box className="seta-entrada" sx={{ width: { xs: 42, sm: 52 }, height: { xs: 42, sm: 52 }, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: '50%', bgcolor: 'background.paper', color: 'marca.marrom-950', transition: 'all .35s cubic-bezier(.2,.8,.2,1)' }}><ArrowForward /></Box>
      </Stack>
    </LinkEditavel>
  );
}

function FaixaOferta({ campo, rotulo, href, vermelha = false, sobre, titulo, texto, botao, o }: { campo: string; rotulo: string; href: string; vermelha?: boolean; sobre: ReactNode; titulo: ReactNode; texto: ReactNode; botao: ReactNode; o: Oferta }) {
  const cor = vermelha ? 'imperdivel.contrastText' : 'marca.marrom-950';
  return (
    <LinkEditavel campo={campo} rotulo={rotulo} posicao="dentro" href={href}
      sx={{ position: 'relative', overflow: 'hidden', borderRadius: { xs: 5, sm: 5 }, p: { xs: 3.5, sm: 5 }, minHeight: 280, display: 'grid', gridTemplateColumns: '1fr auto', gap: 3, alignItems: 'center', bgcolor: vermelha ? 'imperdivel.main' : 'marca.creme', border: vermelha ? 0 : 1, borderColor: 'divider', color: cor,
        '&:hover .leque-0': { transform: 'rotate(-12deg) translateX(-10px)' }, '&:hover .leque-1': { transform: 'rotate(10deg) translateX(10px)' }, '&:hover .botao-oferta': { gap: 1.5 } }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ ...estiloRotulo, color: vermelha ? 'rgba(255,255,255,.8)' : 'secondary.main' }}>{sobre}</Typography>
        <Typography sx={{ ...estiloTitulo, fontSize: 'clamp(2.25rem, 1.6rem + 2vw, 3.5rem)', mt: 1, color: cor, lineHeight: 1 }}>{titulo}</Typography>
        <Typography sx={{ mt: 1.25, fontSize: { xs: '1.25rem', sm: '1.6rem' }, fontWeight: 800, color: cor, letterSpacing: '-0.01em' }}>{o.desconto ? `até −${o.desconto}%` : `${o.n} peças`}</Typography>
        <Typography sx={{ mt: 1.5, fontSize: 14, maxWidth: 320, lineHeight: 1.6, color: vermelha ? 'rgba(255,255,255,.85)' : 'text.secondary' }}>{texto}</Typography>
        <Box className="botao-oferta" sx={{ mt: 3, height: 46, px: 2.75, display: 'inline-flex', alignItems: 'center', gap: 1, borderRadius: 2.5, fontSize: 14, fontWeight: 600, transition: 'gap .3s', bgcolor: vermelha ? 'imperdivel.contrastText' : 'marca.marrom-950', color: vermelha ? 'imperdivel.main' : 'marca.creme' }}>{botao}<ArrowForward sx={{ fontSize: 16 }} /></Box>
      </Box>
      <Box sx={{ display: { xs: 'none', sm: 'flex' }, pr: 1 }}>
        {o.fotos.map((f, i) => (
          <Box key={f} className={`leque-${i}`} sx={{ position: 'relative', width: { sm: 118, xl: 150 }, aspectRatio: '3 / 4', borderRadius: 4, overflow: 'hidden', bgcolor: 'marca.bege', boxShadow: '0 20px 40px -18px rgba(0,0,0,.45)', ml: i ? -5 : 0, transform: `rotate(${i ? 6 : -6}deg)`, transition: 'transform .5s cubic-bezier(.2,.8,.2,1)', border: '4px solid', borderColor: vermelha ? 'imperdivel.main' : 'marca.creme' }}>
            <FotoCheia src={f} />
          </Box>
        ))}
      </Box>
    </LinkEditavel>
  );
}
