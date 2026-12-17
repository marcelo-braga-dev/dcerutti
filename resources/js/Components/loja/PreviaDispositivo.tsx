import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import createCache from '@emotion/cache';
import { CacheProvider } from '@emotion/react';
import { Box, Skeleton, Stack } from '@mui/material';

export type Dispositivo = 'computador' | 'tablet' | 'celular';

/** Largura de cada prévia (a do computador ocupa o espaço todo). */
export const LARGURAS: Record<Dispositivo, number | null> = { computador: null, tablet: 834, celular: 390 };

const DOCUMENTO = '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"></head><body></body></html>';

/** CSS da página (fontes, loja.css): o iframe recebe uma cópia. Os estilos do Emotion ficam de fora, ele tem o seu. */
const ehEstilo = (no: Node): no is HTMLElement =>
  (no instanceof HTMLLinkElement && no.rel === 'stylesheet') || (no instanceof HTMLStyleElement && !no.hasAttribute('data-emotion'));

/**
 * Prévia da página num iframe do mesmo site, na largura do dispositivo escolhido: assim os pontos de quebra (xs, md,
 * lg…) e o `100vw` valem para a largura da prévia, não para a janela. O conteúdo é desenhado pelo próprio React
 * (portal), então contexto, estado e eventos seguem os do editor. `aoCarregar` entrega o documento do iframe.
 */
export function PreviaDispositivo({ dispositivo, aoCarregar, children }: { dispositivo: Dispositivo; aoCarregar?: (doc: Document | null) => void; children: ReactNode }) {
  const quadro = useRef<HTMLIFrameElement>(null);
  const [doc, setDoc] = useState<Document | null>(null);
  const cache = useMemo(() => (doc ? createCache({ key: 'previa', container: doc.head }) : null), [doc]);

  useEffect(() => {
    if (!doc) return;
    const copiar = (no: Node) => { if (ehEstilo(no)) doc.head.appendChild(doc.importNode(no, true)); };
    document.head.childNodes.forEach(copiar);
    // CSS que chega depois (pedaços carregados sob demanda, ou o Vite em desenvolvimento).
    const observador = new MutationObserver(m => m.forEach(r => r.addedNodes.forEach(copiar)));
    observador.observe(document.head, { childList: true });
    aoCarregar?.(doc);
    return () => { observador.disconnect(); aoCarregar?.(null); };
  }, [doc]); // eslint-disable-line react-hooks/exhaustive-deps

  const largura = LARGURAS[dispositivo];
  const moldura = dispositivo !== 'computador';
  return (
    <Box sx={{ position: 'relative', height: '100%', mx: 'auto', width: largura ? `min(100%, ${largura + (moldura ? 24 : 0)}px)` : '100%', transition: 'width .45s cubic-bezier(.2,.8,.2,1)',
      ...(moldura ? { p: '12px', borderRadius: dispositivo === 'celular' ? '44px' : '32px', bgcolor: '#1d1916', boxShadow: '0 40px 80px -40px rgba(46,37,32,.6), inset 0 0 0 1px rgba(255,255,255,.08)' } : {}) }}>
      {dispositivo === 'celular' && <Box aria-hidden sx={{ position: 'absolute', zIndex: 2, top: 20, left: '50%', transform: 'translateX(-50%)', width: 96, height: 26, borderRadius: 999, bgcolor: '#1d1916' }} />}
      <Box component="iframe" ref={quadro} title="Prévia da página inicial" srcDoc={DOCUMENTO} onLoad={() => setDoc(quadro.current?.contentDocument ?? null)}
        sx={{ display: 'block', width: '100%', height: '100%', border: 0, bgcolor: 'background.paper', borderRadius: moldura ? (dispositivo === 'celular' ? '32px' : '22px') : 0, boxShadow: moldura ? 'none' : '0 0 0 1px rgba(46,37,32,.08)' }} />
      {!doc && (
        <Stack spacing={3} sx={{ position: 'absolute', inset: moldura ? 12 : 0, p: 4, bgcolor: 'background.paper', borderRadius: moldura ? '22px' : 0 }}>
          <Skeleton variant="rounded" height={36} />
          <Stack direction="row" spacing={4} sx={{ flex: 1 }}>
            <Stack spacing={2} sx={{ flex: 1, justifyContent: 'center' }}><Skeleton width="40%" /><Skeleton variant="rounded" height={120} /><Skeleton width="80%" /><Skeleton width="60%" /></Stack>
            <Skeleton variant="rounded" sx={{ flex: 1.2, height: 'auto', display: { xs: 'none', md: 'block' } }} />
          </Stack>
        </Stack>
      )}
      {doc && cache && createPortal(<CacheProvider value={cache}>{children}</CacheProvider>, doc.body)}
    </Box>
  );
}
