import { useEffect, useRef, useState, type ReactNode } from 'react';
import { router } from '@inertiajs/react';
import { Avatar, Box, Button, Dialog, IconButton, InputBase, List, ListItemButton, ListItemText, ListSubheader, Skeleton, Typography, useMediaQuery, useTheme } from '@mui/material';
import { ArrowForward, Close, Search } from '@mui/icons-material';
import { FotoCheia } from '@/Components/loja/Vitrine';
import { formatarData } from '@/lib/datas';
import { brl } from '@/lib/dinheiro';
import { getJson } from '@/lib/http';

type Resultado = {
  clientes: { id: string; nome: string; telefone: string; vendedor: string | null }[];
  pedidos: { id: string; codigo: string; tipo: string; status: string; nomeCliente: string; criadoEm: string; total: number }[];
  pecas: { id: number; referencia: string; nome: string; preco: number; imagem: string | null; estoque: number }[];
};

const STATUS: Record<string, string> = { pendente: 'Pendente', confirmado: 'Confirmado', cancelado: 'Cancelado' };

/**
 * Busca instantânea do painel (docs/31, P6): clientes, pedidos e peças enquanto digita, com o escopo de quem busca.
 * Enter abre a página com todos os resultados. Atalho: "/".
 */
export function BuscaPainel({ aberta, fechar, gestor, catalogo }: { aberta: boolean; fechar: () => void; gestor: boolean; catalogo: boolean }) {
  const tema = useTheme();
  const celular = useMediaQuery(tema.breakpoints.down('md'));
  const [termo, setTermo] = useState('');
  const [r, setR] = useState<Resultado | null>(null);
  const [carregando, setCarregando] = useState(false);
  const ultima = useRef(0);
  useEffect(() => { if (aberta) { setTermo(''); setR(null); } }, [aberta]);
  useEffect(() => {
    const q = termo.trim();
    if (q.length < 2) { setR(null); setCarregando(false); return; }
    setCarregando(true);
    const id = ++ultima.current;
    const t = setTimeout(() => {
      getJson<Resultado>(`/painel/busca?q=${encodeURIComponent(q)}`)
        .then(d => { if (id === ultima.current) setR(d); })
        .catch(() => { if (id === ultima.current) setR({ clientes: [], pedidos: [], pecas: [] }); })
        .finally(() => { if (id === ultima.current) setCarregando(false); });
    }, 200);
    return () => clearTimeout(t);
  }, [termo]);

  const ir = (href: string) => { fechar(); router.visit(href); };
  const q = termo.trim();
  const vazio = r && !r.clientes.length && !r.pedidos.length && !r.pecas.length;
  const grupo = (titulo: string, itens: ReactNode[]) => itens.length > 0 && (
    <List dense disablePadding subheader={<ListSubheader disableSticky sx={{ bgcolor: 'transparent', lineHeight: '32px', fontSize: 11, fontWeight: 700, letterSpacing: 1, textTransform: 'uppercase' }}>{titulo}</ListSubheader>}>{itens}</List>
  );

  return (
    <Dialog open={aberta} onClose={fechar} fullScreen={celular} fullWidth maxWidth="sm" aria-label="Buscar no painel"
      slotProps={{ paper: { sx: { alignSelf: { md: 'flex-start' }, mt: { md: 8 }, borderRadius: { md: 3 } } } }}>
      <Box component="form" role="search" onSubmit={e => { e.preventDefault(); if (q) ir(`/painel/busca?q=${encodeURIComponent(q)}`); }}
        sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: 2, height: 60, borderBottom: 1, borderColor: 'divider' }}>
        <Search color="action" />
        <InputBase autoFocus value={termo} onChange={e => setTermo(e.target.value)} placeholder="Cliente, pedido ou peça…" inputProps={{ 'aria-label': 'Buscar cliente, pedido ou peça', maxLength: 80 }} sx={{ flex: 1, fontSize: 17 }} />
        <IconButton onClick={fechar} aria-label="Fechar a busca"><Close /></IconButton>
      </Box>
      <Box sx={{ maxHeight: { md: '65vh' }, overflowY: 'auto', py: 1 }}>
        {q.length < 2 && <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, py: 3 }}>Digite o nome ou o WhatsApp da cliente, o número do pedido (ex.: PED-000123) ou a referência da peça.</Typography>}
        {q.length >= 2 && carregando && !r && <Box sx={{ px: 2.5 }}>{[0, 1, 2, 3].map(i => <Skeleton key={i} height={44} />)}</Box>}
        {vazio && <Typography variant="body2" color="text.secondary" sx={{ px: 2.5, py: 3 }}>Nada encontrado com “{q}”.</Typography>}
        {r && (
          <>
            {grupo('Clientes', r.clientes.map(c => (
              <ListItemButton key={c.id} onClick={() => ir(`/painel/clientes/${c.id}`)}>
                <Avatar sx={{ width: 32, height: 32, mr: 1.5, fontSize: 14, bgcolor: 'secondary.main' }}>{c.nome[0]}</Avatar>
                <ListItemText primary={c.nome} secondary={[c.telefone, gestor && c.vendedor].filter(Boolean).join(' · ')} />
              </ListItemButton>
            )))}
            {grupo('Pedidos', r.pedidos.map(p => (
              <ListItemButton key={p.id} onClick={() => ir(`/painel/pedidos/${p.id}`)}>
                <ListItemText primary={<><strong>{p.codigo}</strong> · {p.nomeCliente}</>} secondary={`${STATUS[p.status] ?? p.status} · ${formatarData(p.criadoEm)} · ${brl(p.total)}`} />
              </ListItemButton>
            )))}
            {grupo('Peças', r.pecas.map(p => (
              <ListItemButton key={p.id} onClick={() => ir(catalogo ? `/painel/produtos/${p.id}` : `/painel/busca?q=${encodeURIComponent(p.referencia)}`)}>
                <Box sx={{ position: 'relative', width: 32, height: 42, mr: 1.5, borderRadius: 1, overflow: 'hidden', bgcolor: 'marca.bege', flexShrink: 0 }}><FotoCheia src={p.imagem} /></Box>
                <ListItemText primary={p.nome} secondary={`Ref. ${p.referencia} · ${brl(p.preco)} · ${p.estoque} em estoque`} />
              </ListItemButton>
            )))}
            {!vazio && <Box sx={{ px: 2, pt: 1 }}><Button fullWidth endIcon={<ArrowForward />} onClick={() => ir(`/painel/busca?q=${encodeURIComponent(q)}`)}>Ver todos os resultados</Button></Box>}
          </>
        )}
      </Box>
    </Dialog>
  );
}
