import { useState, type ReactNode } from 'react';
import { Link } from '@inertiajs/react';
import { LinkSimples } from './LinkSimples';
import { Box, Button, Chip, Drawer, IconButton, Stack, Typography } from '@mui/material';
import { Add, ArrowForward } from '@mui/icons-material';
import { emEstoque, type CorModelo, type ProdutoCatalogo } from '@/lib/catalogo';
import { corClara, nomeDoModelo, tomDaCor } from '@/lib/cores';
import { brl, descontoPct } from '@/lib/dinheiro';
import { rastrear } from '@/lib/rastro';
import { sacola } from '@/lib/sacola';
import { FONTE_TITULO } from '@/tema/tema';
import { BotaoFavorito } from './Favoritos';
import { Trilho } from './Trilho';

/** Peça como o card precisa (App\Queries\Loja::cartao). */
export type Cartao = Omit<ProdutoCatalogo, 'subcategoria' | 'estacao' | 'composicao' | 'descricao' | 'destaques' | 'videos'>;

export const estiloTitulo = { fontFamily: FONTE_TITULO, fontWeight: 500, letterSpacing: '-0.01em', color: 'marca.marrom-950' } as const;
export const estiloRotulo = { fontSize: '0.66rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: 'secondary.main' } as const;
const linkSemEstilo = { color: 'inherit', textDecoration: 'none' } as const;

/** Foto 3:4 que cobre o espaço; sem foto, o fundo bege com "Sem foto". */
/**
 * Tamanhos menores da foto de produto (docs/31, L3): /arquivos/produtos/X/nome.webp também existe em -400 e -800
 * (o servidor entrega a original quando o tamanho ainda não foi gerado). Fotos de fora ficam sem srcset.
 */
export function srcSetDe(src: string | null | undefined): string | undefined {
  if (!src || !/^\/arquivos\/produtos\/.+\.webp$/.test(src) || /-\d{3,4}\.webp$/.test(src)) return undefined;
  const base = src.slice(0, -5);
  return `${base}-400.webp 400w, ${base}-800.webp 800w, ${src} 1600w`;
}

/** Larguras típicas: cartão da grade/trilho. A galeria e as miniaturas passam o próprio `sizes`. */
const TAMANHOS_CARTAO = '(min-width: 1200px) 24vw, (min-width: 900px) 31vw, (min-width: 600px) 40vw, 64vw';

/** `reserva`: foto usada se a principal não carregar (ex.: foto do banner apagada do servidor). */
export function FotoCheia({ src, reserva, alt = '', sx, className, prioridade = false, sizes = TAMANHOS_CARTAO }: { src?: string | null; reserva?: string | null; alt?: string; sx?: object; className?: string; prioridade?: boolean; sizes?: string }) {
  const [falhas, setFalhas] = useState<string[]>([]);
  const atual = [src, reserva].find(f => f && !falhas.includes(f));
  if (!atual) return <Box sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', bgcolor: 'marca.bege', color: 'text.secondary', fontSize: 12, ...sx }}>Sem foto</Box>;
  const srcSet = srcSetDe(atual);
  return <Box component="img" key={atual} className={className} src={atual} srcSet={srcSet} sizes={srcSet ? sizes : undefined} alt={alt} loading={prioridade ? 'eager' : 'lazy'} decoding="async" {...(prioridade ? { fetchPriority: 'high' } : {})}
    onError={() => setFalhas(f => [...f, atual])} sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', ...sx }} />;
}

/** Bolinha de uma cor: o tom aproximado, a estampa ou, sem tom conhecido, a foto da peça. */
export function BolinhaCor({ c, tamanho = 16, atual }: { c: CorModelo; tamanho?: number; atual?: boolean }) {
  const tom = tomDaCor(c.cor);
  const anel = atual ? { outline: '2px solid', outlineColor: 'marca.marrom-950', outlineOffset: 2 } : {};
  const base = { display: 'block', width: tamanho, height: tamanho, borderRadius: '50%', overflow: 'hidden', position: 'relative', ...anel } as const;
  if (tom === 'estampa') return <Box sx={{ ...base, background: 'conic-gradient(#c0312b,#e7c447,#4f7d4c,#3f6ea8,#5f3f86,#c0312b)' }} />;
  if (tom) return <Box sx={{ ...base, background: tom, border: corClara(tom) ? 1 : 0, borderColor: 'marca.borda-forte' }} />;
  return <Box sx={{ ...base, bgcolor: 'marca.bege' }}><FotoCheia src={c.imagem} /></Box>;
}

/** Cores do card: até 5 bolinhas (cada uma abre aquela cor) e "+N". */
function CoresDoCard({ cores, atual }: { cores: CorModelo[]; atual: string }) {
  if (cores.length < 2) return null;
  const mostrar = cores.slice(0, 5);
  return (
    <Stack direction="row" spacing={1} sx={{ mt: 1, alignItems: 'center' }} aria-label={`${cores.length} cores`}>
      {mostrar.map(c => (
        <LinkSimples key={c.referencia} href={`/produto/${encodeURIComponent(c.referencia)}`} title={c.cor ?? undefined} aria-label={c.cor ? `Cor ${c.cor}` : 'Outra cor'}
          sx={{ p: 0.5, m: -0.5, opacity: c.disponivel ? 1 : 0.4 }}>
          <BolinhaCor c={c} atual={c.referencia === atual} />
        </LinkSimples>
      ))}
      {cores.length > mostrar.length && <Typography variant="caption" color="text.secondary">+{cores.length - mostrar.length}</Typography>}
    </Stack>
  );
}

/** Põe a peça na sacola (cartão e folha do celular). Devolve o aviso quando não cabe mais. */
function porNaSacola(p: Cartao, v: Cartao['variantes'][number]): string | null {
  rastrear({ tipo: 'tamanho', varianteId: v.id });
  const ok = sacola.adicionar({ varianteId: v.id, referencia: p.referencia, nome: p.nome, marca: p.marca, cor: p.cor, tamanho: v.tamanho, codigoInterno: v.codigoInterno, preco: p.preco, imagem: p.imagens[0] ?? null, maximo: v.disponivel });
  return ok ? null : `Todas as unidades do ${v.tamanho} já estão na sacola`;
}

/** Botões de tamanho da compra rápida (os mesmos no cartão e na folha do celular). */
function TamanhosRapidos({ p, aoEscolher, grandes = false }: { p: Cartao; aoEscolher: (aviso: string | null) => void; grandes?: boolean }) {
  const disponiveis = p.variantes.filter(v => v.disponivel > 0);
  return (
    <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'center', gap: grandes ? 1 : 0.75 }}>
      {disponiveis.slice(0, 10).map(v => (
        <Button key={v.id} size="small" variant="outlined" onClick={() => aoEscolher(porNaSacola(p, v))} aria-label={`Pôr ${p.nome} tamanho ${v.tamanho} na sacola`}
          sx={{ minWidth: grandes ? 56 : 38, height: grandes ? 52 : 34, px: 1, borderRadius: 2.5, fontSize: grandes ? 15 : 12, fontWeight: 700, borderColor: 'marca.borda-forte', color: 'marca.marrom-950', bgcolor: 'background.paper', transition: 'all .2s', '&:hover': { bgcolor: 'marca.marrom-950', color: 'marca.creme', borderColor: 'marca.marrom-950' } }}>
          {v.tamanho}
          {v.disponivel === 1 && <Box component="span" aria-hidden sx={{ position: 'absolute', top: 3, right: 5, width: 6, height: 6, borderRadius: '50%', bgcolor: 'imperdivel.main' }} />}
        </Button>
      ))}
    </Stack>
  );
}

