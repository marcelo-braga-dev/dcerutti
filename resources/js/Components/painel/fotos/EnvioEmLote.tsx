import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, FormControlLabel, LinearProgress, Stack, Switch, TextField, Typography } from '@mui/material';
import { CloudUploadRounded, CreateNewFolderRounded, PhotoLibraryRounded } from '@mui/icons-material';
import { postForm } from '@/lib/http';
import { plural } from '@/lib/pedido';

type Arquivo = { file: File; caminho: string };
type Resposta = { ok: boolean; motivo?: string; erro?: string; produto?: { id: number; referencia: string; nome: string }; aprovada?: boolean };
type Falha = Arquivo & { motivo: string; referencia: string; enviando?: boolean };

const IMAGEM = /\.(jpe?g|png|webp|avif|gif)$/i;
const SIMULTANEOS = 3;

function Previa({ file }: { file: File }) {
  const url = useMemo(() => URL.createObjectURL(file), [file]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return <Box component="img" src={url} alt="" sx={{ width: 44, height: 58, objectFit: 'cover', borderRadius: 1, bgcolor: 'grey.100', flexShrink: 0 }} />;
}

/** Lê o que foi arrastado, entrando nas pastas (o fornecedor manda uma pasta por referência). */
async function lerArrastados(itens: DataTransferItemList): Promise<Arquivo[]> {
  const entradas = [...itens].map(i => i.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => !!e);
  const r: Arquivo[] = [];
  const ler = async (e: FileSystemEntry): Promise<void> => {
    if (e.isFile) {
      const file = await new Promise<File>((ok, falha) => (e as FileSystemFileEntry).file(ok, falha));
      r.push({ file, caminho: e.fullPath.replace(/^\//, '') });
      return;
    }
    const leitor = (e as FileSystemDirectoryEntry).createReader();
    for (;;) {
      const lote = await new Promise<FileSystemEntry[]>((ok, falha) => leitor.readEntries(ok, falha));
      if (!lote.length) break;
      for (const x of lote) await ler(x);
    }
  };
  for (const e of entradas) await ler(e);
  return r;
}

/**
 * Envio em lote (docs/34): arraste a pasta de fotos do fornecedor. Cada arquivo acha o produto pelo nome da pasta ou
 * do arquivo (referência, código de barras ou código interno); o que não achar fica numa lista para digitar a referência.
 */
export function EnvioEmLote({ aoTerminar }: { aoTerminar: () => void }) {
  const [direto, setDireto] = useState(true);
  const [arrastando, setArrastando] = useState(false);
  const [andamento, setAndamento] = useState<{ total: number; feitos: number; postas: number; revisar: number } | null>(null);
  const [falhas, setFalhas] = useState<Falha[]>([]);
  const fotos = useRef<HTMLInputElement>(null);
  const pasta = useRef<HTMLInputElement>(null);

  const enviarUm = (a: Arquivo, referencia?: string) => {
    const dados = new FormData();
    dados.append('foto', a.file);
    dados.append('caminho', a.caminho);
    dados.append('aprovar', direto ? '1' : '0');
    if (referencia) dados.append('referencia', referencia);
    return postForm<Resposta>('/painel/produtos/fotos/enviar', dados).catch((): Resposta => ({ ok: false, motivo: 'Sem conexão' }));
  };

  const enviar = async (lista: Arquivo[]) => {
    const imagens = lista.filter(a => IMAGEM.test(a.file.name) && a.file.size > 0);
    if (!imagens.length) return;
    const total = { total: imagens.length, feitos: 0, postas: 0, revisar: 0 };
    setAndamento({ ...total });
    const novas: Falha[] = [];
    let proximo = 0;
    const trabalhar = async () => {
      while (proximo < imagens.length) {
        const a = imagens[proximo++];
        const r = await enviarUm(a);
        total.feitos++;
        if (r.ok) r.aprovada ? total.postas++ : total.revisar++;
        else novas.push({ ...a, motivo: r.motivo ?? r.erro ?? 'Não enviada', referencia: '' });
        setAndamento({ ...total });
      }
    };
    await Promise.all(Array.from({ length: SIMULTANEOS }, trabalhar));
    setFalhas(f => [...novas, ...f]);
    aoTerminar();
  };

  const reenviar = async (i: number) => {
    const f = falhas[i];
    setFalhas(l => l.map((x, j) => (j === i ? { ...x, enviando: true } : x)));
    const r = await enviarUm(f, f.referencia.trim());
    if (r.ok) {
      setFalhas(l => l.filter((_, j) => j !== i));
      aoTerminar();
    } else setFalhas(l => l.map((x, j) => (j === i ? { ...x, enviando: false, motivo: r.motivo ?? r.erro ?? 'Não enviada' } : x)));
  };

  const ocupado = !!andamento && andamento.feitos < andamento.total;
  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', gap: 1, mb: 1.5 }}>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 800 }}>Enviar fotos em lote</Typography>
            <Typography variant="body2" color="text.secondary">
              Arraste a pasta do fornecedor. Cada foto acha o produto pelo nome da pasta ou do arquivo: referência (5501L/5501L_01.jpg), código de barras ou código interno.
            </Typography>
          </Box>
          <FormControlLabel control={<Switch checked={direto} onChange={e => setDireto(e.target.checked)} />} label="Pôr direto no produto" title="Desligado, as fotos vão para a revisão abaixo" sx={{ flexShrink: 0 }} />
        </Stack>
        <Box
          onDragOver={e => { e.preventDefault(); setArrastando(true); }}
          onDragLeave={() => setArrastando(false)}
          onDrop={async e => { e.preventDefault(); setArrastando(false); if (!ocupado) await enviar(await lerArrastados(e.dataTransfer.items)); }}
          sx={{ border: '2px dashed', borderColor: arrastando ? 'primary.main' : 'divider', bgcolor: arrastando ? 'action.hover' : 'transparent', borderRadius: 2, p: 3, textAlign: 'center', transition: 'all .15s' }}
        >
          <CloudUploadRounded sx={{ fontSize: 40, color: 'text.secondary' }} />
          <Typography sx={{ fontWeight: 700, mb: 1.5 }}>Solte aqui pastas ou fotos</Typography>
          <Stack direction="row" sx={{ gap: 1, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Button variant="outlined" startIcon={<CreateNewFolderRounded />} disabled={ocupado} onClick={() => pasta.current?.click()}>Escolher pasta</Button>
            <Button variant="outlined" startIcon={<PhotoLibraryRounded />} disabled={ocupado} onClick={() => fotos.current?.click()}>Escolher fotos</Button>
          </Stack>
          <input ref={fotos} type="file" accept="image/*" multiple hidden onChange={e => { const l = [...(e.target.files ?? [])].map(file => ({ file, caminho: file.name })); e.target.value = ''; enviar(l); }} />
          <input ref={pasta} type="file" multiple hidden {...{ webkitdirectory: '' }} onChange={e => { const l = [...(e.target.files ?? [])].map(file => ({ file, caminho: file.webkitRelativePath || file.name })); e.target.value = ''; enviar(l); }} />
        </Box>
        {andamento && (
          <Box sx={{ mt: 2 }} role="status">
            <LinearProgress variant="determinate" value={(andamento.feitos / andamento.total) * 100} sx={{ height: 8, borderRadius: 4, mb: 0.75 }} />
            <Typography variant="body2" color="text.secondary">
              {andamento.feitos} de {plural(andamento.total, 'foto', 'fotos')} · {plural(andamento.postas, 'posta no produto', 'postas nos produtos')} · {andamento.revisar} para revisar{falhas.length ? ` · ${falhas.length} sem produto` : ''}
            </Typography>
          </Box>
        )}
        {falhas.length > 0 && (
          <Box sx={{ mt: 2 }}>
            <Alert severity="warning" sx={{ mb: 1 }}>{plural(falhas.length, 'foto ficou', 'fotos ficaram')} sem produto. Digite a referência e envie, ou deixe de lado.</Alert>
            <Stack sx={{ gap: 1, maxHeight: 360, overflow: 'auto' }}>
              {falhas.map((f, i) => (
                <Stack key={`${f.caminho}-${i}`} direction="row" sx={{ gap: 1, alignItems: 'center' }}>
                  <Previa file={f.file} />
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography variant="body2" noWrap title={f.caminho}>{f.caminho}</Typography>
                    <Typography variant="caption" color="text.secondary">{f.motivo}</Typography>
                  </Box>
                  <TextField size="small" placeholder="Referência" value={f.referencia} sx={{ width: 150 }}
                    onChange={e => setFalhas(l => l.map((x, j) => (j === i ? { ...x, referencia: e.target.value } : x)))}
                    onKeyDown={e => { if (e.key === 'Enter' && f.referencia.trim()) reenviar(i); }} />
                  <Button size="small" variant="contained" disabled={!f.referencia.trim() || f.enviando} onClick={() => reenviar(i)}>Enviar</Button>
                  <Button size="small" color="inherit" onClick={() => setFalhas(l => l.filter((_, j) => j !== i))}>Deixar</Button>
                </Stack>
              ))}
            </Stack>
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
