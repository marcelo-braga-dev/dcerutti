import { ToggleButton, ToggleButtonGroup } from '@mui/material';
import { Language, Storefront } from '@mui/icons-material';

export type Canal = 'online' | 'loja' | null;

/**
 * Canal de venda (docs/31): Todos, Online (site e seleção da vendedora pelo WhatsApp) e Na loja (caixa e vendas
 * manuais). Com `href`, cada opção é um link (filtro no servidor); com `mudar`, filtra na própria tela.
 */
export function SeletorCanal({ valor, href, mudar }: { valor: Canal; href?: (c: Canal) => string; mudar?: (c: Canal) => void }) {
  const props = (c: Canal) => (href ? { component: 'a' as const, href: href(c) } : { onClick: () => mudar?.(c) });
  return (
    <ToggleButtonGroup exclusive size="small" value={valor ?? 'todos'} aria-label="Canal de venda" sx={{ bgcolor: 'background.paper', '& .MuiToggleButton-root': { gap: 0.75, px: 1.5, textTransform: 'none', fontWeight: 600 } }}>
      <ToggleButton value="todos" {...props(null)}>Todos os canais</ToggleButton>
      <ToggleButton value="online" {...props('online')}><Language fontSize="small" />Online</ToggleButton>
      <ToggleButton value="loja" {...props('loja')}><Storefront fontSize="small" />Na loja</ToggleButton>
    </ToggleButtonGroup>
  );
}
