import { forwardRef, useState } from 'react';
import { Box, Button, ButtonBase, Card, Chip, IconButton, Link, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { CheckRounded, CloseRounded, OpenInNewRounded, SearchRounded, ZoomInRounded } from '@mui/icons-material';
import { Etiqueta, Foto } from '@/Components/ui/Basicos';
import { corDaNota, type Candidata, type ProdutoRevisao } from './tipos';

type Props = {
  produto: ProdutoRevisao; escolhidas: number[]; ativo: boolean; ocupado: boolean; buscaWeb: boolean;
  escolher: (id: number, varias: boolean) => void; aprovar: () => void; recusar: () => void; buscar: (consulta: string) => void;
  ampliar: (c: Candidata) => void; focar: () => void;
};

/**
 * Um produto na revisão de fotos (docs/34): os dados para conferir à esquerda e as sugestões à direita. Clique escolhe
 * uma; Ctrl/⌘ ou Shift escolhe várias (na ordem do clique, a primeira vira a capa).
 */
export const CartaoRevisao = forwardRef<HTMLDivElement, Props>(function CartaoRevisao({ produto: p, escolhidas, ativo, ocupado, buscaWeb, escolher, aprovar, recusar, buscar, ampliar, focar }, ref) {
  const [consulta, setConsulta] = useState(p.consulta);
  const [buscando, setBuscando] = useState(false);
  return (
    <Card ref={ref} variant="outlined" onClick={focar}
      sx={{ p: { xs: 1.5, sm: 2 }, display: 'grid', gridTemplateColumns: { md: '250px 1fr' }, gap: 2, borderWidth: 2, borderColor: ativo ? 'primary.main' : 'divider', scrollMarginTop: 96, opacity: ocupado ? 0.5 : 1, transition: 'opacity .15s' }}>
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
        {p.candidatas.length === 0 ? (
          <Typography color="text.secondary" sx={{ py: 3 }}>Nenhuma sugestão. Busque com outro texto abaixo.</Typography>
        ) : (
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(132px, 1fr))', gap: 1.25 }}>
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
        )}
        <Stack direction={{ xs: 'column', lg: 'row' }} sx={{ gap: 1, mt: 1.5, alignItems: { lg: 'center' } }}>
          <Stack direction="row" sx={{ gap: 1 }}>
            <Button variant="contained" startIcon={<CheckRounded />} disabled={!escolhidas.length || ocupado} onClick={e => { e.stopPropagation(); aprovar(); }}>
              {escolhidas.length > 1 ? `Usar estas ${escolhidas.length}` : 'Usar esta foto'}
            </Button>
            <Button variant="outlined" color="error" startIcon={<CloseRounded />} disabled={ocupado || !p.candidatas.length} onClick={e => { e.stopPropagation(); recusar(); }}>Nenhuma serve</Button>
          </Stack>
          <Box component="form" sx={{ display: 'flex', gap: 1, flex: 1, minWidth: 0 }} onClick={e => e.stopPropagation()}
            onSubmit={async e => { e.preventDefault(); setBuscando(true); await buscar(consulta); setBuscando(false); }}>
            <Tooltip title={buscaWeb ? 'Busca na web com este texto' : 'A busca na web está desligada: busca só na loja da marca e no site'}>
              <TextField size="small" value={consulta} onChange={e => setConsulta(e.target.value)} placeholder="Buscar com outro texto" fullWidth disabled={!buscaWeb} slotProps={{ htmlInput: { 'data-busca': p.id } }} />
            </Tooltip>
            <Button type="submit" variant="outlined" startIcon={<SearchRounded />} loading={buscando} sx={{ flexShrink: 0 }}>Buscar</Button>
          </Box>
        </Stack>
      </Box>
    </Card>
  );
});
