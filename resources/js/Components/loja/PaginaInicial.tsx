import { useState, type ReactNode } from 'react';
import { usePage } from '@inertiajs/react';
import { AnimatePresence, motion } from 'motion/react';
import { Box, Stack, Typography } from '@mui/material';
import type { Theme } from '@mui/material/styles';
import { ArrowForward, ChatBubbleOutlined, Check, HomeOutlined, Instagram, LocalShippingOutlined, NorthEast, VerifiedOutlined, WhatsApp } from '@mui/icons-material';
import { brl } from '@/lib/dinheiro';
import { linkWhatsApp } from '@/lib/whatsapp';
import { linkDe, preencher, SECOES_INICIO, TEXTOS_INICIO, textoBruto, type CampoImagem, type CampoTexto, type ConteudoInicio, type Secao } from '@/lib/conteudo-inicio';
import { FONTE_TITULO } from '@/tema/tema';
import { ImagemEditavel, LinkEditavel, SecaoEditavel, Texto, useEdicao } from './Editavel';
import { Escalonar, ItemEscalonado, Revelar, SUAVE } from './Movimento';
import { LinkSimples } from './LinkSimples';
import { Trilho } from './Trilho';
import { CartaoProduto, estiloRotulo, estiloTitulo, FotoCheia, TituloSecao, Vitrine, type Cartao } from './Vitrine';

/** App\Services\Loja\PaginaInicial::dados. */
export type DadosInicio = {
  novidades: Cartao[]; imperdiveis: Cartao[]; promocoes: Cartao[]; maisPedidos?: Cartao[];
  generos?: { feminino: number; masculino: number };
  ofertas: { imperdivel: Oferta; promocoes: Oferta; maiorDesconto: number };
  modelos: number;
  categorias: { nome: string; slug: string; n: number; foto: string | null }[];
  marcas: { slug: string; nome: string; n: number; foto: string | null }[];
  faixas: { valor: string; rotulo: string; n: number }[];
  fotos: Record<CampoImagem, string | null>;
};
type Oferta = { n: number; desconto: number; fotos: string[] };

