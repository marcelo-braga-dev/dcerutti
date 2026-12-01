import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Box, Button, Dialog, IconButton, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { Check, Close, ContentCopy, PersonAddAlt1, Print, QrCode2, WhatsApp } from '@mui/icons-material';
import { linkCompartilharWhatsApp, mensagemConvite } from '@/lib/whatsapp';
import { nomeDaLoja } from '@/lib/loja';

type Vendedora = { id: string; nome: string };

/**
 * Link de convite de clientes (docs/31): quem se cadastra pelo link fica com a vendedora que convidou e os pedidos
 * chegam no WhatsApp dela. A vendedora vê o próprio link; o gestor escolhe a vendedora (ou o rodízio da loja).
 * Copiar, enviar no WhatsApp e QR code (balcão, cartão, provador).
 */
export function ConviteCliente({ base, eu, vendedoras }: { base: string; eu: Vendedora | null; vendedoras?: Vendedora[] }) {
  const [quem, setQuem] = useState(eu?.id ?? '');
  const [copiado, setCopiado] = useState(false);
  const [qr, setQr] = useState(false);
  const pessoa = eu ?? vendedoras?.find(v => v.id === quem) ?? null;
  const link = pessoa ? `${base}?v=${pessoa.id}` : base;
  const copiar = async () => {
    try { await navigator.clipboard.writeText(link); } catch { prompt('Copie o link:', link); }
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  };
  const mensagem = pessoa ? mensagemConvite(pessoa.nome, link) : `Olá! Crie sua conta na ${nomeDaLoja()} e veja a coleção com estoque pronto: ${link}`;
  return (
    <Box sx={{ position: 'relative', overflow: 'hidden', borderRadius: 4, p: { xs: 2, md: 2.5 }, mb: 2.5, color: 'marca.creme', background: 'linear-gradient(120deg, #2e2520 0%, #4a2b1c 55%, #6d402a 100%)', boxShadow: '0 18px 40px -26px rgba(46,37,32,.9)' }}>
      <Box aria-hidden sx={{ position: 'absolute', right: -40, top: -60, width: 220, height: 220, borderRadius: '50%', bgcolor: 'rgba(246,242,236,.06)' }} />
      <Stack direction={{ xs: 'column', md: 'row' }} sx={{ position: 'relative', gap: { xs: 1.5, md: 2.5 }, alignItems: { md: 'center' } }}>
        <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', flex: { md: '0 1 340px' } }}>
          <Box sx={{ width: 46, height: 46, flexShrink: 0, borderRadius: 3, display: 'grid', placeItems: 'center', bgcolor: 'rgba(246,242,236,.14)' }}><PersonAddAlt1 /></Box>
          <Box>
            <Typography sx={{ fontWeight: 800, fontSize: 17, lineHeight: 1.2 }}>{eu ? 'Seu link de convite' : 'Link de convite de clientes'}</Typography>
            <Typography sx={{ fontSize: 13, color: 'marca.areia', mt: 0.25 }}>{pessoa ? `Quem se cadastrar fica com ${eu ? 'você' : pessoa.nome.split(' ')[0]} e os pedidos chegam no WhatsApp ${eu ? 'seu' : 'dela'}.` : 'Sem vendedora, a cliente vai para o rodízio da loja.'}</Typography>
          </Box>
        </Stack>
        <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ flex: 1, gap: 1, alignItems: { sm: 'center' }, minWidth: 0 }}>
          {!eu && vendedoras && (
            <TextField select size="small" value={quem} onChange={e => setQuem(e.target.value)} slotProps={{ select: { displayEmpty: true }, htmlInput: { 'aria-label': 'Link de qual vendedora' } }}
              sx={{ width: { sm: 170 }, flexShrink: 0, '& .MuiInputBase-root': { height: 40, bgcolor: 'rgba(246,242,236,.12)', color: 'marca.creme', borderRadius: 2 }, '& .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(246,242,236,.25)' }, '& .MuiSvgIcon-root': { color: 'marca.creme' } }}>
              <MenuItem value="">Rodízio da loja</MenuItem>
              {vendedoras.map(v => <MenuItem key={v.id} value={v.id}>{v.nome.split(' ')[0]}</MenuItem>)}
            </TextField>
          )}
          <Box onClick={copiar} title="Copiar" sx={{ flex: 1, minWidth: 0, height: 40, display: 'flex', alignItems: 'center', px: 1.5, borderRadius: 2, bgcolor: 'rgba(246,242,236,.95)', color: 'marca.marrom-950', fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: 13, cursor: 'pointer', overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>
            <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{link}</Box>
          </Box>
          <Stack direction="row" sx={{ gap: 1, flexShrink: 0 }}>
            <Button onClick={copiar} variant="contained" startIcon={copiado ? <Check /> : <ContentCopy />} sx={{ height: 40, borderRadius: 99, px: 2, fontWeight: 800, bgcolor: 'marca.creme', color: 'marca.marrom-950', '&:hover': { bgcolor: '#fff' }, flex: { xs: 1, sm: 'none' } }}>{copiado ? 'Copiado' : 'Copiar'}</Button>
            <Button component="a" href={linkCompartilharWhatsApp(mensagem)} target="_blank" rel="noopener" data-acao="convite" variant="contained" color="whatsapp" startIcon={<WhatsApp />} sx={{ height: 40, borderRadius: 99, px: 2, fontWeight: 800, flex: { xs: 1, sm: 'none' } }}>WhatsApp</Button>
            <Tooltip title="QR code para o balcão"><IconButton onClick={() => setQr(true)} aria-label="Mostrar o QR code" sx={{ width: 40, height: 40, color: 'marca.creme', border: '1px solid rgba(246,242,236,.3)' }}><QrCode2 /></IconButton></Tooltip>
          </Stack>
        </Stack>
      </Stack>
      {qr && <QrConvite link={link} quem={pessoa?.nome ?? null} fechar={() => setQr(false)} />}
    </Box>
  );
}

