import { useState } from 'react';
import { Head, router } from '@inertiajs/react';
import { Alert, Box, Button, Card, Checkbox, CircularProgress, FormControlLabel, LinearProgress, Stack, TextField, Typography } from '@mui/material';
import { ArrowBack, SellOutlined } from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina } from '@/Components/ui/Basicos';
import { Conferencia } from '@/Components/painel/estoque/Conferencia';
import { descartarImportacao } from '@/Components/painel/estoque/descartar';
import { Alcance, EscolhaModo, OQueMuda } from '@/Components/painel/estoque/Escolhas';
import { Fornecedores, regrasDe } from '@/Components/painel/estoque/Fornecedores';
import { MarcasNaPlanilha, marcasDe } from '@/Components/painel/estoque/MarcasNaPlanilha';
import { MODOS, type Importacao, type Marcas, type Modo, type Opcoes, type Regras, type Resumo } from '@/Components/painel/estoque/tipos';
import { dataHoraDoFormulario, formatarDataHora, paraCampoDataHora } from '@/lib/datas';
import { brl } from '@/lib/dinheiro';
import { postJson } from '@/lib/http';
import { plural } from '@/lib/pedido';

type Resposta = { ok: true; resumo: Resumo; geradaEm?: string | null } | { ok: false; erro: string; resumo?: Resumo };
const SEM_CONEXAO = 'Sem conexão. Recarregue a página para ver se a planilha chegou a ser gravada.';