const escuro = { color: 'marca.creme' } as const;
const pilula = { flex: { xs: '1 1 100%', sm: '0 0 auto' }, height: { xs: 52, sm: 54 }, px: { xs: 2.5, sm: 3.25 }, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 1, borderRadius: 999, fontWeight: 600, fontSize: { xs: 15, sm: 16 }, whiteSpace: 'nowrap', transition: 'transform .25s, box-shadow .25s, background-color .25s', '&:hover': { transform: 'translateY(-2px)' }, '&:hover .seta': { transform: 'translateX(4px)' } } as const;
const seta = <ArrowForward className="seta" sx={{ fontSize: 18, transition: 'transform .25s' }} />;
const escondido = { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const;
const anel = (t: Theme) => `conic-gradient(from 210deg, ${t.palette.secondary.main}, ${t.palette.marca.areia}, ${t.palette.imperdivel.main}, ${t.palette.secondary.main})`;

/**
 * Página inicial da loja (docs/30). Banner imersivo com as fotos trocando como "stories", vantagens, categorias em
 * círculos, novidades, ofertas, vitrine em abas (mais pedidos, imperdível, promoções), prove em casa, preço, marcas e
 * contato. Textos, fotos, links e seções vêm do conteúdo editável; no editor (ProvedorEdicao) tudo aparece e fica editável.
 */
export function PaginaInicial({ dados, conteudo }: { dados: DadosInicio; conteudo: ConteudoInicio }) {
  const { loja, identidade } = usePage().props;
  const edicao = useEdicao();
  const editando = !!edicao;
  const cidade = (loja?.cidadeCondicional ?? '').split('/')[0];
  const parcelas = loja?.parcelas ?? 0;
  const vars = {
    cidade,
    frete: loja?.frete?.gratisAcima ? `Frete grátis acima de ${brl(loja.frete.gratisAcima)}.` : 'Entrega combinada com você.',
    parcelas: String(parcelas),
    modelos: String(dados.modelos),
  };
  const t = (campo: CampoTexto) => { const bruto = textoBruto(conteudo, campo); return <Texto campo={campo} bruto={bruto} valor={preencher(bruto, vars)} />; };
  /** O texto pronto, como string (rótulos de botões e abas, que não são editáveis no lugar). */
  const valor = (campo: CampoTexto) => preencher(edicao ? edicao.conteudo.textos[campo] ?? TEXTOS_INICIO[campo] : textoBruto(conteudo, campo), vars);
  const ver = (s: Secao) => editando || !conteudo.ocultas.includes(s);
  const secao = (s: Secao, filho: ReactNode) => (ver(s) ? <SecaoEditavel key={s} secao={s} rotulo={SECOES_INICIO[s]}><Revelar>{filho}</Revelar></SecaoEditavel> : null);
  const l = (campo: string) => linkDe(conteudo, campo);
  const zap = loja?.whatsapp ? linkWhatsApp(loja.whatsapp, `Olá! Vim pelo site da ${identidade.nome}.`) : '';
  const insta = loja?.instagram ? `https://instagram.com/${loja.instagram}` : '';
  const { ofertas } = dados;
  const temOfertas = ofertas.imperdivel.n + ofertas.promocoes.n > 0;
  const maisPedidos = dados.maisPedidos ?? [];


  const abas: Aba[] = [
    { secao: 'maisPedidos' as const, produtos: maisPedidos, link: '' },
    { secao: 'imperdivel' as const, produtos: dados.imperdiveis, link: l('imperdivel.link') },
    { secao: 'promocoes' as const, produtos: dados.promocoes, link: l('promocoes.link') },
  ].filter(a => a.produtos.length > 0 && ver(a.secao)).map(a => ({
    ...a, rotulo: valor(`${a.secao}.titulo`), titulo: t(`${a.secao}.titulo`), sobre: t(`${a.secao}.sobre`),
  }));

  return (
    <Box sx={{ display: 'grid', gap: { xs: 9, sm: 13 }, '& > *': { minWidth: 0 } }}>
      {/* Banner e vantagens, colados. */}
      <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: { xs: 1.5, sm: 2 }, minWidth: 0 }}>
        <Heroi
          selo={t('banner.selo')} titulo={t('banner.titulo')} destaque={t('banner.destaque')} texto={t('banner.texto')}
          botoes={<>
            <LinkEditavel campo="banner.botao1" rotulo="Botão principal do banner" href={l('banner.botao1')} sx={{ ...pilula, flex: '0 0 auto', display: 'inline-flex', height: { xs: 46, sm: 54 }, bgcolor: 'marca.marrom-950', color: 'marca.creme', boxShadow: '0 14px 30px -16px rgba(46,37,32,.7)' }}>{t('banner.botao1')}{seta}</LinkEditavel>
            {temOfertas && (
              <LinkEditavel campo="banner.botao2" rotulo="Segundo botão do banner" href={l('banner.botao2')} sx={{ ...pilula, flex: '0 0 auto', display: 'inline-flex', height: { xs: 46, sm: 54 }, color: 'marca.marrom-950', bgcolor: 'rgba(255,253,249,.6)', border: 1, borderColor: 'marca.borda-forte', backdropFilter: 'blur(8px)', '&:hover': { bgcolor: 'background.paper', transform: 'translateY(-2px)' } }}>
                {t('banner.botao2')}{ofertas.maiorDesconto > 0 && <Box component="span" sx={{ px: 1, py: 0.25, borderRadius: 999, bgcolor: 'imperdivel.main', color: '#fff', fontSize: 12, fontWeight: 700 }}>−{ofertas.maiorDesconto}%</Box>}
              </LinkEditavel>
            )}
          </>}
          fatos={[`${dados.modelos} modelos prontos`, `Prove em casa em ${cidade}`, 'Atendimento no WhatsApp']}
          paineis={(['banner.feminino', 'banner.novidades', 'banner.masculino'] as const).map(campo => ({
            campo, titulo: t(campo), rotulo: valor(campo), sobre: t(`${campo}.sobre`), href: l(campo), salva: conteudo.imagens[campo] ?? null, automatica: dados.fotos[campo],
            n: campo === 'banner.feminino' ? dados.generos?.feminino : campo === 'banner.masculino' ? dados.generos?.masculino : dados.novidades.length || undefined,
          }))} />

        {ver('confianca') && (
          <SecaoEditavel secao="confianca" rotulo={SECOES_INICIO.confianca}>
            <Vantagens editando={editando} itens={([['1', 'Card Prove em casa', <HomeOutlined key="i" />], ['2', 'Card Atendimento humano', <ChatBubbleOutlined key="i" />], ['3', 'Card Peças originais', <VerifiedOutlined key="i" />], ['4', 'Card Pronta-entrega', <LocalShippingOutlined key="i" />]] as const).map(([n, rotulo, icone]) => ({
              n, rotulo, icone, href: l(`confianca.${n}`), titulo: t(`confianca.${n}.titulo` as CampoTexto), texto: t(`confianca.${n}.texto` as CampoTexto),
            }))} />
          </SecaoEditavel>
        )}
      </Box>

      {dados.categorias.length > 0 && secao('categorias', (
        <Box component="section">
          <TituloSecao sobre={t('categorias.sobre')} titulo={t('categorias.titulo')} link={l('categorias.link')} rotuloLink="Ver todas" extra={<LinkCampo campo="categorias.link" rotulo="Ver todas as categorias" />} />
          <Box component="ul" aria-label="Categorias" sx={{ m: 0, p: 0, pb: 1, listStyle: 'none', display: 'flex', gap: { xs: 1.75, sm: 2.5, lg: 3 }, overflowX: 'auto', scrollSnapType: 'x proximity', scrollPaddingInline: { xs: 'var(--loja-margem)', lg: 0 }, scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' }, mx: { xs: 'calc(var(--loja-margem) * -1)', lg: 0 }, px: { xs: 'var(--loja-margem)', lg: 0 } }}>
            {dados.categorias.map(c => (
              <Box component="li" key={c.slug} sx={{ flex: '0 0 auto', scrollSnapAlign: 'start' }}>
                <LinkEditavel campo={`categoria.${c.slug}`} rotulo={`Categoria ${c.nome}`} posicao="dentro" href={l(`categoria.${c.slug}`)}
                  sx={{ display: 'block', width: { xs: 86, sm: 108, lg: 124 }, textAlign: 'center', color: 'inherit', textDecoration: 'none', '&:hover .zoom': { transform: 'scale(1.1)' }, '&:hover .anel': { transform: 'rotate(40deg)' }, '&:focus-visible .circulo': { outline: '2px solid', outlineColor: 'marca.marrom-950', outlineOffset: 3 } }}>
                  <Box className="circulo" sx={{ position: 'relative', aspectRatio: '1', borderRadius: '50%', p: '3px' }}>
                    <Box className="anel" aria-hidden sx={{ position: 'absolute', inset: 0, borderRadius: '50%', background: anel, transition: 'transform .8s cubic-bezier(.2,.8,.2,1)' }} />
                    <Box sx={{ position: 'relative', width: '100%', height: '100%', borderRadius: '50%', overflow: 'hidden', border: '3px solid', borderColor: 'background.paper', bgcolor: 'marca.bege' }}>
                      <FotoCheia src={c.foto} className="zoom" sizes="130px" sx={{ transition: 'transform .8s cubic-bezier(.2,.8,.2,1)', objectPosition: 'center 20%' }} />
                    </Box>
                  </Box>
                  <Typography sx={{ mt: 1.25, fontSize: { xs: 13, sm: 14 }, fontWeight: 600, color: 'marca.marrom-950', lineHeight: 1.2 }}>{c.nome}</Typography>
                  <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.25 }}>{c.n} peças</Typography>
                </LinkEditavel>
              </Box>
            ))}
          </Box>
        </Box>
      ))}

      {dados.novidades.length > 0 && secao('novidades', <Vitrine titulo={t('novidades.titulo')} sobre={t('novidades.sobre')} produtos={dados.novidades} parcelas={parcelas} link={l('novidades.link')} extra={<LinkCampo campo="novidades.link" rotulo="Ver tudo de Novidades" />} />)}

      {temOfertas && secao('ofertas', (
        <Box component="section" aria-label="Ofertas" sx={{ display: 'grid', gap: { xs: 1.5, sm: 2 }, gridTemplateColumns: { md: ofertas.imperdivel.n && ofertas.promocoes.n ? '1fr 1fr' : '1fr' } }}>
          {ofertas.imperdivel.n > 0 && <FaixaOferta campo="ofertas.imperdivel" rotulo="Faixa Imperdível" href={l('ofertas.imperdivel')} vermelha sobre={t('ofertas.imperdivel.sobre')} titulo={t('ofertas.imperdivel.titulo')} botao={t('ofertas.botao')} texto={t('ofertas.imperdivel.texto')} o={ofertas.imperdivel} />}
          {ofertas.promocoes.n > 0 && <FaixaOferta campo="ofertas.promocoes" rotulo="Faixa Promoções" href={l('ofertas.promocoes')} sobre={t('ofertas.promocoes.sobre')} titulo={t('ofertas.promocoes.titulo')} botao={t('ofertas.botao')} texto={t('ofertas.promocoes.texto')} o={ofertas.promocoes} />}
        </Box>
      ))}

      {/* No editor, cada vitrine aparece sozinha (para ocultar e editar uma por uma); na loja, viram abas. */}
      {editando ? (
        <>
          {maisPedidos.length > 0 && secao('maisPedidos', <Vitrine titulo={t('maisPedidos.titulo')} sobre={t('maisPedidos.sobre')} produtos={maisPedidos} parcelas={parcelas} />)}
          {dados.imperdiveis.length > 0 && secao('imperdivel', <Vitrine titulo={t('imperdivel.titulo')} sobre={t('imperdivel.sobre')} produtos={dados.imperdiveis} parcelas={parcelas} link={l('imperdivel.link')} extra={<LinkCampo campo="imperdivel.link" rotulo="Ver tudo de Imperdível" />} />)}
          {dados.promocoes.length > 0 && secao('promocoes', <Vitrine titulo={t('promocoes.titulo')} sobre={t('promocoes.sobre')} produtos={dados.promocoes} parcelas={parcelas} link={l('promocoes.link')} extra={<LinkCampo campo="promocoes.link" rotulo="Ver tudo de Promoções" />} />)}
        </>
      ) : abas.length > 0 && <Revelar><VitrineEmAbas abas={abas} parcelas={parcelas} /></Revelar>}

      {secao('condicional', (
        <Box component="section" className="loja-grao" sx={{ position: 'relative', overflow: 'hidden', borderRadius: { xs: 5, sm: 6 }, bgcolor: 'marca.marrom-950', ...escuro, p: { xs: 3.5, sm: 6, xl: 9 } }}>
          <Box aria-hidden sx={{ position: 'absolute', left: '-15%', bottom: '-60%', width: '70%', aspectRatio: '1', borderRadius: '50%', background: 'radial-gradient(circle, rgba(109,64,42,.55), rgba(109,64,42,0) 65%)', filter: 'blur(20px)', pointerEvents: 'none' }} />
          <Box sx={{ position: 'relative', display: 'grid', gridTemplateColumns: { lg: '1.15fr 1fr' }, gap: { xs: 3, lg: 8 }, alignItems: 'end' }}>
            <Box>
              <Typography sx={{ ...estiloRotulo, color: 'marca.areia' }}>{t('condicional.sobre')}</Typography>
              <Typography component="h2" sx={{ ...estiloTitulo, ...escuro, mt: 1.5, fontSize: 'clamp(2.3rem, 1.4rem + 3.2vw, 4.5rem)', lineHeight: 0.98, letterSpacing: '-0.03em' }}>
                {t('condicional.titulo')}<br /><Box component="em" sx={{ color: 'marca.areia', fontWeight: 400 }}>{t('condicional.destaque')}</Box>
              </Typography>
            </Box>
            <Box>
              <Typography sx={{ color: 'rgba(221,205,179,.92)', maxWidth: 460, lineHeight: 1.65, fontSize: { xs: '1rem', sm: '1.08rem' } }}>{t('condicional.texto')}</Typography>
              <Stack direction="row" useFlexGap sx={{ mt: 3.5, flexWrap: 'wrap', gap: 1.25 }}>
                <LinkEditavel campo="condicional.botao" rotulo="Botão do Prove em casa" href={l('condicional.botao')} sx={{ ...pilula, display: 'inline-flex', bgcolor: 'marca.creme', color: 'marca.marrom-950' }}>{t('condicional.botao')}{seta}</LinkEditavel>
                {(zap || editando) && (
                  <LinkEditavel campo="condicional.ajuda" rotulo="Botão de WhatsApp do Prove em casa" href={l('condicional.ajuda') || zap} sx={{ ...pilula, display: 'inline-flex', bgcolor: 'whatsapp.main', color: '#fff', '&:hover': { bgcolor: 'whatsapp.dark', transform: 'translateY(-2px)' } }}>
                    <WhatsApp sx={{ fontSize: 20 }} />{t('condicional.ajuda')}
                  </LinkEditavel>
                )}
              </Stack>
            </Box>
          </Box>
          <Escalonar>
            <Box component="ol" sx={{ position: 'relative', m: 0, mt: { xs: 5, sm: 7 }, p: 0, listStyle: 'none', display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(4, 1fr)' }, gap: { xs: 3, md: 3 },
              '&::before': { content: '""', position: 'absolute', bgcolor: 'rgba(246,242,236,.18)', ...{ left: { xs: 21, md: 22 }, top: { xs: 22, md: 22 }, bottom: { xs: 22, md: 'auto' }, right: { md: '12%' }, width: { xs: '1px', md: 'auto' }, height: { xs: 'auto', md: '1px' } } } }}>
              {([1, 2, 3, 4] as const).map(n => (
                <Box component="li" key={n} sx={{ position: 'relative', minWidth: 0 }}>
                  <ItemEscalonado>
                    <Box sx={{ display: { xs: 'flex', md: 'block' }, gap: 2, alignItems: 'flex-start' }}>
                      <Box sx={{ width: 44, height: 44, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: '50%', bgcolor: n === 4 ? 'marca.creme' : 'marca.marrom-950', color: n === 4 ? 'marca.marrom-950' : 'marca.creme', border: '1px solid rgba(246,242,236,.4)', fontFamily: FONTE_TITULO, fontSize: 19 }}>{n}</Box>
                      <Box sx={{ pt: { xs: 0.5, md: 0 } }}>
                        <Typography sx={{ mt: { md: 2.5 }, fontWeight: 700, color: 'marca.creme', fontSize: '1.02rem' }}>{t(`condicional.${n}.titulo`)}</Typography>
                        <Typography sx={{ mt: 0.5, fontSize: 14, color: 'rgba(221,205,179,.85)', lineHeight: 1.5, maxWidth: 260 }}>{t(`condicional.${n}.texto`)}</Typography>
                      </Box>
                    </Box>
                  </ItemEscalonado>
                </Box>
              ))}
            </Box>
          </Escalonar>
        </Box>
      ))}

      {dados.faixas.length > 1 && secao('precos', (
        <Box component="section">
          <TituloSecao sobre={t('precos.sobre')} titulo={t('precos.titulo')} />
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', lg: `repeat(${Math.min(dados.faixas.length, 4)}, 1fr)` }, gap: { xs: 1.25, sm: 2 } }}>
            {dados.faixas.map(f => (
              <LinkEditavel key={f.valor} campo={`preco.${f.valor}`} rotulo={`Card de preço ${f.rotulo}`} href={l(`preco.${f.valor}`)}
                sx={{ position: 'relative', overflow: 'hidden', isolation: 'isolate', borderRadius: 5, border: 1, borderColor: 'divider', bgcolor: 'marca.creme', p: { xs: 2.25, sm: 3 }, minHeight: { xs: 120, sm: 150 }, display: 'flex', flexDirection: 'column', justifyContent: 'space-between',
                  '&::before': { content: '""', position: 'absolute', inset: 0, zIndex: -1, bgcolor: 'marca.marrom-950', transform: 'translateY(101%)', transition: 'transform .45s cubic-bezier(.2,.8,.2,1)' },
                  '&:hover::before': { transform: 'none' }, '& *': { transition: 'color .3s' }, '&:hover *': { color: 'marca.creme' }, '&:hover .seta': { transform: 'translateX(6px)' } }}>
                <Typography sx={{ fontSize: 12, fontWeight: 600, color: 'text.secondary' }}>{f.n} {f.n === 1 ? 'modelo' : 'modelos'}</Typography>
                <Stack direction="row" sx={{ alignItems: 'flex-end', justifyContent: 'space-between', gap: 1 }}>
                  <Typography sx={{ ...estiloTitulo, fontSize: { xs: '1.35rem', sm: '1.9rem' }, lineHeight: 1.05 }}>{f.rotulo}</Typography>
                  <ArrowForward className="seta" sx={{ color: 'marca.marrom-950', transition: 'transform .3s, color .3s' }} />
                </Stack>
              </LinkEditavel>
            ))}
          </Box>
        </Box>
      ))}

      {dados.marcas.length > 1 && secao('marcas', (
        <Box component="section">
          <TituloSecao sobre={t('marcas.sobre')} titulo={t('marcas.titulo')} />
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', lg: `repeat(${Math.min(dados.marcas.length, 4)}, 1fr)` }, gap: { xs: 1.25, sm: 2 } }}>
            {dados.marcas.map(m => (
              <LinkEditavel key={m.slug} campo={`marca.${m.slug}`} rotulo={`Marca ${m.nome}`} posicao="dentro" href={l(`marca.${m.slug}`)} sx={{ position: 'relative', aspectRatio: { xs: '1', sm: '4 / 3' }, borderRadius: 5, overflow: 'hidden', bgcolor: 'marca.marrom-950', '&:hover .zoom': { transform: 'scale(1.06)', opacity: 0.85 }, '&:hover .seta-marca': { opacity: 1, transform: 'none' } }}>
                <FotoCheia src={m.foto} className="zoom" sx={{ opacity: 0.68, transition: 'all .8s cubic-bezier(.2,.8,.2,1)' }} />
                <Box sx={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(46,37,32,.88), rgba(46,37,32,.1) 60%, transparent)' }} />
                <Box className="seta-marca" sx={{ position: 'absolute', right: 12, top: 12, width: 36, height: 36, borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: 'rgba(255,253,249,.92)', color: 'marca.marrom-950', opacity: 0, transform: 'translateY(-6px)', transition: 'all .3s' }}><NorthEast sx={{ fontSize: 17 }} /></Box>
                <Box sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, p: { xs: 2, sm: 2.5 } }}>
                  <Typography sx={{ fontFamily: FONTE_TITULO, fontSize: { xs: '1.3rem', sm: '1.8rem' }, ...escuro, lineHeight: 1.05 }}>{m.nome}</Typography>
                  <Typography sx={{ fontSize: 13, color: 'marca.areia', mt: 0.25 }}>{m.n} modelos</Typography>
                </Box>
              </LinkEditavel>
            ))}
          </Box>
        </Box>
      ))}

      {(zap || insta || editando) && secao('contato', (
        <Box component="section" sx={{ position: 'relative', overflow: 'hidden', borderRadius: { xs: 5, sm: 6 }, bgcolor: 'marca.bege', p: { xs: 3.5, sm: 6, xl: 8 }, display: 'grid', gridTemplateColumns: { md: '1.3fr 1fr' }, gap: { xs: 5, md: 6 }, alignItems: 'center' }}>
          <Box aria-hidden sx={{ position: 'absolute', right: -90, top: -140, width: 380, height: 380, borderRadius: '50%', border: '1px solid', borderColor: 'marca.borda-forte', opacity: 0.7 }} />
          <Box sx={{ position: 'relative' }}>
            <Typography sx={estiloRotulo}>{t('contato.sobre')}</Typography>
            <Typography component="h2" sx={{ ...estiloTitulo, mt: 1.5, fontSize: 'clamp(2.2rem, 1.4rem + 2.8vw, 4rem)', lineHeight: 1, letterSpacing: '-0.025em' }}>
              {t('contato.titulo')}<br /><Box component="em" sx={{ color: 'secondary.main' }}>{t('contato.destaque')}</Box>
            </Typography>
            <Typography sx={{ mt: 2.5, color: 'marca.marrom-900', maxWidth: 460, lineHeight: 1.65, fontSize: '1.04rem' }}>{t('contato.texto')}</Typography>
            <Stack direction="row" useFlexGap sx={{ mt: 4, flexWrap: 'wrap', gap: 1.25 }}>
              {(zap || editando) && (
                <LinkEditavel campo="contato.botao" rotulo="Botão de WhatsApp do contato" href={l('contato.botao') || zap} sx={{ ...pilula, display: 'inline-flex', bgcolor: 'whatsapp.main', color: '#fff', boxShadow: '0 14px 30px -16px rgba(37,211,102,.8)', '&:hover': { bgcolor: 'whatsapp.dark', transform: 'translateY(-2px)' } }}>
                  <WhatsApp sx={{ fontSize: 20 }} />{t('contato.botao')}
                </LinkEditavel>
              )}
              {(insta || editando) && (
                <LinkEditavel campo="contato.instagram" rotulo="Botão do Instagram do contato" href={l('contato.instagram') || insta} sx={{ ...pilula, display: 'inline-flex', border: 1, borderColor: 'marca.borda-forte', color: 'marca.marrom-950', bgcolor: 'background.paper', '&:hover': { bgcolor: 'marca.marrom-950', color: 'marca.creme', transform: 'translateY(-2px)' } }}>
                  <Instagram sx={{ fontSize: 20 }} />{t('contato.instagram')}
                </LinkEditavel>
              )}
            </Stack>
          </Box>
          <Leque fotos={dados.novidades.slice(0, 3).map(p => p.imagens[0]).filter((f): f is string => !!f)} />
        </Box>
      ))}
    </Box>
  );
}

