import { useRef, useState } from 'react';
import { Head, router, usePage } from '@inertiajs/react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Card, CircularProgress, Link, Stack, Typography } from '@mui/material';
import { DownloadRounded, ExpandMore, UploadFileRounded } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina, Etiqueta } from '@/Components/ui/Basicos';
import { descartarImportacao } from '@/Components/painel/estoque/descartar';
import { Historico, type LinhaHistorico } from '@/Components/painel/estoque/Historico';
import type { Importacao } from '@/Components/painel/estoque/tipos';
import { formatarData, formatarDataHora } from '@/lib/datas';

type Aberta = Importacao & { expiraEm: string };
const csrf = () => decodeURIComponent(document.cookie.split('; ').find(c => c.startsWith('XSRF-TOKEN='))?.split('=')[1] ?? '');

/** Importação da planilha de estoque (docs/25): enviar, continuar o que ficou aberto e o histórico. A conferência tem página própria. */
export default function Importar({ abertas, historico }: { abertas: Aberta[]; historico: LinhaHistorico[] }) {
  return (
    <PainelLayout>
      <Head title="Importar planilha" />
      <CabecalhoPagina sobre="Catálogo e estoque" titulo="Importar planilha" acoes={<>
        <Button variant="outlined" component="a" href="/painel/produtos/importar/estoque-atual" download startIcon={<DownloadRounded />}>Baixar estoque atual</Button>
        <Button component="a" href="/painel/produtos/importar/modelo" download>Modelo em branco</Button>
      </>}>
        Envie a planilha, confira o que muda e só então grave.
      </CabecalhoPagina>
      <Stack spacing={5}>
        <Envio />
        {abertas.length > 0 && <Abertas linhas={abertas} />}
        <Historico linhas={historico} />
      </Stack>
      <ComoFunciona />
    </PainelLayout>
  );
}

function Envio() {
  const gestor = usePage().props.usuario?.papel === 'gestor';
  const entrada = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const enviar = async (arquivo: File | undefined) => {
    if (!arquivo || enviando) return;
    setErro(null); setEnviando(true);
    try {
      const fd = new FormData();
      fd.set('arquivo', arquivo);
      const resp = await fetch('/painel/produtos/importar', { method: 'POST', body: fd, headers: { 'X-XSRF-TOKEN': csrf(), Accept: 'application/json' } });
      const j = await resp.json().catch(() => ({}));
      if (resp.ok) { router.visit(`/painel/produtos/importar/${j.id}`); return; }
      setErro(resp.status === 429 ? 'Muitos envios seguidos. Espere um minuto e tente de novo.' : j.erro ?? 'Não foi possível ler a planilha.');
    } catch {
      setErro('Não foi possível enviar a planilha. Confira a conexão e tente de novo.');
    }
    setEnviando(false);
    if (entrada.current) entrada.current.value = '';
  };
  return (
    <Box component="section" aria-label="Enviar planilha">
      <input ref={entrada} hidden type="file" aria-label="Planilha de estoque" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e => enviar(e.target.files?.[0])} />
      <Box component="button" type="button" disabled={enviando} onClick={() => entrada.current?.click()}
        onDragOver={(e: React.DragEvent) => { e.preventDefault(); setArrastando(true); }} onDragLeave={() => setArrastando(false)}
        onDrop={(e: React.DragEvent) => { e.preventDefault(); setArrastando(false); enviar(e.dataTransfer.files?.[0]); }}
        sx={{ font: 'inherit', color: 'inherit', width: '100%', borderRadius: 2, border: '2px dashed', borderColor: arrastando ? 'primary.main' : 'marca.borda-forte', bgcolor: arrastando ? 'marca.bege' : 'background.paper', p: { xs: 3, sm: 5 }, display: 'grid', justifyItems: 'center', gap: 1, textAlign: 'center', cursor: 'pointer', '&:hover': { borderColor: 'primary.main' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'secondary.main', outlineOffset: 3 } }}>
        {enviando ? <CircularProgress size={36} /> : <UploadFileRounded sx={{ fontSize: 40, color: 'secondary.main' }} />}
        <Box sx={{ fontSize: 18, fontWeight: 700 }}>{enviando ? 'Lendo a planilha…' : 'Arraste a planilha aqui ou clique para escolher'}</Box>
        <Typography variant="body2" color="text.secondary">Relatório de Produtos do sistema da loja ou qualquer .xlsx com Código e Estoq. ou Preço Venda, até 20 MB{gestor && '. O relatório por referência, com marca e custo, também serve'}</Typography>
      </Box>
      {erro && <Alert severity="error" sx={{ mt: 1.5 }}>{erro}</Alert>}
    </Box>
  );
}