function QrConvite({ link, quem, fechar }: { link: string; quem: string | null; fechar: () => void }) {
  const [imagem, setImagem] = useState<string | null>(null);
  useEffect(() => { QRCode.toDataURL(link, { margin: 1, width: 320, color: { dark: '#2e2520', light: '#ffffff' } }).then(setImagem).catch(() => {}); }, [link]);
  const imprimir = () => {
    if (!imagem) return;
    const w = window.open('', '_blank', 'width=420,height=560');
    if (!w) return;
    w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Convite</title><style>body{font-family:system-ui,sans-serif;text-align:center;padding:24px;color:#2e2520}h1{font-size:20px;margin:0 0 4px}p{margin:4px 0 16px;font-size:14px}img{width:260px}</style></head><body><h1>${nomeDaLoja()}</h1><p>Aponte a câmera e crie sua conta${quem ? ` com ${quem.split(' ')[0]}` : ''}</p><img src="${imagem}" alt=""><p style="font-size:11px;word-break:break-all">${link}</p></body></html>`);
    w.document.close();
    setTimeout(() => { w.focus(); w.print(); }, 250);
  };
  return (
    <Dialog open onClose={fechar} maxWidth="xs" fullWidth slotProps={{ paper: { sx: { borderRadius: 4, textAlign: 'center', p: 3 } } }}>
      <IconButton onClick={fechar} aria-label="Fechar" sx={{ position: 'absolute', right: 8, top: 8 }}><Close /></IconButton>
      <Typography sx={{ fontWeight: 800, fontSize: 18 }}>Convite por QR code</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>A cliente aponta a câmera do celular e cria a conta{quem ? ` com ${quem.split(' ')[0]}` : ''}.</Typography>
      {imagem ? <Box component="img" src={imagem} alt="QR code do convite" sx={{ width: 240, height: 240, mx: 'auto', borderRadius: 2 }} /> : <Box sx={{ width: 240, height: 240, mx: 'auto', bgcolor: 'marca.bege', borderRadius: 2 }} />}
      <Button startIcon={<Print />} variant="outlined" onClick={imprimir} sx={{ mt: 2, borderRadius: 99 }}>Imprimir</Button>
    </Dialog>
  );
}
