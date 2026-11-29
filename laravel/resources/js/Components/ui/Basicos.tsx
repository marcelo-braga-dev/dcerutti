import { ETAPAS, etapaDoPedido } from '@/lib/etapa-pedido';
import { srcSetDe } from '@/Components/loja/Vitrine';
import type { ReactNode } from 'react';
import { Alert, Box, Button, Chip, IconButton, Stack, Typography, type ChipProps } from '@mui/material';
import { AddCircle, WhatsApp } from '@mui/icons-material';

/** Título da página com rótulo acima e ações à direita (src/components/ui/basicos.tsx). */
export function CabecalhoPagina({ sobre, titulo, acoes, children }: { sobre?: string; titulo: string; acoes?: ReactNode; children?: ReactNode }) {
  return (
    <Stack direction="row" sx={{ flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2, mb: 3 }}>
      <Box>
        {sobre && <Typography variant="overline" color="secondary" sx={{ lineHeight: 1.5, display: 'block' }}>{sobre}</Typography>}
        <Typography variant="h4" component="h1" sx={{ fontSize: { xs: 26, sm: 32 } }}>{titulo}</Typography>
        {children && <Typography color="text.secondary" sx={{ mt: 1 }}>{children}</Typography>}
      </Box>
      {acoes && <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}>{acoes}</Stack>}
    </Stack>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return (
    <Box sx={{ border: 1, borderStyle: 'dashed', borderColor: 'marca.borda-forte', borderRadius: 3, p: 5, textAlign: 'center', color: 'text.secondary' }}>{children}</Box>
  );
}

export function Aviso({ tipo = 'erro', children }: { tipo?: 'erro' | 'ok' | 'aviso'; children: ReactNode }) {
  return <Alert severity={tipo === 'erro' ? 'error' : tipo === 'ok' ? 'success' : 'warning'} variant="outlined">{children}</Alert>;
}

type CorEtiqueta = 'oliva' | 'cinza' | 'caramelo' | 'contorno' | 'vermelho';

export function Etiqueta({ cor = 'contorno', children, sx }: { cor?: CorEtiqueta; children: ReactNode; sx?: ChipProps['sx'] }) {
  const estilo: Record<CorEtiqueta, ChipProps> = {
    oliva: { color: 'success' }, cinza: { color: 'default' }, caramelo: { color: 'secondary' }, vermelho: { color: 'error' }, contorno: { variant: 'outlined' },
  };
  return <Chip size="small" label={children} {...estilo[cor]} sx={{ height: 22, fontSize: 11, fontWeight: 700, ...sx }} />;
}

/**
 * Status do pedido com a cor da etapa (lib/etapa-pedido.ts). Com `tipo` e `pagamento`, mostra a etapa de trabalho
 * ("Aguardando pagamento", "Pago · confirmar"…); sem eles, ou para a cliente (`cliente`), só Pendente/Confirmado/Cancelado.
 */
export function EtiquetaStatus({ status, tipo, pagamento, entrega, origem, cliente = false }: { status: 'pendente' | 'confirmado' | 'cancelado'; tipo?: string; pagamento?: string | null; entrega?: string | null; origem?: string; cliente?: boolean }) {
  const etapa = etapaDoPedido({ status, tipo, origem, pagamentoSituacao: pagamento, entregaSituacao: entrega });
  const { cor, rotulo } = ETAPAS[etapa];
  // A cliente vê só o que importa para ela: Pendente, Confirmado, Enviado, Entregue ou Cancelado.
  const paraCliente = status === 'cancelado' ? 'Cancelado' : status === 'pendente' ? 'Pendente' : etapa === 'enviado' ? 'Enviado' : etapa === 'concluido' && entrega === 'entregue' ? 'Entregue' : 'Confirmado';
  const texto = cliente || tipo === undefined ? paraCliente : rotulo;
  return (
    <Chip size="small" label={texto}
      sx={{ height: 22, fontSize: 11, fontWeight: 700, bgcolor: cor.fundo, color: cor.texto, '& .MuiChip-label': { display: 'flex', alignItems: 'center', gap: 0.6 },
        '&::before': { content: '""', width: 6, height: 6, borderRadius: '50%', bgcolor: cor.forte, ml: 1, mr: -0.25, flexShrink: 0 } }} />
  );
}

/** Q-09: o tipo é neutro; a cor fica reservada para o status. */
export function EtiquetaTipo({ tipo }: { tipo: 'compra' | 'condicional' }) {
  return <Etiqueta>{tipo === 'condicional' ? 'Condicional' : 'Pedido'}</Etiqueta>;
}

/** Foto da peça em 3:4 com fundo bege; sem foto, só o fundo. */
export function Foto({ src, alt = '', largura = 40, sx }: { src: string | null | undefined; alt?: string; largura?: number; sx?: object }) {
  return (
    <Box sx={{ width: largura, aspectRatio: '3 / 4', borderRadius: 1.5, overflow: 'hidden', bgcolor: 'marca.bege', flexShrink: 0, ...sx }}>
      {src && <Box component="img" src={src} srcSet={srcSetDe(src)} sizes={`${largura * 2}px`} alt={alt} loading="lazy" decoding="async" sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
    </Box>
  );
}

export function BotaoWhatsApp({ href, rotulo, tamanho = 32 }: { href: string; rotulo: string; tamanho?: number }) {
  return (
    <IconButton href={href} target="_blank" rel="noopener" aria-label={rotulo} title={rotulo}
      sx={{ width: tamanho, height: tamanho, bgcolor: 'whatsapp.main', color: '#fff', '&:hover': { bgcolor: 'whatsapp.dark' }, position: 'relative', zIndex: 1 }}>
      <WhatsApp sx={{ fontSize: tamanho * 0.55 }} />
    </IconButton>
  );
}

/**
 * Botão de cadastrar (Novo pedido, Novo cliente…): o mais destacado da página, sempre igual em todo o painel (cor de
 * destaque, maior, arredondado, ícone de mais e sombra).
 */
export function BotaoNovo({ href, onClick, children }: { href?: string; onClick?: () => void; children: ReactNode }) {
  return (
    <Button variant="contained" color="secondary" href={href} onClick={onClick} startIcon={<AddCircle />}
      sx={{ height: 44, px: 2.75, fontSize: 15, fontWeight: 800, borderRadius: 99, whiteSpace: 'nowrap', boxShadow: '0 10px 24px -10px rgba(109,64,42,.7)', '&:hover': { boxShadow: '0 12px 28px -10px rgba(109,64,42,.85)' }, '& .MuiButton-startIcon > svg': { fontSize: 22 } }}>
      {children}
    </Button>
  );
}
