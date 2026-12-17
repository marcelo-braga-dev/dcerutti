import { forwardRef, useState } from 'react';
import { Box, Button, ButtonBase, Card, Chip, IconButton, Link, Stack, TextField, Typography } from '@mui/material';
import { CheckRounded, CloseRounded, ContentPasteRounded, ImageSearchRounded, OpenInNewRounded, SearchRounded, ZoomInRounded } from '@mui/icons-material';
import { Etiqueta, Foto } from '@/Components/ui/Basicos';
import { corDaNota, lerColado, type Candidata, type Colado, type ProdutoRevisao } from './tipos';

type Props = {
  produto: ProdutoRevisao; escolhidas: number[]; ativo: boolean; ocupado: boolean; buscaWeb: boolean;
  escolher: (id: number, varias: boolean) => void; aprovar: () => void; recusar: () => void; buscar: (consulta: string) => void;
  colar: (c: Colado) => void; ampliar: (c: Candidata) => void; focar: () => void;
};

/**
 * Um produto na fila de fotos (docs/34). Sem chave nenhuma: os botões abrem a busca de imagens já pronta; a pessoa copia
 * a foto ("Copiar imagem") e cola aqui com Ctrl+V, ou arrasta a foto para o cartão. Se houver sugestões, clique escolhe
 * uma (Ctrl/⌘ ou Shift, várias) e "Usar esta foto" põe no produto.
 */