/** A planilha enviada, antes de gravar: o que ela é, o que muda e a confirmação (docs/25). As escolhas ficam guardadas no servidor. */
export default function ConferirImportacao({ importacao: h, aba, colunas, marcas: marcasDoSite }: { importacao: Importacao & { resumo: Resumo }; aba: string | null; colunas: string[]; marcas: string[] }) {
  const caminho = `/painel/produtos/importar/${h.id}`;
  const [resumo, setResumo] = useState(h.resumo);
  const [geradaEm, setGeradaEm] = useState(h.geradaEm);
  const [regras, setRegras] = useState<Regras>(() => regrasDe(h.resumo));
  const [marcas, setMarcas] = useState<Marcas>(() => marcasDe(h.resumo));
  const [ciente, setCiente] = useState(false);
  const [ocupado, setOcupado] = useState<'conferindo' | 'importando' | 'descartando' | null>(null);
  const [erro, setErro] = useState<string | null>(h.erro);
  // A escolha aparece na hora, enquanto o servidor refaz a prévia.
  const [escolha, setEscolha] = useState<{ modo: Modo; opcoes: Opcoes } | null>(null);
  const modo = escolha?.modo ?? resumo.modo!, opcoes = escolha?.opcoes ?? resumo.opcoes!;

  const receber = (r: Resumo) => { setResumo(r); setRegras(regrasDe(r)); setMarcas(marcasDe(r)); setCiente(false); };
  /** Só as marcas que a pessoa trocou: o resto o servidor resolve de novo. */
  const escolhidas = (): Marcas => {
    const antes = marcasDe(resumo);
    const jaEscolhidas = new Set(resumo.marcas?.filter(m => m.situacao === 'escolhida' || m.situacao === 'nova').map(m => m.chave));
    return Object.fromEntries(Object.entries(marcas).filter(([k, v]) => v !== antes[k] || jaEscolhidas.has(k)));
  };
  const conferir = async (novoModo: Modo = modo, novasOpcoes: Opcoes = opcoes, data: string | null = geradaEm) => {
    setErro(null); setOcupado('conferindo'); setEscolha({ modo: novoModo, opcoes: novasOpcoes });
    const r = await postJson<Resposta>(`${caminho}/previa`, { modo: novoModo, opcoes: novasOpcoes, geradaEm: data, regras, marcas: escolhidas() }).catch((): Resposta => ({ ok: false, erro: 'Sem conexão. Tente de novo.' }));
    setOcupado(null); setEscolha(null);
    if (!r.ok) { setErro(r.erro); return; }
    receber(r.resumo); setGeradaEm(r.geradaEm ?? null);
  };
  const importar = async () => {
    setErro(null); setOcupado('importando');
    const r = await postJson<Resposta>(`${caminho}/confirmar`, { assinatura: resumo.assinatura, ciente }).catch((): Resposta => ({ ok: false, erro: SEM_CONEXAO }));
    if (r.ok) { router.visit(`${caminho}?feita=1`, { replace: true }); return; }
    setOcupado(null); setErro(r.erro);
    if (r.resumo) receber(r.resumo);
  };
  const descartar = async () => {
    setOcupado('descartando');
    const r = await descartarImportacao(h);
    if (r?.ok) { router.visit('/painel/produtos/importar'); return; }
    setOcupado(null);
    if (r) setErro(r.erro);
  };

  const mudou = JSON.stringify(regras) !== JSON.stringify(regrasDe(resumo)) || JSON.stringify(marcas) !== JSON.stringify(marcasDe(resumo));
  const t = resumo.totais, c = resumo.contagens;
  return (
    <PainelLayout>
      <Head title={`Conferir: ${h.nomeOriginal}`} />
      <Button href="/painel/produtos/importar" startIcon={<ArrowBack />} size="small" sx={{ mb: 1.5, color: 'text.secondary' }}>Importar planilha</Button>
      <CabecalhoPagina sobre="Conferir antes de importar" titulo={h.nomeOriginal} acoes={<>
        {(c.ignoradas > 0 || c.avisos > 0) && <Button variant="outlined" component="a" href={`${caminho}/pendencias`} download>Baixar pendências</Button>}
        <Button disabled={!!ocupado} onClick={descartar} sx={{ color: 'text.secondary' }}>Descartar</Button>
      </>}>
        {plural(resumo.linhas, 'linha', 'linhas')} na aba “{aba}”{t.pecasPlanilha > 0 && ` · ${plural(t.pecasPlanilha, 'peça', 'peças')}`}{t.valorPlanilha > 0 && ` · ${brl(t.valorPlanilha)}`}. Nada foi gravado ainda.
      </CabecalhoPagina>
      <Stack spacing={2.5}>
        <Box component="section" aria-labelledby="modo-titulo">
          <Typography id="modo-titulo" component="h2" variant="h6" sx={{ mb: 1.25 }}>O que esta planilha traz?</Typography>
          {modo === 'cadastro'
            ? <Alert severity="info" icon={<SellOutlined />}><strong>É o relatório por referência.</strong> Ele não traz o código de cada tamanho, então corrige custos e marcas e cadastra as referências que faltam. O estoque não muda.</Alert>
            : <EscolhaModo modo={modo} mudar={m => conferir(m)} desligado={!!ocupado} />}
        </Box>
        <Box sx={{ height: 4 }}>{ocupado === 'conferindo' && <LinearProgress aria-label="Refazendo a prévia" />}</Box>
        {erro && <Alert severity="error">{erro}</Alert>}
        {resumo.alertas?.map(a => <Alert key={a.tipo} severity={a.tipo === 'antiga' ? 'error' : 'warning'}>{a.texto}</Alert>)}
        {modo !== 'cadastro' && opcoes.estoque && <DataDaPlanilha key={geradaEm} geradaEm={geradaEm} descontadas={c.vendasDescontadas ?? 0} ocupado={!!ocupado} mudar={d => conferir(modo, opcoes, d)} />}
        <Alcance modo={modo} resumo={resumo} trocar={() => conferir('atualizacao')} ocupado={!!ocupado} />
        <OQueMuda modo={modo} opcoes={opcoes} colunas={colunas} mudar={o => conferir(modo, o)} desligado={!!ocupado} />
        <Conferencia resumo={resumo} />
        <MarcasNaPlanilha resumo={resumo} marcas={marcas} setMarcas={setMarcas} marcasDoSite={marcasDoSite} ocupado={!!ocupado} />
        <Fornecedores resumo={resumo} regras={regras} setRegras={setRegras} mudou={mudou} ocupado={!!ocupado} />
        <Gravar resumo={resumo} modo={modo} ciente={ciente} setCiente={setCiente} mudou={mudou} importando={ocupado === 'importando'} ocupado={!!ocupado} importar={importar} atualizar={() => conferir()} />
      </Stack>
    </PainelLayout>
  );
}

