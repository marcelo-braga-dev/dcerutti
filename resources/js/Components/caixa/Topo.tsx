import { useState } from 'react';
import { usePage } from '@inertiajs/react';
import { Avatar, Badge, Box, Button, ButtonBase, IconButton, Menu, MenuItem, Stack, Tooltip, Typography } from '@mui/material';
import { ArrowBack, DeleteOutlined, Fullscreen, FullscreenExit, KeyboardOutlined, PauseCircleOutlined, ReceiptLongOutlined, VolumeOff, VolumeUp } from '@mui/icons-material';
import { BotaoWhatsApp } from '@/Components/painel/JanelaWhatsApp';
import { brl } from '@/lib/dinheiro';
import { definirMudo, estaMudo } from './som';
import { hora, type TurnoResumo } from './Turno';
import type { Venda } from './useVenda';
import { rotuloPapel } from '@/lib/papeis';

/**
 * Topo do caixa (docs/32): voltar, a marca, o turno (aberto desde… / fechado) que abre o painel do turno (F9), o total de
 * hoje (vendas do dia), as vendas em espera, som, atalhos, tela cheia e quem está no caixa.
 */
export function Topo({ turno, resumo, espera, resumir, retomar, descartar, abrirTurno, abrirAtalhos }: {
  turno: TurnoResumo | null; resumo: { total: number; vendas: number }; espera: Venda[]; resumir: (v: Venda) => { pecas: number; total: number };
  retomar: (id: string) => void; descartar: (id: string) => void; abrirTurno: () => void; abrirAtalhos: () => void;
}) {
  const { usuario, identidade } = usePage().props;
  const [mudo, setMudo] = useState(estaMudo);
  const [cheia, setCheia] = useState(false);
  const [ancora, setAncora] = useState<HTMLElement | null>(null);
  const cor = 'rgba(246,242,236,.72)';
  const alternarTela = () => {
    if (document.fullscreenElement) document.exitFullscreen().then(() => setCheia(false), () => {});
    else document.documentElement.requestFullscreen?.().then(() => setCheia(true), () => {});
  };
  return (
    <Stack component="header" direction="row" sx={{ flexShrink: 0, height: 60, bgcolor: 'marca.marrom-950', color: 'marca.creme', alignItems: 'center', gap: { xs: 0.75, sm: 1.5 }, px: { xs: 1, sm: 2 } }}>
      <Tooltip title="Voltar ao painel"><IconButton href="/painel" aria-label="Voltar ao painel" sx={{ color: 'marca.creme' }}><ArrowBack /></IconButton></Tooltip>
      <Stack direction="row" spacing={1.25} sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center', minWidth: 0 }}>
        <Box component="img" src={identidade.logoClara.url} alt={identidade.nome} sx={{ height: 30, width: 'auto' }} />
        <Typography sx={{ fontSize: 11, fontWeight: 700, letterSpacing: '.16em', textTransform: 'uppercase', color: 'marca.areia', borderLeft: '1px solid rgba(246,242,236,.2)', pl: 1.25 }}>Caixa</Typography>
      </Stack>

      <ButtonBase onClick={abrirTurno} aria-label="Turno do caixa (F9)" focusRipple
        sx={{ ml: { md: 1 }, display: 'flex', alignItems: 'center', gap: 1, px: 1.5, height: 38, borderRadius: 99, border: '1px solid rgba(246,242,236,.2)', color: 'marca.creme', '&:hover': { bgcolor: 'rgba(246,242,236,.08)' } }}>
        <Box sx={{ position: 'relative', width: 10, height: 10, borderRadius: '50%', bgcolor: turno ? '#7fc35a' : '#ff8a75', ...(turno ? { '&::after': { content: '""', position: 'absolute', inset: 0, borderRadius: '50%', bgcolor: '#7fc35a', animation: 'pulso 2s ease-out infinite' }, '@keyframes pulso': { from: { transform: 'scale(1)', opacity: 0.7 }, to: { transform: 'scale(2.6)', opacity: 0 } } } : {}) }} />
        <Box sx={{ textAlign: 'left', lineHeight: 1.1 }}>
          <Typography sx={{ fontSize: 13, fontWeight: 700 }}>{turno ? 'Caixa aberto' : 'Caixa fechado'}</Typography>
          {turno && <Typography sx={{ fontSize: 11, color: cor, display: { xs: 'none', sm: 'block' } }}>desde {hora(turno.abertoEm)}{turno.abertoPor ? ` · ${turno.abertoPor.split(' ')[0]}` : ''}</Typography>}
        </Box>
      </ButtonBase>

      <Box sx={{ flex: 1 }} />

      <Tooltip title={`${resumo.vendas} ${resumo.vendas === 1 ? 'venda' : 'vendas'} hoje · ver as vendas do dia`}>
        <Button href="/caixa/vendas" startIcon={<ReceiptLongOutlined />} sx={{ color: 'marca.creme', height: 38, borderRadius: 99, px: 1.5, border: '1px solid rgba(246,242,236,.2)', '&:hover': { bgcolor: 'rgba(246,242,236,.08)' } }}>
          <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' }, fontSize: 11, fontWeight: 700, letterSpacing: '.12em', textTransform: 'uppercase', color: 'marca.areia', mr: 1 }}>Hoje</Box>
          <Box component="span" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{brl(resumo.total)}</Box>
        </Button>
      </Tooltip>

      <Tooltip title={espera.length ? 'Vendas em espera' : 'Nenhuma venda em espera (F7 guarda a atual)'}>
        <IconButton onClick={e => espera.length && setAncora(e.currentTarget)} aria-label="Vendas em espera" sx={{ color: 'marca.creme' }}>
          <Badge badgeContent={espera.length} color="secondary"><PauseCircleOutlined /></Badge>
        </IconButton>
      </Tooltip>
      <Menu anchorEl={ancora} open={!!ancora} onClose={() => setAncora(null)} slotProps={{ paper: { sx: { minWidth: 300, borderRadius: 2 } } }}>
        <Typography sx={{ px: 2, pt: 1, pb: 0.5, fontSize: 11, fontWeight: 700, letterSpacing: '.1em', textTransform: 'uppercase', color: 'text.secondary' }}>Em espera</Typography>
        {espera.map(v => {
          const r = resumir(v);
          return (
            <MenuItem key={v.id} onClick={() => { retomar(v.id); setAncora(null); }} sx={{ gap: 1.5, py: 1 }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography noWrap sx={{ fontWeight: 600, fontSize: 14 }}>{v.cliente?.nome ?? 'Sem cliente'}</Typography>
                <Typography variant="caption" color="text.secondary">{r.pecas} {r.pecas === 1 ? 'peça' : 'peças'} · guardada às {hora(new Date(v.criadaEm).toISOString())}</Typography>
              </Box>
              <Typography sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{brl(r.total)}</Typography>
              <IconButton size="small" onClick={e => { e.stopPropagation(); descartar(v.id); if (espera.length <= 1) setAncora(null); }} aria-label="Descartar esta venda"><DeleteOutlined fontSize="small" /></IconButton>
            </MenuItem>
          );
        })}
      </Menu>

      <Tooltip title={mudo ? 'Ligar o som' : 'Desligar o som'}>
        <IconButton onClick={() => { definirMudo(!mudo); setMudo(!mudo); }} aria-label={mudo ? 'Ligar o som' : 'Desligar o som'} sx={{ color: 'marca.creme', display: { xs: 'none', sm: 'inline-flex' } }}>{mudo ? <VolumeOff /> : <VolumeUp />}</IconButton>
      </Tooltip>
      <BotaoWhatsApp cor="marca.creme" />
      <Tooltip title="Atalhos do teclado (?)"><IconButton onClick={abrirAtalhos} aria-label="Atalhos do teclado" sx={{ color: 'marca.creme', display: { xs: 'none', lg: 'inline-flex' } }}><KeyboardOutlined /></IconButton></Tooltip>
      <Tooltip title="Tela cheia"><IconButton onClick={alternarTela} aria-label="Tela cheia" sx={{ color: 'marca.creme', display: { xs: 'none', lg: 'inline-flex' } }}>{cheia ? <FullscreenExit /> : <Fullscreen />}</IconButton></Tooltip>
      <Tooltip title={`${usuario?.nome} · ${rotuloPapel(usuario?.papel).toLowerCase()}`}>
        <Avatar src={usuario?.foto ?? undefined} alt="" sx={{ width: 34, height: 34, fontSize: 14, fontWeight: 700, bgcolor: 'secondary.main', display: { xs: 'none', sm: 'flex' } }}>{usuario?.nome?.trim()[0]?.toUpperCase()}</Avatar>
      </Tooltip>
    </Stack>
  );
}