/** Compra rápida no card (computador): os tamanhos aparecem ao passar o mouse e um clique põe na sacola. */
function AdicaoRapida({ p }: { p: Cartao }) {
  const [aviso, setAviso] = useState<string | null>(null);
  if (!p.variantes.some(v => v.disponivel > 0)) return null;
  return (
    <Box className="rapida" sx={{ display: { xs: 'none', lg: 'block' }, position: 'absolute', left: 10, right: 10, bottom: 10, zIndex: 2, opacity: 0, transform: 'translateY(14px)', transition: 'all .35s cubic-bezier(.2,.8,.2,1)', '&:focus-within': { opacity: 1, transform: 'none' } }}>
      <Box sx={{ borderRadius: 4, bgcolor: 'rgba(255,253,249,.82)', backdropFilter: 'blur(14px) saturate(1.4)', p: 1.5, boxShadow: '0 10px 30px -10px rgba(46,37,32,.35)', border: 1, borderColor: 'rgba(255,255,255,.6)' }}>
        <Typography sx={{ fontSize: '0.72rem', fontWeight: 600, color: aviso ? 'imperdivel.main' : 'text.secondary', textAlign: 'center', mb: 1 }}>{aviso ?? 'Adicionar rápido · escolha o tamanho'}</Typography>
        <TamanhosRapidos p={p} aoEscolher={setAviso} />
      </Box>
    </Box>
  );
}