type Painel = { campo: CampoImagem; titulo: ReactNode; rotulo: string; sobre: ReactNode; href: string; salva: string | null; automatica: string | null; n?: number };

/**
 * Banner "boutique editorial": fundo quente da marca de ponta a ponta; à esquerda a chamada, o título grande, o texto e
 * os botões; à direita as coleções em fotos de cantos suaves com moldura fina deslocada (Feminino maior, Masculino
 * ao lado) e o cartão
 * flutuante de Novidades. Nada de texto sobre as fotos: só um rótulo pequeno em fundo sólido.
 */
function Heroi({ selo, titulo, destaque, texto, botoes, fatos, paineis }: { selo: ReactNode; titulo: ReactNode; destaque: ReactNode; texto: ReactNode; botoes: ReactNode; fatos: string[]; paineis: Painel[] }) {
  const sobe = (atraso: number) => ({ initial: { opacity: 0, y: 22 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.85, ease: SUAVE, delay: atraso } });
  const [fem, novidades, masc] = paineis;
  const raio = { xs: '20px', sm: '28px' };
  const foto = (p: Painel, i: number, altura: string, lado: 1 | -1) => (
    <motion.div key={p.campo} initial={{ opacity: 0, y: 48 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 1.1, ease: SUAVE, delay: 0.15 + i * 0.12 }} style={{ position: 'relative', minWidth: 0, height: '100%', display: 'flex', alignItems: 'flex-end' }}>
      <Box sx={{ position: 'relative', width: '100%', height: altura }}>
        {/* Moldura de linha fina deslocada atrás da foto. */}
        <Box aria-hidden sx={{ position: 'absolute', inset: 0, transform: { xs: `translate(${lado * 8}px, 8px)`, sm: `translate(${lado * 14}px, 14px)` }, borderRadius: raio, border: '1px solid', borderColor: 'marca.borda-forte' }} />
        <LinkEditavel campo={p.campo} rotulo={`Foto ${p.rotulo} do banner`} posicao="dentro" href={p.href}
          sx={{ position: 'absolute', inset: 0, display: 'block', borderRadius: raio, overflow: 'hidden', bgcolor: 'marca.bege', boxShadow: '0 30px 60px -36px rgba(46,37,32,.55)', color: 'inherit', textDecoration: 'none', isolation: 'isolate',
            '&:hover .zoom': { transform: 'scale(1.05)' }, '&:hover .rotulo-foto': { gap: 1.25, bgcolor: 'marca.marrom-950', color: 'marca.creme' }, '&:focus-visible': { outline: '3px solid', outlineColor: 'marca.marrom-950', outlineOffset: 4 } }}>
          <ImagemEditavel campo={p.campo} salva={p.salva} automatica={p.automatica} prioridade={i < 2} sizes="(min-width: 1200px) 26vw, 50vw" sx={{ objectPosition: 'center 15%', transition: 'transform 1.4s cubic-bezier(.2,.8,.2,1)' }} />
          {/* Tom quente sutil: deixa os fundos de estúdio da mesma família de cor. */}
          <Box aria-hidden sx={{ position: 'absolute', inset: 0, pointerEvents: 'none', bgcolor: 'marca.bege', mixBlendMode: 'multiply', opacity: 0.35 }} />
          <Box aria-hidden sx={{ position: 'absolute', inset: 0, pointerEvents: 'none', borderRadius: 'inherit', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.35)' }} />
          <Box className="rotulo-foto" sx={{ position: 'absolute', zIndex: 2, left: { xs: 10, sm: 16 }, bottom: { xs: 10, sm: 16 }, display: 'inline-flex', alignItems: 'center', gap: 0.75, height: { xs: 34, sm: 40 }, px: { xs: 1.5, sm: 2 }, borderRadius: 999, bgcolor: 'background.paper', color: 'marca.marrom-950', fontSize: { xs: 13, sm: 14 }, fontWeight: 600, whiteSpace: 'nowrap', boxShadow: '0 10px 24px -12px rgba(46,37,32,.45)', transition: 'all .3s' }}>
            {p.titulo}{p.n ? <Box component="span" sx={{ fontWeight: 400, opacity: 0.65, display: { xs: 'none', sm: 'inline' } }}>{p.n}</Box> : null}<ArrowForward sx={{ fontSize: 15 }} />
          </Box>
        </LinkEditavel>
      </Box>
    </motion.div>
  );
  return (
    <Box component="section" aria-label="Destaques da loja" sx={{ position: 'relative', width: '100vw', ml: 'calc(50% - 50vw)', overflow: 'hidden', isolation: 'isolate', background: (t: Theme) => `linear-gradient(180deg, ${t.palette.marca.bege} 0%, ${t.palette.marca.creme} 70%, ${t.palette.background.paper} 100%)` }}>

      <Box sx={{ maxWidth: 1440, mx: 'auto', px: 'var(--loja-margem)', pt: { xs: 4, sm: 6, lg: 7 }, pb: { xs: 6, sm: 8, lg: 9 }, display: 'grid', gridTemplateColumns: { lg: 'minmax(0, 5fr) minmax(0, 6fr)' }, columnGap: { lg: 8 }, rowGap: { xs: 5, sm: 6 }, alignItems: 'center', minHeight: { lg: 'min(calc(100svh - 96px), 820px)' } }}>
        <Box sx={{ minWidth: 0, textAlign: { xs: 'center', lg: 'left' } }}>
          <motion.div {...sobe(0)}>
            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, height: 34, px: 1.75, borderRadius: 999, bgcolor: 'rgba(255,253,249,.7)', border: 1, borderColor: 'marca.borda', fontSize: { xs: 12, sm: 13 }, fontWeight: 600, color: 'marca.marrom-900', backdropFilter: 'blur(8px)' }}>
              <Box component="span" aria-hidden sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: 'success.main' }} />{selo}
            </Box>
          </motion.div>
          <motion.div {...sobe(0.08)}>
            <Typography component="h1" sx={{ ...estiloTitulo, mt: { xs: 2.5, sm: 3 }, fontWeight: 400, fontSize: 'clamp(3rem, 1.4rem + 5vw, 6.5rem)', lineHeight: 0.92, letterSpacing: '-0.045em' }}>
              {titulo}<br /><Box component="em" sx={{ color: 'secondary.main', fontWeight: 400 }}>{destaque}</Box>
            </Typography>
          </motion.div>
          <motion.div {...sobe(0.16)}>
            <Typography sx={{ mt: { xs: 2.5, sm: 3 }, mx: { xs: 'auto', lg: 0 }, color: 'marca.marrom-900', fontSize: { xs: '1rem', sm: '1.1rem' }, lineHeight: 1.65, maxWidth: 460 }}>{texto}</Typography>
            <Stack direction="row" useFlexGap sx={{ mt: { xs: 3.5, sm: 4 }, flexWrap: 'wrap', gap: 1.25, justifyContent: { xs: 'center', lg: 'flex-start' } }}>{botoes}</Stack>
            <Stack component="ul" direction="row" useFlexGap sx={{ m: 0, p: 0, listStyle: 'none', mt: { xs: 3, sm: 4 }, flexWrap: 'wrap', columnGap: 2.5, rowGap: 1, justifyContent: { xs: 'center', lg: 'flex-start' } }}>
              {fatos.map(f => (
                <Box component="li" key={f} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, fontSize: 13, color: 'text.secondary' }}>
                  <Check sx={{ fontSize: 16, color: 'success.main' }} />{f}
                </Box>
              ))}
            </Stack>
          </motion.div>
        </Box>

        <Box sx={{ position: 'relative', minWidth: 0, height: { xs: 440, sm: 560, lg: 'min(68svh, 640px)' }, display: 'grid', gridTemplateColumns: '1.18fr 1fr', gap: { xs: 2.5, sm: 4 }, px: { xs: 1, sm: 2 }, alignItems: 'end', maxWidth: { xs: 520, lg: 'none' }, mx: { xs: 'auto', lg: 0 }, width: '100%' }}>
          {foto(fem, 0, '100%', -1)}
          {foto(masc, 1, '80%', 1)}
          {novidades && <CartaoNovidades p={novidades} />}
        </Box>
      </Box>
    </Box>
  );
}

