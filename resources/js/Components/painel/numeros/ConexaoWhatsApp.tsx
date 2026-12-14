import { useCallback, useEffect, useRef, useState } from 'react';
import { router } from '@inertiajs/react';
import { Alert, Box, Button, Card, CircularProgress, FormControlLabel, LinearProgress, Stack, Switch, Typography } from '@mui/material';
import { QrCode2 } from '@mui/icons-material';
import { Dialogo } from '@/Components/ui/Dialogo';
import { Etiqueta } from '@/Components/ui/Basicos';
import { confirmar } from '@/lib/confirmar';
import { formatarDataHora } from '@/lib/datas';
import { postJson } from '@/lib/http';
import { formatarTelefone } from '@/lib/telefone';

export type Conexao = { situacao: 'desconectado' | 'conectado' | 'reconectando' | 'restrito'; modo: string; equipeToda: boolean; conectadaEm: string | null; restritoAte: string | null; ocorrencias: { id: number; tipo: string; detalhe: string | null; criadoEm: string }[] };
type Numero = { id: number; apelido: string; telefone: string; status: string; padrao: boolean };

const SITUACAO = { desconectado: ['Desconectado', 'cinza'], conectado: ['Conectado', 'oliva'], reconectando: ['Reconectando', 'caramelo'], restrito: ['Restrito pelo WhatsApp', 'vermelho'] } as const;
const OCORRENCIA: Record<string, string> = {
  conectado: 'Conectado pelo QR code', desconectado_no_painel: 'Desconectado pelo painel', numero_diferente: 'QR lido por outro número', sem_resposta: 'Sem resposta', ajuste: 'Ajuste', 'device.connected': 'Conexão ativa',
  'device.disconnected': 'Conexão caiu', 'device.logged_out': 'Desconectado pelo WhatsApp', 'device.temporary_ban': 'Bloqueio temporário', 'device.reachout_timelock': 'Restrição para conversas novas',
};

/** Liga o número ao painel pelo QR code e mostra a saúde da conexão (docs/33). */
export function ConexaoWhatsApp({ numero: n, conexao: c }: { numero: Numero; conexao: Conexao }) {
  const [qr, setQr] = useState(false);
  const ligado = c.situacao !== 'desconectado';
  const [rotulo, cor] = SITUACAO[c.situacao];
  const ajustar = (d: Partial<{ modo: string; equipeToda: boolean }>) => router.post(`/painel/numeros/${n.id}/whatsapp/ajustes`, { modo: c.modo, equipeToda: c.equipeToda, ...d }, { preserveScroll: true });
  const desconectar = async () => {
    if (await confirmar({ titulo: 'Desconectar este número do painel?', texto: 'As mensagens param de chegar aqui. O WhatsApp do celular continua funcionando e as conversas guardadas ficam no painel.', acao: 'Desconectar', perigo: true })) router.post(`/painel/numeros/${n.id}/whatsapp/desconectar`, {}, { preserveScroll: true });
  };
  return (
    <Card variant="outlined" sx={{ p: 2.5, display: 'grid', gap: 1.5, justifyItems: 'start' }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}><Typography variant="h6">WhatsApp no painel</Typography><Etiqueta cor={cor}>{rotulo}</Etiqueta></Stack>
      {c.situacao === 'restrito' && <Alert severity="warning">Até {c.restritoAte ? formatarDataHora(c.restritoAte) : 'segunda ordem'}, responda só quem escrever. Não comece conversas novas, nem pelo celular.</Alert>}
      {c.situacao === 'reconectando' && <Typography variant="body2" color="text.secondary">O sistema tenta reconectar sozinho. Se demorar, confira se o celular tem internet.</Typography>}
      {!ligado && <Typography variant="body2" color="text.secondary">Conecte para a equipe receber e responder as mensagens deste número em Conversas.</Typography>}
      {!ligado && <Button variant="contained" color="whatsapp" startIcon={<QrCode2 />} disabled={n.status !== 'ativo'} onClick={() => setQr(true)}>Conectar por QR code</Button>}
      {ligado && (
        <>
          <FormControlLabel control={<Switch checked={c.equipeToda} onChange={e => ajustar({ equipeToda: e.target.checked })} />} label={c.equipeToda ? 'Toda a equipe atende por este número' : 'Só as pessoas ligadas a este número atendem'} />
          <FormControlLabel control={<Switch checked={c.modo === 'completo'} onChange={e => ajustar({ modo: e.target.checked ? 'completo' : 'leitura' })} />} label={c.modo === 'completo' ? 'O painel recebe e envia' : 'O painel só recebe; responder pelo celular'} />
          <Stack direction="row" sx={{ gap: 1, flexWrap: 'wrap' }}><Button size="small" variant="outlined" href="/painel/conversas">Abrir conversas</Button><Button size="small" color="error" onClick={desconectar}>Desconectar</Button></Stack>
        </>
      )}
      {c.ocorrencias.length > 0 && (
        <Box component="details" sx={{ fontSize: 13, width: '100%', '& summary': { cursor: 'pointer' } }}>
          <summary>Histórico da conexão</summary>
          <Stack sx={{ gap: 0.5, mt: 1 }}>{c.ocorrencias.map(o => <Box key={o.id}>{OCORRENCIA[o.tipo] ?? o.tipo}{o.detalhe ? `: ${o.detalhe}` : ''} <Box component="span" sx={{ color: 'text.secondary' }}>· {formatarDataHora(o.criadoEm)}</Box></Box>)}</Stack>
        </Box>
      )}
      {qr && <LerQr numero={n} fechar={conectou => { setQr(false); if (conectou) router.reload(); }} />}
    </Card>
  );
}