/** Compra rápida no celular: o "+" da foto abre uma folha com os tamanhos. */
function FolhaRapida({ p }: { p: Cartao }) {
  const [aberta, setAberta] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  if (!p.variantes.some(v => v.disponivel > 0)) return null;
  return (
    <>
      <IconButton onClick={e => { e.preventDefault(); setAviso(null); setAberta(true); }} aria-label={`Escolher tamanho de ${p.nome}`}
        sx={{ display: { lg: 'none' }, position: 'absolute', right: 8, bottom: 8, zIndex: 2, width: 36, height: 36, bgcolor: 'rgba(255,253,249,.92)', backdropFilter: 'blur(8px)', color: 'marca.marrom-950', boxShadow: '0 6px 16px -6px rgba(46,37,32,.45)', '&:hover': { bgcolor: 'background.paper' } }}>
        <Add sx={{ fontSize: 20 }} />
      </IconButton>
      <Drawer anchor="bottom" open={aberta} onClose={() => setAberta(false)} slotProps={{ paper: { sx: { borderRadius: '16px 16px 0 0', bgcolor: 'background.paper', pb: 'max(24px, env(safe-area-inset-bottom))' } } }}>
        <Box sx={{ width: 40, height: 4, borderRadius: 2.5, bgcolor: 'marca.borda-forte', mx: 'auto', mt: 1.5, mb: 2 }} />
        <Stack direction="row" spacing={2} sx={{ px: 2.5, pb: 2, alignItems: 'center' }}>
          <Box sx={{ position: 'relative', width: 64, flexShrink: 0, aspectRatio: '3 / 4', borderRadius: 3, overflow: 'hidden', bgcolor: 'marca.bege' }}><FotoCheia src={p.imagens[0]} /></Box>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 600, color: 'marca.marrom-950', lineHeight: 1.3 }}>{p.nome}</Typography>
            <Typography sx={{ fontWeight: 800, mt: 0.5 }}>{brl(p.preco)}</Typography>
          </Box>
        </Stack>
        <Typography sx={{ px: 2.5, mb: 1.5, fontSize: 13, fontWeight: 600, color: aviso ? 'imperdivel.main' : 'text.secondary', textAlign: 'center' }}>{aviso ?? 'Escolha o tamanho para pôr na sacola'}</Typography>
        <Box sx={{ px: 2.5 }}><TamanhosRapidos p={p} grandes aoEscolher={a => { setAviso(a); if (!a) setAberta(false); }} /></Box>
      </Drawer>
    </>
  );
}

/** No clique, a foto do cartão ganha o nome da transição e "voa" até a galeria da peça (loja.css). */
function marcarFotoQueVoa(e: React.MouseEvent<HTMLElement>) {
  const foto = e.currentTarget.querySelector<HTMLElement>('.foto1');
  if (!foto || !('startViewTransition' in document)) return;
  document.querySelectorAll<HTMLElement>('[data-voa]').forEach(f => { f.style.viewTransitionName = ''; f.removeAttribute('data-voa'); });
  foto.style.viewTransitionName = 'foto-peca';
  foto.setAttribute('data-voa', '');
  setTimeout(() => { foto.style.viewTransitionName = ''; foto.removeAttribute('data-voa'); }, 1500);
}

/** Selo sobre a foto. */
const selo = (cor: 'imperdivel' | 'escuro' | 'claro') => ({
  height: 24, fontWeight: 700, fontSize: '0.68rem', letterSpacing: '0.02em', borderRadius: 2.5, backdropFilter: 'blur(6px)',
  ...(cor === 'imperdivel' ? { bgcolor: 'imperdivel.main', color: '#fff' } : cor === 'escuro' ? { bgcolor: 'rgba(46,37,32,.88)', color: 'marca.creme' } : { bgcolor: 'rgba(255,253,249,.92)', color: 'secondary.main' }),
});

