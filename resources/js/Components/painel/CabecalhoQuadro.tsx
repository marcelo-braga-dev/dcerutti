import type { ReactNode } from 'react';
import { router } from '@inertiajs/react';
import { Box, Button, IconButton, MenuItem, Stack, TextField, ToggleButton, ToggleButtonGroup, Tooltip, Typography } from '@mui/material';
import { AddCircle, Groups, InfoOutlined, Today, ViewKanban, ViewList } from '@mui/icons-material';
import { Pessoa } from '@/Components/ui/Basicos';

/** Altura única dos controles do cabeçalho dos quadros (busca, botões, filtros). */
export const ALTURA_CONTROLE = 32;

/**
 * Cabeçalho compacto das páginas de quadro (kanban): título, filtros e ações numa linha só (controles de 32 px, só
 * ícones com dica) e, embaixo, as pílulas das etapas. O quadro fica com o resto da tela, sem rolagem vertical.
 * A explicação de uso (`ajuda`) fica no ícone ⓘ ao lado do título.
 */
export function CabecalhoQuadro({ titulo, ajuda, filtros, acoes, pilulas }: { titulo: string; ajuda?: ReactNode; filtros?: ReactNode; acoes?: ReactNode; pilulas?: ReactNode }) {
  return (
    <Box sx={{ mt: { md: -1.5 }, mb: 1 }}>
      <Stack direction="row" useFlexGap sx={{ alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.25, mr: 0.75 }}>
          <Typography variant="h4" component="h1" sx={{ fontSize: 19, lineHeight: 1.2, fontWeight: 700 }}>{titulo}</Typography>
          {ajuda && (
            <Tooltip title={ajuda} arrow enterTouchDelay={0}>
              <InfoOutlined tabIndex={0} aria-label="Como usar o quadro" sx={{ fontSize: 16, color: 'text.secondary', cursor: 'help' }} />
            </Tooltip>
          )}
        </Stack>
        {filtros}
        <Box sx={{ flex: 1 }} />
        {acoes && <Stack direction="row" useFlexGap sx={{ gap: 0.5, alignItems: 'center' }}>{acoes}</Stack>}
      </Stack>
      {pilulas && <Box sx={{ mt: 0.75 }}>{pilulas}</Box>}
    </Box>
  );
}

/** Botão só com ícone e dica. `destaque`: cheio na cor da marca (ação principal, como "Novo pedido"). */
export function AcaoIcone({ titulo, icone, href, onClick, destaque = false }: { titulo: string; icone: ReactNode; href?: string; onClick?: () => void; destaque?: boolean }) {
  return (
    <Tooltip title={titulo} arrow>
      <IconButton aria-label={titulo} onClick={onClick ?? (href ? () => router.visit(href) : undefined)}
        sx={{
          width: ALTURA_CONTROLE, height: ALTURA_CONTROLE, borderRadius: 2, border: 1,
          ...(destaque
            ? { bgcolor: 'secondary.main', borderColor: 'secondary.main', color: 'secondary.contrastText', '&:hover': { bgcolor: 'secondary.dark' } }
            : { bgcolor: 'background.paper', borderColor: 'divider', color: 'text.secondary', '&:hover': { color: 'text.primary', borderColor: 'text.secondary' } }),
        }}>
        {icone}
      </IconButton>
    </Tooltip>
  );
}

/**
 * Ação principal do quadro ("Novo pedido", "Novo condicional"…): botão cheio na cor da marca, com o nome da ação escrito,
 * para nunca passar despercebido no cabeçalho compacto. No celular continua com o texto, só mais curto no espaçamento.
 */
export function BotaoCriar({ titulo, href }: { titulo: string; href: string }) {
  return (
    <Button variant="contained" color="secondary" href={href} startIcon={<AddCircle />}
      sx={{ height: 38, px: 2, borderRadius: 99, fontSize: 14, fontWeight: 800, whiteSpace: 'nowrap', textTransform: 'none', boxShadow: '0 8px 18px -8px rgba(109,64,42,.75)',
        '&:hover': { boxShadow: '0 10px 22px -8px rgba(109,64,42,.9)', transform: 'translateY(-1px)' }, transition: 'transform .15s, box-shadow .15s', '& .MuiButton-startIcon > svg': { fontSize: 20 } }}>
      {titulo}
    </Button>
  );
}

/** Estilo dos grupos de botões de ícone (32 px, fundo branco). */
export const estiloGrupoIcones = {
  bgcolor: 'background.paper',
  '& .MuiToggleButton-root': { height: ALTURA_CONTROLE, minWidth: ALTURA_CONTROLE, px: 0.75, gap: 0.5, fontSize: 13, fontWeight: 600, textTransform: 'none', lineHeight: 1 },
  '& .MuiSvgIcon-root': { fontSize: 18 },
} as const;