/**
 * Cartão flutuante de Novidades, no mesmo estilo das fotos (claro, cantos suaves, sombra leve): miniatura, chamada e
 * quantas peças novas. Flutua devagar (parado para quem prefere menos movimento).
 */
function CartaoNovidades({ p }: { p: Painel }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: SUAVE, delay: 0.6 }}
      style={{ position: 'absolute', zIndex: 3, right: 0, top: 0 }}>
      <Box sx={{ animation: 'flutua-cartao 6s ease-in-out infinite alternate', '@keyframes flutua-cartao': { to: { transform: 'translateY(-8px)' } }, '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }}>
        <LinkEditavel campo={p.campo} rotulo={`Cartão ${p.rotulo} do banner`} posicao="fora" href={p.href}
          sx={{ display: 'flex', alignItems: 'center', gap: { xs: 1.25, sm: 1.5 }, p: { xs: 0.75, sm: 1 }, pr: { xs: 1.5, sm: 2 }, borderRadius: { xs: '16px', sm: '20px' }, bgcolor: 'rgba(255,253,249,.92)', backdropFilter: 'blur(12px)', border: 1, borderColor: 'marca.borda', boxShadow: '0 24px 48px -28px rgba(46,37,32,.55)', color: 'marca.marrom-950', textDecoration: 'none', transition: 'transform .35s cubic-bezier(.2,.8,.2,1)', '&:hover': { transform: 'translateY(-3px)' }, '&:hover .seta': { transform: 'translateX(3px)' } }}>
          <Box sx={{ position: 'relative', width: { xs: 48, sm: 60 }, flexShrink: 0, aspectRatio: '3 / 4', borderRadius: { xs: '10px', sm: '14px' }, overflow: 'hidden', bgcolor: 'marca.bege' }}>
            <ImagemEditavel campo={p.campo} salva={p.salva} automatica={p.automatica} sizes="64px" sx={{ objectPosition: 'center 20%' }} />
          </Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ ...estiloRotulo, fontSize: { xs: '0.58rem', sm: '0.62rem' } }}>{p.sobre}</Typography>
            <Typography sx={{ fontFamily: FONTE_TITULO, fontSize: { xs: '1.05rem', sm: '1.25rem' }, lineHeight: 1.1, mt: 0.25 }}>{p.titulo}</Typography>
            {p.n ? <Typography sx={{ display: 'flex', alignItems: 'center', gap: 0.5, fontSize: 12, color: 'text.secondary', mt: 0.25 }}>{p.n} peças novas<ArrowForward className="seta" sx={{ fontSize: 13, transition: 'transform .3s' }} /></Typography> : null}
          </Box>
        </LinkEditavel>
      </Box>
    </motion.div>
  );
}