/** Card da vitrine: foto 3:4 (a segunda aparece ao passar o mouse), selos, compra rápida, nome, preço com parcelas e cores. */
export function CartaoProduto({ p, parcelas, prioridade = false }: { p: Cartao; parcelas: number; prioridade?: boolean }) {
  const desconto = descontoPct(p.preco, p.precoCheio);
  const esgotado = !emEstoque(p as ProdutoCatalogo);
  const restam = p.variantes.reduce((a, v) => a + v.disponivel, 0);
  const tamanhos = p.variantes.filter(v => v.disponivel > 0).map(v => v.tamanho);
  const href = `/produto/${encodeURIComponent(p.referencia)}`;
  const vermelho = p.imperdivel || desconto > 0;
  return (
    <Box component="article" onClickCapture={marcarFotoQueVoa}
      sx={{ position: 'relative', '&:hover .rapida': { opacity: 1, transform: 'none' }, '&:hover .foto1': { transform: 'scale(1.05)', opacity: { lg: p.imagens[1] ? 0 : 1 } }, '&:hover .foto2': { opacity: 1, transform: 'scale(1.05)' }, '&:hover .moldura': { boxShadow: '0 22px 40px -24px rgba(46,37,32,.55)' } }}>
      <Box className="moldura" sx={{ position: 'relative', aspectRatio: '3 / 4', borderRadius: 5, overflow: 'hidden', bgcolor: '#efebe5', transition: 'box-shadow .5s' }}>
        <Link href={href} tabIndex={-1} aria-hidden="true" prefetch="hover" style={{ position: 'absolute', inset: 0 }}>
          <FotoCheia className="foto1" src={p.imagens[0]} prioridade={prioridade} sx={{ transition: 'transform .9s cubic-bezier(.2,.8,.2,1), opacity .6s', ...(esgotado ? { filter: 'grayscale(60%)', opacity: 0.75 } : {}) }} />
          {p.imagens[1] && <Box className="foto2" sx={{ display: { xs: 'none', lg: 'block' }, position: 'absolute', inset: 0, opacity: 0, transition: 'transform .9s cubic-bezier(.2,.8,.2,1), opacity .6s' }}><FotoCheia src={p.imagens[1]} /></Box>}
        </Link>
        <Stack spacing={0.75} sx={{ position: 'absolute', left: 10, top: 10, alignItems: 'flex-start', pointerEvents: 'none' }}>
          {p.imperdivel ? <Chip size="small" label={desconto > 0 ? `Imperdível −${desconto}%` : 'Imperdível'} sx={selo('imperdivel')} />
            : desconto > 0 && <Chip size="small" label={`−${desconto}%`} sx={selo('escuro')} />}
          {!esgotado && restam === 1 && <Chip size="small" label="Última peça" sx={selo('claro')} />}
          {!esgotado && restam > 1 && restam <= 3 && <Chip size="small" label={`Restam ${restam}`} sx={selo('claro')} />}
        </Stack>
        {esgotado && <Box sx={{ position: 'absolute', left: 10, right: 10, bottom: 10, borderRadius: 2.5, bgcolor: 'rgba(46,37,32,.85)', backdropFilter: 'blur(6px)', color: 'marca.creme', textAlign: 'center', py: 1, fontSize: 12, fontWeight: 600 }}>Esgotado</Box>}
        <AdicaoRapida p={p} />
        <FolhaRapida p={p} />
      </Box>
      <BotaoFavorito produtoId={p.id} nome={p.nome} sx={{ position: 'absolute', right: 10, top: 10, zIndex: 3 }} />
      <Box sx={{ pt: 1.75, px: 0.25 }}>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Typography noWrap sx={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'text.secondary' }}>{p.marca}</Typography>
          {!esgotado && tamanhos.length > 0 && <Typography noWrap sx={{ fontSize: '0.7rem', color: 'text.secondary' }} aria-label={`Tamanhos disponíveis: ${tamanhos.join(', ')}`}>{tamanhos.slice(0, 5).join(' · ')}{tamanhos.length > 5 ? ' +' : ''}</Typography>}
        </Stack>
        <Typography component="h3" sx={{ mt: 0.5, fontSize: '0.95rem', lineHeight: 1.35, fontWeight: 500, color: 'marca.marrom-950', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          <LinkSimples href={href} prefetch="hover" sx={{ ...linkSemEstilo, backgroundImage: 'linear-gradient(currentColor,currentColor)', backgroundSize: '0 1px', backgroundRepeat: 'no-repeat', backgroundPosition: '0 100%', transition: 'background-size .35s', '&:hover': { backgroundSize: '100% 1px' } }}>{(p.cores?.length ?? 0) > 1 ? nomeDoModelo(p.nome) : p.nome}</LinkSimples>
        </Typography>
        <Stack direction="row" spacing={1} sx={{ mt: 0.75, alignItems: 'baseline', flexWrap: 'wrap' }}>
          <Typography data-preco sx={{ fontWeight: 800, fontSize: '1.02rem', letterSpacing: '-0.01em', color: vermelho ? 'imperdivel.main' : 'marca.marrom-950' }}>{brl(p.preco)}</Typography>
          {desconto > 0 && <Typography component="s" sx={{ fontSize: '0.8rem', color: 'text.secondary' }}>{brl(p.precoCheio)}</Typography>}
        </Stack>
        {parcelas > 1 && <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.25 }}>ou {parcelas}x de {brl(p.preco / parcelas)}</Typography>}
        <CoresDoCard cores={p.cores ?? []} atual={p.referencia} />
      </Box>
    </Box>
  );
}

