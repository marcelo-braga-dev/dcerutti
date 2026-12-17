import { useState } from 'react';
import { Head, router } from '@inertiajs/react';
import { Alert, Box, Button, Card, Stack, Typography } from '@mui/material';
import { ArrowBack, DownloadRounded, UndoRounded } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina, Etiqueta } from '@/Components/ui/Basicos';
import { Conferencia } from '@/Components/painel/estoque/Conferencia';
import { desfazerImportacao } from '@/Components/painel/estoque/desfazer';
import { MODOS, numero, type Importacao as Tipo, type Resumo } from '@/Components/painel/estoque/tipos';
import { formatarDataHora } from '@/lib/datas';
import { brl } from '@/lib/dinheiro';

/** Uma importação já feita: o que ela mudou, a planilha enviada e o desfazer. */
export default function Importacao({ importacao: h }: { importacao: Tipo & { resumo: Resumo } }) {
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(() => (new URLSearchParams(window.location.search).has('feita') && !h.desfeitaEm ? { ok: true, texto: 'Planilha importada. O site já está com os números novos.' } : null));
  const r = h.resumo;
  const desfazer = async () => {
    setOcupado(true);
    const x = await desfazerImportacao(h);
    setOcupado(false);
    if (!x) return;
    setAviso(x);
    if (x.ok) router.reload({ only: ['importacao'] });
  };
  const semFoto = r.contagens.produtosNovos > 0 && !h.desfeitaEm;
  if (h.situacao === 'gravando') {
    return <PainelLayout><Head title="Gravando a planilha" /><Alert severity="info" action={<Button color="inherit" size="small" onClick={() => router.reload()}>Atualizar</Button>}>“{h.nomeOriginal}” está sendo gravada. Leva poucos segundos.</Alert></PainelLayout>;
  }
  return (
    <PainelLayout>
      <Head title={`Importação: ${h.nomeOriginal}`} />
      <Button href="/painel/produtos/importar" startIcon={<ArrowBack />} size="small" sx={{ mb: 1.5, color: 'text.secondary' }}>Importar planilha</Button>
      <CabecalhoPagina sobre="Importação de estoque" titulo={h.nomeOriginal} acoes={<>
        {h.temArquivo && <Button variant="outlined" component="a" href={`/painel/produtos/importar/${h.id}/arquivo`} download startIcon={<DownloadRounded />}>Baixar a planilha</Button>}
        {(r.contagens.ignoradas > 0 || r.contagens.avisos > 0) && <Button component="a" href={`/painel/produtos/importar/${h.id}/pendencias`} download>Baixar pendências</Button>}
        {h.podeDesfazer && <Button variant="outlined" color="error" startIcon={<UndoRounded />} disabled={ocupado} onClick={desfazer}>Desfazer</Button>}
      </>}>
        {formatarDataHora(h.criadoEm)} · {h.usuario ?? 'linha de comando'}
      </CabecalhoPagina>
      <Stack spacing={2.5}>
        {aviso && <Alert severity={aviso.ok ? 'success' : 'error'}>{aviso.texto}</Alert>}
        {h.desfeitaEm && <Alert severity="info">Desfeita em {formatarDataHora(h.desfeitaEm)}{h.desfeitaPor ? ` por ${h.desfeitaPor}` : ''}. As listas abaixo mostram o que ela tinha mudado.</Alert>}
        <Card variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(5, auto)' }, gap: 2, justifyContent: 'space-between' }}>
          <Dado rotulo="Tipo"><Etiqueta>{MODOS[h.modo].titulo}</Etiqueta></Dado>
          {h.geradaEm && <Dado rotulo="Planilha gerada em">{formatarDataHora(h.geradaEm)}</Dado>}
          <Dado rotulo="Linhas lidas">{numero(r.linhas)}</Dado>
          <Dado rotulo="Na planilha">{numero(r.totais.pecasPlanilha)} peças{r.totais.valorPlanilha > 0 && ` · ${brl(r.totais.valorPlanilha)}`}</Dado>
          <Dado rotulo="Peças no site">{numero(r.totais.pecasSiteAntes)} → {numero(r.totais.pecasSiteDepois)}</Dado>
        </Card>
        {semFoto && <Alert severity="info" action={<Button color="inherit" size="small" href="/painel/produtos/fotos">Fotos dos produtos</Button>}>{h.modo === 'cadastro' ? 'Os produtos novos ficam desativados até uma planilha com o código trazer os tamanhos deles.' : 'Os produtos novos entraram sem foto. A busca de fotos já começou: as da loja da marca entram sozinhas, e as outras esperam um clique em Fotos dos produtos. Confira também nome, categoria e gênero.'}</Alert>}
        <Conferencia resumo={r} />
      </Stack>
    </PainelLayout>
  );
}

function Dado({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return <Box><Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.25 }}>{rotulo}</Typography><Box sx={{ fontWeight: 700 }}>{children}</Box></Box>;
}
