import { IconButton, InputAdornment, TextField } from '@mui/material';
import { Close, Search } from '@mui/icons-material';

const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** O cartão casa com a busca? Todas as palavras precisam aparecer em algum dos textos (sem acento, sem maiúscula). */
export function casaBusca(busca: string, textos: (string | null | undefined)[]) {
  const termos = normalizar(busca).split(/\s+/).filter(Boolean);
  if (!termos.length) return true;
  const alvo = normalizar(textos.filter(Boolean).join(' '));
  const digitos = alvo.replace(/\D/g, '');
  return termos.every(t => alvo.includes(t) || (/^\d{3,}$/.test(t) && digitos.includes(t)));
}

/** Campo de busca dos quadros (kanban): filtra os cartões enquanto digita. */
export function BuscaQuadro({ valor, mudar, dica, largura = 210 }: { valor: string; mudar: (v: string) => void; dica: string; largura?: number }) {
  return (
    <TextField size="small" value={valor} onChange={e => mudar(e.target.value)} placeholder={dica} sx={{ width: { xs: '100%', sm: largura }, bgcolor: 'background.paper', '& .MuiInputBase-root': { height: 32, fontSize: 13, pl: 1 }, '& .MuiInputAdornment-root .MuiSvgIcon-root': { fontSize: 18 } }}
      slotProps={{
        htmlInput: { 'aria-label': 'Buscar no quadro', type: 'search' },
        input: {
          startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment>,
          endAdornment: valor ? <InputAdornment position="end"><IconButton size="small" onClick={() => mudar('')} aria-label="Limpar a busca"><Close fontSize="small" /></IconButton></InputAdornment> : undefined,
        },
      }} />
  );
}
