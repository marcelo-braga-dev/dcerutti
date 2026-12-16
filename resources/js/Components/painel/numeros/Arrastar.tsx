import type { ReactNode } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { Box, Card, Stack } from '@mui/material';
import { DragIndicator } from '@mui/icons-material';

/** Linha que se arrasta pela alça. Tudo o que arrastar faz também está no menu, para celular e teclado. */
export function Alca({ id, rotulo, nome, children }: { id: string; rotulo: string; nome: string; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id, data: { nome } });
  return (
    <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5, minWidth: 0, flex: 1, opacity: isDragging ? 0.3 : 1 }}>
      <Box component="button" type="button" ref={setNodeRef} {...attributes} {...listeners} aria-label={rotulo}
        sx={{ touchAction: 'none', cursor: 'grab', border: 0, borderRadius: 0.6, bgcolor: 'transparent', color: 'marca.borda-forte', px: 0, py: 0.75, display: 'flex', flexShrink: 0, '&:hover, &:focus-visible': { color: 'text.primary' } }}><DragIndicator fontSize="small" /></Box>
      {children}
    </Stack>
  );
}

/** Cartão que recebe uma pessoa solta em cima dele. */
export function Solta({ id, rotulo, tom, sx, children }: { id: string; rotulo: string; tom?: Record<string, string>; sx?: object; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return <Card component="section" ref={setNodeRef} aria-label={rotulo} style={tom} variant="outlined" sx={{ borderRadius: 1.6, overflow: 'hidden', transition: 'box-shadow .15s, background-color .15s', ...(isOver ? { boxShadow: t => `0 0 0 2px ${t.palette.whatsapp.main}`, bgcolor: 'marca.bege' } : {}), ...sx }}>{children}</Card>;
}