type Vantagem = { n: string; rotulo: string; icone: ReactNode; href: string; titulo: ReactNode; texto: ReactNode };

/** Vantagens da loja: faixa única com divisórias no computador; no celular, deslizando sozinha (no editor, em grade). */
function Vantagens({ itens, editando }: { itens: Vantagem[]; editando: boolean }) {
  const item = (v: Vantagem, compacto = false) => (
    <LinkEditavel campo={`confianca.${v.n}`} rotulo={v.rotulo} posicao="dentro" href={v.href}
      sx={{ height: '100%', display: 'flex', gap: 1.5, alignItems: 'center', color: 'inherit', textDecoration: 'none', p: compacto ? 0 : { xs: 2, md: 2.5 }, borderRadius: 4, transition: 'background-color .25s', ...(v.href ? { '&:hover': { bgcolor: 'marca.creme' } } : {}) }}>
      <Box sx={{ width: compacto ? 36 : 44, height: compacto ? 36 : 44, flexShrink: 0, display: 'grid', placeItems: 'center', borderRadius: '50%', bgcolor: 'marca.bege', color: 'secondary.main', '& svg': { fontSize: compacto ? 18 : 22 } }}>{v.icone}</Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: 14, fontWeight: 700, color: 'marca.marrom-950', whiteSpace: compacto ? 'nowrap' : undefined }}>{v.titulo}</Typography>
        <Typography sx={{ fontSize: 12.5, color: 'text.secondary', mt: 0.25, lineHeight: 1.4, whiteSpace: compacto ? 'nowrap' : undefined }}>{v.texto}</Typography>
      </Box>
    </LinkEditavel>
  );
  const grade = (
    <Box component="ul" sx={{ m: 0, p: { xs: 0.75, md: 1 }, listStyle: 'none', display: editando ? 'grid' : { xs: 'none', md: 'grid' }, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 0.5, borderRadius: 5, border: 1, borderColor: 'divider', bgcolor: 'background.paper', boxShadow: '0 18px 40px -32px rgba(46,37,32,.45)' }}>
      {itens.map((v, i) => (
        <Box component="li" key={v.n} sx={{ minWidth: 0, position: 'relative', '&::before': i ? { content: '""', display: { xs: 'none', md: 'block' }, position: 'absolute', left: -2, top: '22%', bottom: '22%', width: '1px', bgcolor: 'divider' } : undefined }}>{item(v)}</Box>
      ))}
    </Box>
  );
  if (editando) return grade;
  const faixa = (copia: boolean) => (
    <Box component="ul" aria-hidden={copia || undefined} sx={{ m: 0, p: 0, pr: 4, listStyle: 'none', display: 'flex', gap: 4, flexShrink: 0 }}>
      {itens.map(v => <Box component="li" key={v.n} sx={{ flexShrink: 0 }}>{copia ? <Box sx={{ pointerEvents: 'none' }}>{item(v, true)}</Box> : item(v, true)}</Box>)}
    </Box>
  );
  return (
    <>
      {grade}
      <Box sx={{ display: { xs: 'block', md: 'none' }, overflow: 'hidden', py: 1.75, mx: 'calc(var(--loja-margem) * -1)', borderTop: 1, borderBottom: 1, borderColor: 'divider', maskImage: 'linear-gradient(to right, transparent, #000 8%, #000 92%, transparent)' }}>
        <Box sx={{ display: 'flex', width: 'max-content', animation: 'desliza 28s linear infinite', '&:hover, &:focus-within': { animationPlayState: 'paused' }, '@keyframes desliza': { to: { transform: 'translateX(-50%)' } }, '@media (prefers-reduced-motion: reduce)': { animation: 'none', overflowX: 'auto' } }}>
          {faixa(false)}{faixa(true)}
        </Box>
      </Box>
    </>
  );
}