export const CartaoRevisao = forwardRef<HTMLDivElement, Props>(function CartaoRevisao({ produto: p, escolhidas, ativo, ocupado, buscaWeb, escolher, aprovar, recusar, buscar, colar, ampliar, focar }, ref) {
  const [consulta, setConsulta] = useState(p.consulta);
  const [buscando, setBuscando] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const soltar = (e: React.DragEvent) => {
    e.preventDefault();
    setArrastando(false);
    focar();
    const c = lerColado(e.dataTransfer);
    if (c) colar(c);
  };
  return (
    <Card ref={ref} variant="outlined" onClick={focar}
      onDragOver={e => { e.preventDefault(); setArrastando(true); }} onDragLeave={() => setArrastando(false)} onDrop={soltar}
      sx={{ p: { xs: 1.5, sm: 2 }, display: 'grid', gridTemplateColumns: { md: '250px 1fr' }, gap: 2, borderWidth: 2, borderColor: arrastando || ativo ? 'primary.main' : 'divider', bgcolor: arrastando ? 'action.hover' : undefined, scrollMarginTop: 96, opacity: ocupado ? 0.5 : 1, transition: 'opacity .15s' }}>
      <Box sx={{ minWidth: 0 }}>
        <Stack direction="row" sx={{ gap: 0.5, flexWrap: 'wrap', mb: 0.75 }}>
          {p.marca && <Etiqueta>{p.marca}</Etiqueta>}
          {!p.ativo && <Etiqueta cor="cinza">Inativo</Etiqueta>}
          {p.fotos.length > 0 && <Etiqueta cor="oliva">{p.fotos.length === 1 ? 'Já tem 1 foto' : `Já tem ${p.fotos.length} fotos`}</Etiqueta>}
        </Stack>
        <Typography sx={{ fontWeight: 800, lineHeight: 1.25 }}>{p.nome}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
          Ref. <strong>{p.referencia}</strong>{p.cor ? ` · ${p.cor}` : ''}<br />
          {p.tamanhos && <>{p.tamanhos} · </>}{p.estoque} em estoque
          {p.eans.length > 0 && <><br /><Box component="span" sx={{ fontSize: 12 }}>EAN {p.eans.join(', ')}</Box></>}
        </Typography>
        {p.fotos.length > 0 && <Stack direction="row" sx={{ gap: 0.5, mt: 1 }}>{p.fotos.map(f => <Foto key={f} src={f} largura={36} />)}</Stack>}
        <Link href={`/painel/produtos/${p.id}`} target="_blank" variant="body2" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, mt: 1 }}>Abrir produto <OpenInNewRounded sx={{ fontSize: 14 }} /></Link>
      </Box>
      <Box sx={{ minWidth: 0 }}>
        <Stack direction="row" sx={{ gap: 0.75, flexWrap: 'wrap', alignItems: 'center', mb: 1.25 }}>
          <Typography variant="body2" sx={{ fontWeight: 700, mr: 0.5, display: 'flex', alignItems: 'center', gap: 0.5 }}><ImageSearchRounded fontSize="small" />Procurar:</Typography>
          {p.buscas.map((b, i) => (
            <Button key={b.url} size="small" variant={i === 0 ? 'contained' : 'outlined'} color={i === 0 ? 'primary' : 'inherit'} href={b.url} target="_blank" rel="noopener noreferrer" onClick={e => { e.stopPropagation(); focar(); }}
              title={i === 0 ? 'Atalho: G' : undefined}>{b.rotulo}</Button>
          ))}
        </Stack>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(132px, 1fr))', gap: 1.25 }}>
          <Box sx={{ border: '2px dashed', borderColor: arrastando ? 'primary.main' : 'divider', borderRadius: 1.5, aspectRatio: '3 / 4', display: 'grid', placeItems: 'center', textAlign: 'center', p: 1, color: 'text.secondary', minHeight: 150 }}>
            <Box>
              <ContentPasteRounded />
              <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }}>Cole aqui a foto</Typography>
              <Typography variant="caption" sx={{ display: 'block', lineHeight: 1.3 }}>Na busca: botão direito → “Copiar imagem”. Aqui: Ctrl+V. Ou arraste a foto.</Typography>
            </Box>
          </Box>
          {p.candidatas.map((c, i) => {
            const ordem = escolhidas.indexOf(c.id);
            return (
              <Box key={c.id} sx={{ position: 'relative' }}>
                <ButtonBase onClick={e => { e.stopPropagation(); focar(); escolher(c.id, e.ctrlKey || e.metaKey || e.shiftKey); }} aria-pressed={ordem >= 0} aria-label={`Sugestão ${i + 1}: ${c.fonte}, nota ${c.confianca}`}
                  sx={{ display: 'block', width: '100%', borderRadius: 1.5, overflow: 'hidden', outline: '3px solid', outlineColor: ordem >= 0 ? 'primary.main' : 'transparent', outlineOffset: -3, bgcolor: '#fff', border: '1px solid', borderColor: 'divider' }}>
                  <Box component="img" src={c.miniatura} alt="" loading="lazy" sx={{ width: '100%', aspectRatio: '3 / 4', objectFit: 'contain', display: 'block' }} />
                  <Box sx={{ px: 0.75, py: 0.5, textAlign: 'left', borderTop: '1px solid', borderColor: 'divider' }}>
                    <Stack direction="row" sx={{ gap: 0.5, alignItems: 'center' }}>
                      <Chip size="small" label={c.confianca} color={corDaNota(c.confianca)} sx={{ height: 18, fontSize: 11, fontWeight: 700 }} />
                      <Typography variant="caption" noWrap title={c.fonte} sx={{ fontWeight: 600 }}>{c.fonte}</Typography>
                    </Stack>
                    <Typography variant="caption" color="text.secondary" noWrap title={`${c.origemRotulo}: ${c.motivo}`} sx={{ display: 'block', fontSize: 11 }}>{c.motivo} · {c.largura}×{c.altura}</Typography>
                  </Box>
                </ButtonBase>
                {ordem >= 0 && <Box sx={{ position: 'absolute', top: 6, left: 6, width: 22, height: 22, borderRadius: '50%', bgcolor: 'primary.main', color: 'primary.contrastText', fontSize: 12, fontWeight: 800, display: 'grid', placeItems: 'center' }}>{escolhidas.length > 1 ? ordem + 1 : <CheckRounded sx={{ fontSize: 16 }} />}</Box>}
                {i < 9 && <Box sx={{ position: 'absolute', top: 6, right: 34, fontSize: 11, color: 'text.secondary', bgcolor: 'rgba(255,255,255,.85)', px: 0.5, borderRadius: 0.5 }}>{i + 1}</Box>}
                <IconButton size="small" aria-label="Ampliar" onClick={e => { e.stopPropagation(); ampliar(c); }} sx={{ position: 'absolute', top: 2, right: 2, bgcolor: 'rgba(255,255,255,.85)', '&:hover': { bgcolor: '#fff' } }}><ZoomInRounded fontSize="small" /></IconButton>
              </Box>
            );
          })}
        </Box>
        {(p.candidatas.length > 0 || buscaWeb) && (
          <Stack direction={{ xs: 'column', lg: 'row' }} sx={{ gap: 1, mt: 1.5, alignItems: { lg: 'center' } }}>
            {p.candidatas.length > 0 && (
              <Stack direction="row" sx={{ gap: 1 }}>
                <Button variant="contained" startIcon={<CheckRounded />} disabled={!escolhidas.length || ocupado} onClick={e => { e.stopPropagation(); aprovar(); }}>
                  {escolhidas.length > 1 ? `Usar estas ${escolhidas.length}` : 'Usar esta foto'}
                </Button>
                <Button variant="outlined" color="error" startIcon={<CloseRounded />} disabled={ocupado} onClick={e => { e.stopPropagation(); recusar(); }}>Nenhuma serve</Button>
              </Stack>
            )}
            {buscaWeb && (
              <Box component="form" sx={{ display: 'flex', gap: 1, flex: 1, minWidth: 0 }} onClick={e => e.stopPropagation()}
                onSubmit={async e => { e.preventDefault(); setBuscando(true); await buscar(consulta); setBuscando(false); }}>
                <TextField size="small" value={consulta} onChange={e => setConsulta(e.target.value)} placeholder="Buscar sugestões com outro texto" fullWidth slotProps={{ htmlInput: { 'data-busca': p.id } }} />
                <Button type="submit" variant="outlined" startIcon={<SearchRounded />} loading={buscando} sx={{ flexShrink: 0 }}>Sugerir</Button>
              </Box>
            )}
          </Stack>
        )}
      </Box>
    </Card>
  );
});