function DataDaPlanilha({ geradaEm, descontadas, ocupado, mudar }: { geradaEm: string | null; descontadas: number; ocupado: boolean; mudar: (iso: string) => void }) {
  const [editando, setEditando] = useState(!geradaEm);
  const [valor, setValor] = useState(geradaEm ? paraCampoDataHora(geradaEm) : '');
  return (
    <Card variant="outlined" sx={{ px: { xs: 2, sm: 2.5 }, py: 1.5, display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center', justifyContent: 'space-between' }}>
      <Typography variant="body2" sx={{ flex: 1, minWidth: 240 }}>
        {geradaEm ? <>Planilha gerada em <strong>{formatarDataHora(geradaEm)}</strong>. </> : <strong>Quando a planilha foi gerada? </strong>}
        {descontadas > 0 ? `As vendas do site depois disso foram descontadas em ${plural(descontadas, 'tamanho', 'tamanhos')}.` : geradaEm ? 'Nenhuma venda do site depois disso muda estes números.' : 'As vendas do site depois disso serão descontadas.'}
      </Typography>
      {editando ? (
        <Stack direction="row" sx={{ gap: 1, alignItems: 'center' }}>
          <TextField type="datetime-local" size="small" value={valor} disabled={ocupado} onChange={e => setValor(e.target.value)} slotProps={{ htmlInput: { 'aria-label': 'Planilha gerada em', max: paraCampoDataHora(new Date()) } }} />
          <Button variant="outlined" disabled={ocupado || !valor} onClick={() => mudar(dataHoraDoFormulario(valor).toISOString())}>Aplicar</Button>
        </Stack>
      ) : <Button size="small" disabled={ocupado} onClick={() => setEditando(true)}>Corrigir a data</Button>}
    </Card>
  );
}

/** Barra de gravar, presa no pé da tela. */
function Gravar({ modo, resumo, ciente, setCiente, mudou, importando, ocupado, importar, atualizar }: {
  modo: Modo; resumo: Resumo; ciente: boolean; setCiente: (v: boolean) => void; mudou: boolean; importando: boolean; ocupado: boolean; importar: () => void; atualizar: () => void;
}) {
  const c = resumo.contagens, exige = resumo.exige ?? [];
  const partes = [
    exige.includes('antiga') && 'a planilha é mais velha que a última',
    exige.includes('sai') && `${plural(c.desativados, 'produto será desativado', 'produtos serão desativados')} e ${plural(c.pecasZeradas ?? 0, 'peça zerada', 'peças zeradas')}`,
  ].filter(Boolean);
  return (
    <Card variant="outlined" sx={{ position: 'sticky', bottom: { xs: 8, sm: 16 }, zIndex: 5, p: { xs: 1.5, sm: 2 }, display: 'flex', flexWrap: 'wrap', gap: 1.5, alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 14px 34px -14px rgba(40,24,16,.45)' }}>
      {exige.length ? (
        <FormControlLabel sx={{ flex: 1, minWidth: 240, m: 0 }} control={<Checkbox checked={ciente} disabled={ocupado} onChange={e => setCiente(e.target.checked)} color="error" />}
          label={<>Estou ciente: <strong>{partes.join('; ')}</strong>.</>} slotProps={{ typography: { variant: 'body2' } }} />
      ) : (
        <Typography variant="body2" sx={{ flex: 1, minWidth: 200 }}><strong>{MODOS[modo].titulo}.</strong> {c.desativados ? `${plural(c.desativados, 'produto será desativado', 'produtos serão desativados')}.` : 'Nenhum produto será desativado.'}</Typography>
      )}
      <Stack direction="row" sx={{ gap: 1, width: { xs: '100%', sm: 'auto' } }}>
        {mudou && <Button variant="outlined" size="large" onClick={atualizar} disabled={ocupado}>Atualizar a prévia</Button>}
        <Button variant="contained" size="large" color={exige.length ? 'error' : 'primary'} onClick={importar} disabled={ocupado || mudou || (exige.length > 0 && !ciente)} startIcon={importando ? <CircularProgress size={18} color="inherit" /> : undefined} sx={{ flex: { xs: 1, sm: 'none' }, px: 3 }}>{importando ? 'Importando…' : 'Importar agora'}</Button>
      </Stack>
    </Card>
  );
}