/** O QR vale poucos segundos: renova sozinho, até 8 vezes, enquanto pergunta se já foi lido. */
function LerQr({ numero: n, fechar }: { numero: Numero; fechar: (conectou: boolean) => void }) {
  const [aceitou, setAceitou] = useState(false);
  const [codigo, setCodigo] = useState<{ imagem: string; segundos: number } | null>(null);
  const [resta, setResta] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [pronto, setPronto] = useState(false);
  const voltas = useRef(0);
  const ativo = useRef(true);
  const url = `/painel/numeros/${n.id}/whatsapp`;

  const pedir = useCallback(async () => {
    setCodigo(null); setErro(null);
    const r = await postJson<{ ok: boolean; erro?: string; imagem: string; segundos: number }>(`${url}/qr`, {}).catch(() => ({ ok: false as const, erro: 'Sem conexão. Tente de novo.', imagem: '', segundos: 0 }));
    if (!ativo.current) return;
    if (!r.ok) { setErro(r.erro ?? 'O QR code não veio. Tente de novo.'); return; }
    voltas.current++;
    setCodigo({ imagem: r.imagem, segundos: r.segundos }); setResta(r.segundos);
  }, [url]);
  useEffect(() => { ativo.current = true; return () => { ativo.current = false; }; }, []);

  useEffect(() => {
    if (!codigo || pronto) return;
    let ocupado = false;
    const t = setInterval(() => setResta(x => Math.max(0, x - 1)), 1000);
    const p = setInterval(async () => {
      if (ocupado) return;
      ocupado = true;
      const r = await postJson<{ ok: boolean; conectado?: boolean; erro?: string | null }>(`${url}/leitura`, {}).catch(() => null);
      ocupado = false;
      if (!ativo.current || !r) return;
      if (r.conectado) setPronto(true);
      else if (r.erro) { setCodigo(null); setErro(r.erro); }
    }, 2500);
    return () => { clearInterval(t); clearInterval(p); };
  }, [codigo, pronto, url]);
  useEffect(() => {
    if (!codigo || pronto || resta > 0) return;
    if (voltas.current < 8) void pedir(); else { setCodigo(null); setErro('O tempo acabou. Peça um QR code novo.'); voltas.current = 0; }
  }, [resta, codigo, pronto, pedir]);

  return (
    <Dialogo titulo={`Conectar ${n.apelido}`} aberto fechar={() => fechar(pronto)}>
      {pronto ? (
        <>
          <Alert severity="success">Conectado! As mensagens novas já aparecem em Conversas.</Alert>
          <Button variant="contained" onClick={() => fechar(true)}>Concluir</Button>
        </>
      ) : !aceitou ? (
        <>
          <Alert severity="warning">Esta conexão não é oficial do WhatsApp: há risco de o número ser bloqueado. Se puder, use um chip separado, já com algum tempo de uso.</Alert>
          {n.padrao && <Alert severity="error">Este é o número padrão da loja. Se ele for bloqueado, as clientes perdem o contato principal.</Alert>}
          <Typography variant="body2">O celular precisa ter o WhatsApp do número <strong>{formatarTelefone(n.telefone)}</strong>. As mensagens que chegarem depois ficam guardadas no painel, inclusive as pessoais: não use um aparelho particular.</Typography>
          <Stack direction="row" sx={{ justifyContent: 'flex-end', gap: 1 }}><Button onClick={() => fechar(false)}>Cancelar</Button><Button variant="contained" color="whatsapp" onClick={() => { setAceitou(true); void pedir(); }}>Entendi, mostrar o QR code</Button></Stack>
        </>
      ) : (
        <>
          <Box component="ol" sx={{ m: 0, pl: 2.5, fontSize: 14 }}>
            <li>No celular da loja, abra o WhatsApp.</li>
            <li>Toque em <strong>Configurações</strong> (ou nos três pontos) e em <strong>Aparelhos conectados</strong>.</li>
            <li>Toque em <strong>Conectar um aparelho</strong> e aponte para este código.</li>
          </Box>
          {erro && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => { voltas.current = 0; void pedir(); }}>Novo código</Button>}>{erro}</Alert>}
          {!erro && (
            <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 290 }}>
              {codigo ? <Box><Box component="img" src={codigo.imagem} alt="QR code para ler com o WhatsApp" sx={{ width: 264, height: 264, bgcolor: '#fff', p: 1, borderRadius: 1, display: 'block' }} /><LinearProgress variant="determinate" value={(resta / codigo.segundos) * 100} aria-label="Tempo do código" sx={{ mt: 1 }} /></Box> : <CircularProgress aria-label="Gerando o código" />}
            </Box>
          )}
        </>
      )}
    </Dialogo>
  );
}
