import { ToggleButton, ToggleButtonGroup, Tooltip } from '@mui/material';
import { AllInclusive, Language, Storefront } from '@mui/icons-material';

export type Canal = 'online' | 'loja' | null;

/**
 * Canal de venda (docs/31): Todos, Online (site e seleção da vendedora pelo WhatsApp) e Na loja (caixa e vendas
 * manuais). Com `href`, cada opção é um link (filtro no servidor); com `mudar`, filtra na própria tela.
 * `compacto`: só os ícones (32 px), com o nome na dica; usado nos cabeçalhos dos quadros.
 */
export function SeletorCanal({ valor, href, mudar, compacto = false }: { valor: Canal; href?: (c: Canal) => string; mudar?: (c: Canal) => void; compacto?: boolean }) {
  const props = (c: Canal) => (href ? { component: 'a' as const, href: href(c) } : { onClick: () => mudar?.(c) });
  const opcoes = [
    { valor: 'todos', canal: null, rotulo: 'Todos os canais', icone: <AllInclusive fontSize="small" /> },
    { valor: 'online', canal: 'online', rotulo: 'Online', icone: <Language fontSize="small" /> },
    { valor: 'loja', canal: 'loja', rotulo: 'Na loja', icone: <Storefront fontSize="small" /> },
  ] as const;
  return (
    <ToggleButtonGroup exclusive size="small" value={valor ?? 'todos'} aria-label="Canal de venda"
      sx={{ bgcolor: 'background.paper', '& .MuiToggleButton-root': compacto ? { height: 32, minWidth: 32, px: 0.75, '& .MuiSvgIcon-root': { fontSize: 18 } } : { gap: 0.75, px: 1.5, textTransform: 'none', fontWeight: 600 } }}>
      {opcoes.map(o => compacto
        ? <Tooltip key={o.valor} title={o.rotulo} arrow><ToggleButton value={o.valor} aria-label={o.rotulo} {...props(o.canal)}>{o.icone}</ToggleButton></Tooltip>
        : <ToggleButton key={o.valor} value={o.valor} {...props(o.canal)}>{o.valor !== 'todos' && o.icone}{o.rotulo}</ToggleButton>)}
    </ToggleButtonGroup>
  );
}
