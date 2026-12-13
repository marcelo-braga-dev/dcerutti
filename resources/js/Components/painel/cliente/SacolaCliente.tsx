import { useEffect, useState } from 'react';
import { Alert, Box, Button, CircularProgress, Dialog, DialogContent, DialogTitle, IconButton, Stack, Typography } from '@mui/material';
import { Close, ShoppingBagOutlined, WhatsApp } from '@mui/icons-material';
import { Foto } from '@/Components/ui/Basicos';
import { brl } from '@/lib/dinheiro';
import { getJson } from '@/lib/http';
import { tempoDesde } from '@/lib/atividade';
import { linkWhatsApp } from '@/lib/whatsapp';

type Linha = { varianteId: number; quantidade: number; tamanho: string; disponivel: number; produto: { id: number; nome: string; referencia: string; preco: number; imagem: string | null; marca: string } };
type Resposta = { cliente: { id: string; nome: string; telefone: string }; sacola: { atualizadoEm: string | null; avisadoEm: string | null; total: number; linhas: Linha[] } | null };

/** "Ver sacola" na lista de clientes: as peças que a cliente deixou na sacola, com atalho para montar o pedido ou chamar. */
export function BotaoSacola({ clienteId, nome }: { clienteId: string; nome: string }) {
  const [aberta, setAberta] = useState(false);
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState(false);
  useEffect(() => {
    if (!aberta || dados) return;
    getJson<Resposta>(`/painel/clientes/${clienteId}/sacola`).then(setDados).catch(() => setErro(true));
  }, [aberta, dados, clienteId]);
  const s = dados?.sacola;
  const primeiro = nome.split(' ')[0];
  const mensagem = s ? `Oi, ${primeiro}! Vi que você deixou na sacola:\n${s.linhas.map(l => `• ${l.quantidade}× ${l.produto.nome} (tam. ${l.tamanho})`).join('\n')}\nQuer que eu separe para você? 😊` : '';
  return (
    <>
      <Button size="small" variant="outlined" color="secondary" startIcon={<ShoppingBagOutlined />} onClick={() => setAberta(true)}>Ver sacola</Button>
      <Dialog open={aberta} onClose={() => setAberta(false)} maxWidth="sm" fullWidth aria-labelledby={`sacola-${clienteId}`}>
        <DialogTitle id={`sacola-${clienteId}`} sx={{ pr: 6 }}>Sacola de {nome}</DialogTitle>
        <IconButton onClick={() => setAberta(false)} aria-label="Fechar" sx={{ position: 'absolute', right: 8, top: 8 }}><Close /></IconButton>
        <DialogContent>
          {erro ? <Alert severity="error">Não deu para abrir a sacola agora.</Alert> : !dados ? (
            <Box sx={{ py: 5, display: 'grid', placeItems: 'center' }}><CircularProgress color="secondary" /></Box>
          ) : !s || !s.linhas.length ? (
            <Typography color="text.secondary">A sacola está vazia agora.</Typography>
          ) : (
            <Stack sx={{ gap: 2 }}>
              <Typography variant="body2" color="text.secondary">Mexeu {tempoDesde(s.atualizadoEm)}{s.avisadoEm ? ' · lembrete já enviado' : ''}</Typography>
              <Stack divider={<Box sx={{ borderTop: 1, borderColor: 'divider' }} />}>
                {s.linhas.map(l => (
                  <Stack key={l.varianteId} direction="row" sx={{ gap: 1.5, py: 1.25, alignItems: 'center' }}>
                    <Foto src={l.produto.imagem} alt={l.produto.nome} largura={52} />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 600 }} noWrap>{l.produto.nome}</Typography>
                      <Typography variant="body2" color="text.secondary">{l.produto.marca && `${l.produto.marca} · `}Ref. {l.produto.referencia} · Tam. <strong>{l.tamanho}</strong> · {l.quantidade}×</Typography>
                      <Typography variant="caption" sx={{ color: l.disponivel ? 'success.main' : 'error.main', fontWeight: 600 }}>{l.disponivel ? `${l.disponivel} em estoque` : 'Esgotado'}</Typography>
                    </Box>
                    <Typography sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>{brl(l.produto.preco * l.quantidade)}</Typography>
                  </Stack>
                ))}
              </Stack>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', bgcolor: 'marca.bege', px: 2, py: 1.25, borderRadius: 2 }}>
                <Typography>{s.linhas.reduce((t, l) => t + l.quantidade, 0)} peças</Typography>
                <Typography sx={{ fontSize: 20, fontWeight: 800 }}>{brl(s.total)}</Typography>
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1 }}>
                <Button variant="contained" color="success" fullWidth href={`/painel/pedidos/novo?cliente=${clienteId}&sacola=1`}>Montar pedido com a sacola</Button>
                {dados.cliente.telefone && <Button variant="outlined" fullWidth color="whatsapp" startIcon={<WhatsApp />} href={linkWhatsApp(dados.cliente.telefone, mensagem)} target="_blank" rel="noopener">Chamar no WhatsApp</Button>}
              </Stack>
            </Stack>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