type Aba = { secao: 'maisPedidos' | 'imperdivel' | 'promocoes'; rotulo: string; titulo: ReactNode; sobre: ReactNode; produtos: Cartao[]; link: string };

/** Uma vitrine com abas no título (estilo editorial): troca a lista sem rolar a página. */
function VitrineEmAbas({ abas, parcelas }: { abas: Aba[]; parcelas: number }) {
  const [escolhida, setEscolhida] = useState(abas[0].secao);
  const aba = abas.find(a => a.secao === escolhida) ?? abas[0];
  const mover = (dir: number) => { const i = abas.indexOf(aba); setEscolhida(abas[(i + dir + abas.length) % abas.length].secao); };
  return (
    <Box component="section" aria-label="Vitrines">
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={aba.secao} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.3, ease: SUAVE }}>
          <Trilho rotulo={aba.rotulo} larguras={{ xs: '64%', sm: '40%', md: '30%', lg: '23.2%' }}
            itens={aba.produtos.map(p => ({ chave: p.id, no: <CartaoProduto p={p} parcelas={parcelas} /> }))}
            cabecalho={setas => (
              <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-end', justifyContent: 'space-between', mb: { xs: 3, sm: 4 } }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={estiloRotulo}>{aba.sobre}{aba.secao === 'maisPedidos' && <Box component="span" sx={{ color: 'text.secondary', fontWeight: 500, letterSpacing: 0, textTransform: 'none', ml: 1 }}>nos últimos 60 dias</Box>}</Typography>
                  <Box role="tablist" aria-label="Escolha a vitrine" onKeyDown={e => { if (e.key === 'ArrowRight') mover(1); if (e.key === 'ArrowLeft') mover(-1); }}
                    sx={{ display: 'flex', flexWrap: 'wrap', columnGap: { xs: 2, sm: 3.5 }, rowGap: 0.5, mt: 0.75 }}>
                    {abas.map(a => {
                      const ativa = a.secao === aba.secao;
                      return (
                        <Box key={a.secao} component="button" type="button" role="tab" aria-selected={ativa} tabIndex={ativa ? 0 : -1} onClick={() => setEscolhida(a.secao)}
                          sx={{ ...estiloTitulo, p: 0, border: 0, bgcolor: 'transparent', cursor: 'pointer', fontSize: 'clamp(1.6rem, 1.1rem + 2vw, 2.75rem)', lineHeight: 1.1, color: ativa ? 'marca.marrom-950' : 'marca.borda-forte', position: 'relative', transition: 'color .25s',
                            '&:hover': { color: ativa ? 'marca.marrom-950' : 'text.secondary' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'marca.marrom-950', outlineOffset: 4, borderRadius: 1 } }}>
                          {a.rotulo}
                          {ativa && <Box component={motion.span} layoutId="aba-vitrine" sx={{ position: 'absolute', left: 0, right: 0, bottom: -4, height: 2, borderRadius: 1, bgcolor: a.secao === 'imperdivel' ? 'imperdivel.main' : 'marca.marrom-950' }} />}
                        </Box>
                      );
                    })}
                  </Box>
                </Box>
                <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexShrink: 0, display: { xs: aba.link ? 'flex' : 'none', md: 'flex' } }}>
                  {setas}
                  {aba.link && (
                    <LinkSimples href={aba.link} aria-label={`Ver tudo de ${aba.rotulo}`} sx={{ height: 44, px: { xs: 1.75, sm: 2.25 }, whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: 1, borderRadius: 999, border: 1, borderColor: 'marca.borda-forte', color: 'marca.marrom-950', fontSize: 14, fontWeight: 600, textDecoration: 'none', transition: 'all .25s', '&:hover': { bgcolor: 'marca.marrom-950', color: 'marca.creme', borderColor: 'marca.marrom-950' } }}>
                      Ver tudo<ArrowForward sx={{ fontSize: 17 }} />
                    </LinkSimples>
                  )}
                </Stack>
              </Stack>
            )} />
        </motion.div>
      </AnimatePresence>
    </Box>
  );
}