const SITUACOES = { rascunho: ['caramelo', 'Falta conferir'], gravando: ['cinza', 'Gravando'], falhou: ['vermelho', 'Falhou'], concluida: ['oliva', 'Concluída'] } as const;

/** Enviadas e ainda não gravadas: nada delas está no site. */
function Abertas({ linhas }: { linhas: Aberta[] }) {
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const descartar = async (h: Aberta) => {
    setOcupado(true);
    const r = await descartarImportacao(h);
    setOcupado(false);
    setErro(r && !r.ok ? r.erro : null);
    if (r) router.reload({ only: ['abertas', 'historico'] });
  };
  return (
    <Box component="section" aria-labelledby="abertas-titulo">
      <Typography id="abertas-titulo" component="h2" variant="h5">Ainda não importadas</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>Nada destas planilhas está no site.</Typography>
      {erro && <Alert severity="error" sx={{ mb: 1.5 }}>{erro}</Alert>}
      <Stack spacing={1}>
        {linhas.map(h => (
          <Card key={h.id} variant="outlined" sx={{ p: 2, display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center' }}>
            <Box sx={{ flex: 1, minWidth: 220 }}>
              <Stack direction="row" sx={{ gap: 1, alignItems: 'center', flexWrap: 'wrap' }}><Box sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{h.nomeOriginal}</Box><Etiqueta cor={SITUACOES[h.situacao][0]}>{SITUACOES[h.situacao][1]}</Etiqueta></Stack>
              <Typography variant="caption" color="text.secondary">Enviada em {formatarDataHora(h.criadoEm)}{h.usuario ? ` por ${h.usuario}` : ''} · some em {formatarData(h.expiraEm)}</Typography>
              {h.erro && <Typography variant="body2" color="error">{h.erro}</Typography>}
            </Box>
            {h.situacao !== 'gravando' && <Stack direction="row" sx={{ gap: 1 }}>
              <Button size="small" disabled={ocupado} onClick={() => descartar(h)} aria-label={`Descartar ${h.nomeOriginal}`} sx={{ color: 'text.secondary' }}>Descartar</Button>
              <Button size="small" variant="contained" href={`/painel/produtos/importar/${h.id}`} aria-label={`Conferir ${h.nomeOriginal}`}>Conferir</Button>
            </Stack>}
          </Card>
        ))}
      </Stack>
    </Box>
  );
}

function ComoFunciona() {
  return (
    <Accordion variant="outlined" disableGutters sx={{ mt: 3, borderRadius: 1, '&::before': { display: 'none' } }}>
      <AccordionSummary expandIcon={<ExpandMore />}><Typography component="h2" sx={{ fontWeight: 700 }}>Como a planilha é lida</Typography></AccordionSummary>
      <AccordionDetails>
        <Box component="ul" sx={{ m: 0, pl: 2.5, display: 'grid', gap: 1, fontSize: 14, maxWidth: 820 }}>
          <li><strong>Estoque</strong>: Estoq. − Cond. − Res. EC. É a quantidade que a peça tem agora, não a que entrou. Célula em branco não muda o estoque.</li>
          <li><strong>Preço</strong>: Preço Venda vira o preço cheio. Uma promoção do site continua enquanto for menor que o preço novo.</li>
          <li><strong>Peça nova</strong>: vira produto, ou um tamanho novo de um produto que já existe. Nome, categoria e gênero saem da descrição, e o que você editar depois fica.</li>
          <li><strong>Peça desativada por falta de estoque</strong>: volta ao site quando a planilha traz estoque para ela.</li>
          <li><strong>Marca</strong>: o nome da planilha é trocado pelo do site, e a escolha fica guardada em <Link href="/painel/marcas-e-categorias?aba=planilha">Marcas e categorias → Nomes na planilha</Link>.</li>
          <li><strong>Vendas do site</strong>: o que o site vendeu depois que a planilha foi gerada é descontado, para não pôr à venda uma peça que já saiu.</li>
          <li><strong>Desfazer</strong>: a última importação pode ser desfeita em “Importações feitas”. As vendas feitas depois dela são mantidas.</li>
        </Box>
      </AccordionDetails>
    </Accordion>
  );
}