/** Lista ⇄ Quadro, só ícones. */
export function AlternarLista({ hrefLista, rotulo }: { hrefLista: string; rotulo: string }) {
  return (
    <ToggleButtonGroup exclusive size="small" value="quadro" aria-label={rotulo} sx={estiloGrupoIcones}>
      <Tooltip title="Ver em lista" arrow><ToggleButton value="lista" onClick={() => router.visit(hrefLista)} aria-label="Lista"><ViewList /></ToggleButton></Tooltip>
      <Tooltip title="Quadro" arrow><ToggleButton value="quadro" aria-label="Quadro"><ViewKanban /></ToggleButton></Tooltip>
    </ToggleButtonGroup>
  );
}

/** Filtro por pessoa da equipe (gestor), compacto: ícone de equipe e o primeiro nome. */
export function FiltroEquipe({ valor, pessoas, aoMudar, rotulo = 'Vendedor', semResponsavel = false }: { valor: string | null; pessoas: { id: string; nome: string }[]; aoMudar: (id: string | null) => void; rotulo?: string; semResponsavel?: boolean }) {
  return (
    <Tooltip title={rotulo} arrow placement="top">
      <TextField select size="small" value={valor ?? ''} onChange={e => aoMudar(e.target.value || null)}
        slotProps={{
          htmlInput: { 'aria-label': rotulo },
          select: {
            displayEmpty: true,
            renderValue: v => {
              const p = pessoas.find(x => x.id === v);
              return (
                <Stack direction="row" sx={{ alignItems: 'center', gap: 0.75 }}>
                  {p ? <Pessoa nome={p.nome} id={p.id} curto tamanho={18} /> : v === 'nenhum' ? <><Groups sx={{ fontSize: 18, color: 'warning.dark' }} />Sem resp.</> : <><Groups sx={{ fontSize: 18, color: 'text.secondary' }} />Equipe</>}
                </Stack>
              );
            },
          },
        }}
        sx={{ width: 150, bgcolor: 'background.paper', '& .MuiInputBase-root': { height: ALTURA_CONTROLE, fontSize: 13 }, '& .MuiSelect-select': { py: 0, display: 'flex', alignItems: 'center' } }}>
        <MenuItem value="">Toda a equipe</MenuItem>
        {semResponsavel && <MenuItem value="nenhum">Sem responsável</MenuItem>}
        {pessoas.map(p => <MenuItem key={p.id} value={p.id}><Pessoa nome={p.nome} id={p.id} /></MenuItem>)}
      </TextField>
    </Tooltip>
  );
}

/** Liga/desliga "só os de hoje", com a quantidade. */
export function FiltroHoje({ ligado, quantidade, aoMudar, titulo }: { ligado: boolean; quantidade: number; aoMudar: (v: boolean) => void; titulo: string }) {
  return (
    <Tooltip title={titulo} arrow>
      <ToggleButton value="hoje" size="small" selected={ligado} onChange={() => aoMudar(!ligado)} aria-label={titulo} sx={{ ...estiloGrupoIcones['& .MuiToggleButton-root'], bgcolor: 'background.paper', '& .MuiSvgIcon-root': { fontSize: 18 } }}>
        <Today />{quantidade}
      </ToggleButton>
    </Tooltip>
  );
}

/** Filtro de lista compacto (32 px) para o cabeçalho dos quadros: o rótulo vai na dica e na primeira opção. */
export function FiltroSimples({ rotulo, valor, opcoes, aoMudar, largura = 140 }: { rotulo: string; valor: string | null; opcoes: { valor: string; rotulo: string }[]; aoMudar: (v: string | null) => void; largura?: number }) {
  return (
    <Tooltip title={rotulo} arrow placement="top">
      <TextField select size="small" value={valor ?? ''} onChange={e => aoMudar(e.target.value || null)}
        slotProps={{ htmlInput: { 'aria-label': rotulo }, select: { displayEmpty: true } }}
        sx={{ width: largura, bgcolor: 'background.paper', '& .MuiInputBase-root': { height: ALTURA_CONTROLE, fontSize: 13 }, '& .MuiSelect-select': { py: 0 }, '& .MuiOutlinedInput-notchedOutline': valor ? { borderColor: 'primary.main', borderWidth: 2 } : {} }}>
        <MenuItem value="">{rotulo}: todos</MenuItem>
        {opcoes.map(o => <MenuItem key={o.valor} value={o.valor}>{o.rotulo}</MenuItem>)}
      </TextField>
    </Tooltip>
  );
}