/** No editor, o botão de trocar o destino do "Ver tudo" de uma seção (fora do editor, nada). */
function LinkCampo({ campo, rotulo }: { campo: string; rotulo: string }) {
  const e = useEdicao();
  if (!e) return null;
  return <LinkEditavel campo={campo} rotulo={rotulo} posicao="lado" href=""><Box sx={{ width: 0, height: 28 }} /></LinkEditavel>;
}



/** Fotos em leque (contato). */
function Leque({ fotos }: { fotos: string[] }) {
  if (!fotos.length) return null;
  const giro = [-9, 2, 11];
  return (
    <Box aria-hidden sx={{ position: 'relative', height: { xs: 220, sm: 300, md: 340 }, display: 'flex', justifyContent: 'center', alignItems: 'center', '&:hover .folha-0': { transform: 'rotate(-14deg) translateX(-24px)' }, '&:hover .folha-2': { transform: 'rotate(16deg) translateX(24px)' } }}>
      {fotos.map((f, i) => (
        <Box key={f} className={`folha-${i}`} sx={{ position: 'relative', width: { xs: 120, sm: 160, md: 180 }, aspectRatio: '3 / 4', borderRadius: 4, overflow: 'hidden', bgcolor: 'marca.creme', border: '5px solid', borderColor: 'background.paper', boxShadow: '0 24px 44px -20px rgba(46,37,32,.5)', ml: i ? { xs: -6, sm: -8 } : 0, zIndex: i === 1 ? 2 : 1, transform: `rotate(${giro[i] ?? 0}deg) translateY(${i === 1 ? -10 : 8}px)`, transition: 'transform .6s cubic-bezier(.2,.8,.2,1)' }}>
          <FotoCheia src={f} sizes="180px" />
        </Box>
      ))}
    </Box>
  );
}