/** Título de seção: chamada pequena, título em serifa e, à direita, as setas do trilho e o "Ver tudo". */
export function TituloSecao({ titulo, sobre, link, rotuloLink = 'Ver tudo', extra, setas }: { titulo: ReactNode; sobre?: ReactNode; link?: string | null; rotuloLink?: string; extra?: ReactNode; setas?: ReactNode }) {
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-end', justifyContent: 'space-between', mb: { xs: 3, sm: 4 } }}>
      <Box sx={{ minWidth: 0 }}>
        {sobre && <Typography sx={estiloRotulo}>{sobre}</Typography>}
        <Typography component="h2" sx={{ ...estiloTitulo, fontSize: 'clamp(1.75rem, 1.2rem + 2vw, 2.75rem)', lineHeight: 1.02, mt: 0.75 }}>{titulo}</Typography>
      </Box>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexShrink: 0 }}>
        {setas}
        {link && (
          <Button href={link} variant="outlined" endIcon={<ArrowForward />} sx={{ flexShrink: 0, borderRadius: 2.5, height: 44, px: 2.25, borderColor: 'marca.borda-forte', color: 'marca.marrom-950', '&:hover': { bgcolor: 'marca.marrom-950', color: 'marca.creme' } }}>
            {rotuloLink}
          </Button>
        )}
        {extra}
      </Stack>
    </Stack>
  );
}

/** Vitrine: trilho com arraste e setas em todas as telas. */
export function Vitrine({ titulo, sobre, produtos, parcelas, link, rotuloLink, extra }: { titulo: ReactNode; sobre?: ReactNode; produtos: Cartao[]; parcelas: number; link?: string | null; rotuloLink?: string; extra?: ReactNode }) {
  if (!produtos.length) return null;
  const rotulo = typeof titulo === 'string' ? titulo : 'Peças';
  return (
    <Box component="section" sx={{ minWidth: 0 }}>
      <Trilho rotulo={rotulo} larguras={{ xs: '64%', sm: '40%', md: '30%', lg: '23.2%' }}
        itens={produtos.map(p => ({ chave: p.id, no: <CartaoProduto p={p} parcelas={parcelas} /> }))}
        cabecalho={setas => <TituloSecao titulo={titulo} sobre={sobre} link={link} rotuloLink={rotuloLink} extra={extra} setas={setas} />} />
    </Box>
  );
}

export function GradeProdutos({ produtos, parcelas, carrossel = false, colunas }: { produtos: Cartao[]; parcelas: number; carrossel?: boolean; colunas?: number }) {
  if (carrossel)
    return <Trilho rotulo="Peças" itens={produtos.map(p => ({ chave: p.id, no: <CartaoProduto p={p} parcelas={parcelas} /> }))} />;
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: `repeat(${colunas && colunas <= 2 ? colunas : 2}, 1fr)`, md: 'repeat(3, 1fr)', xl: `repeat(${colunas && colunas >= 3 ? colunas : 4}, 1fr)` }, columnGap: { xs: 1.5, sm: 2.5 }, rowGap: { xs: 4, sm: 5 } }}>
      {produtos.map((p, i) => (
        <Box key={p.id} sx={{ minWidth: 0, animation: 'cartao-entra .5s cubic-bezier(.2,.8,.2,1) both', animationDelay: `${(i % 12) * 30}ms`, '@keyframes cartao-entra': { from: { opacity: 0, transform: 'translateY(12px)' } }, '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }}>
          <CartaoProduto p={p} parcelas={parcelas} prioridade={i < 4} />
        </Box>
      ))}
    </Box>
  );
}