function FaixaOferta({ campo, rotulo, href, vermelha = false, sobre, titulo, texto, botao, o }: { campo: string; rotulo: string; href: string; vermelha?: boolean; sobre: ReactNode; titulo: ReactNode; texto: ReactNode; botao: ReactNode; o: Oferta }) {
  const cor = vermelha ? 'imperdivel.contrastText' : 'marca.marrom-950';
  return (
    <LinkEditavel campo={campo} rotulo={rotulo} posicao="dentro" href={href}
      sx={{ position: 'relative', overflow: 'hidden', borderRadius: { xs: 5, sm: 6 }, p: { xs: 3, sm: 5 }, minHeight: { xs: 240, sm: 300 }, display: 'grid', gridTemplateColumns: '1fr auto', gap: 2, alignItems: 'center', bgcolor: vermelha ? 'imperdivel.main' : 'marca.creme', border: vermelha ? 0 : 1, borderColor: 'divider', color: cor, textDecoration: 'none',
        '&:hover .leque-0': { transform: 'rotate(-12deg) translateX(-12px)' }, '&:hover .leque-1': { transform: 'rotate(10deg) translateX(12px)' }, '&:hover .botao-oferta': { gap: 1.5 } }}>
      <Box aria-hidden sx={{ position: 'absolute', right: { xs: -10, sm: 24 }, bottom: { xs: -28, sm: -40 }, fontFamily: FONTE_TITULO, fontSize: { xs: '7rem', sm: '11rem' }, lineHeight: 1, letterSpacing: '-0.05em', color: vermelha ? 'rgba(255,255,255,.12)' : 'rgba(46,37,32,.06)', pointerEvents: 'none', whiteSpace: 'nowrap' }}>
        {o.desconto ? `−${o.desconto}%` : o.n}
      </Box>
      <Box sx={{ minWidth: 0, position: 'relative' }}>
        <Typography sx={{ ...estiloRotulo, color: vermelha ? 'rgba(255,255,255,.82)' : 'secondary.main' }}>{sobre}</Typography>
        <Typography sx={{ ...estiloTitulo, fontSize: 'clamp(2.1rem, 1.5rem + 2vw, 3.5rem)', mt: 1, color: cor, lineHeight: 1, letterSpacing: '-0.02em' }}>{titulo}</Typography>
        <Typography sx={{ mt: 1.25, fontSize: { xs: '1.2rem', sm: '1.5rem' }, fontWeight: 800, color: cor, letterSpacing: '-0.01em' }}>{o.desconto ? `até −${o.desconto}%` : `${o.n} peças`}<Box component="span" sx={{ fontWeight: 500, fontSize: '0.8em', opacity: 0.8 }}>{o.desconto ? ` · ${o.n} modelos` : ''}</Box></Typography>
        <Typography sx={{ mt: 1.25, fontSize: 14, maxWidth: 320, lineHeight: 1.6, color: vermelha ? 'rgba(255,255,255,.88)' : 'text.secondary' }}>{texto}</Typography>
        <Box className="botao-oferta" sx={{ mt: 3, height: 46, px: 2.75, display: 'inline-flex', alignItems: 'center', gap: 1, borderRadius: 999, fontSize: 14, fontWeight: 700, transition: 'gap .3s', bgcolor: vermelha ? 'imperdivel.contrastText' : 'marca.marrom-950', color: vermelha ? 'imperdivel.main' : 'marca.creme' }}>{botao}<ArrowForward sx={{ fontSize: 16 }} /></Box>
      </Box>
      <Box sx={{ display: { xs: 'none', sm: 'flex' }, pr: 1, position: 'relative' }}>
        {o.fotos.map((f, i) => (
          <Box key={f} className={`leque-${i}`} sx={{ position: 'relative', width: { sm: 118, xl: 150 }, aspectRatio: '3 / 4', borderRadius: 4, overflow: 'hidden', bgcolor: 'marca.bege', boxShadow: '0 20px 40px -18px rgba(0,0,0,.45)', ml: i ? -5 : 0, transform: `rotate(${i ? 6 : -6}deg)`, transition: 'transform .5s cubic-bezier(.2,.8,.2,1)', border: '4px solid', borderColor: vermelha ? 'imperdivel.main' : 'marca.creme' }}>
            <FotoCheia src={f} sizes="150px" />
          </Box>
        ))}
      </Box>
    </LinkEditavel>
  );
}
