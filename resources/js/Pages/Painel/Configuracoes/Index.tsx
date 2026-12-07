import { useEffect, useState, type ReactNode } from 'react';
import { Head, useForm, usePage } from '@inertiajs/react';
import { Alert, Box, Button, Card, Collapse, FormControlLabel, FormHelperText, MenuItem, Paper, Stack, Switch, TextField, Typography } from '@mui/material';
import {
  BadgeOutlined, CampaignOutlined, CreditCardOutlined, GroupsOutlined, HeadsetMicOutlined, Inventory2Outlined, LocalOfferOutlined, LocalShippingOutlined, PaletteOutlined,
  ReceiptLongOutlined, ShieldOutlined, SyncAltOutlined,
} from '@mui/icons-material';
import PainelLayout from '@/Layouts/PainelLayout';
import { CabecalhoPagina, Pessoa } from '@/Components/ui/Basicos';
import { LinkSimples } from '@/Components/loja/LinkSimples';
import { formatarTelefone } from '@/lib/telefone';

type Cfg = {
  whatsappLoja: string; vendedorPadraoId: string; cepsCondicional: string[]; cidadeCondicional: string; frete: { valor: number; gratisAcima: number } | null; diasExpiracao: number; parcelas: number;
  cupons: { ligados: boolean; vendedorAplica: boolean }; vitrines: { ligadas: boolean }; instagramLoja: string; atendimento: { ligado: boolean; diasPosVenda: { entrega: number; satisfacao: number; sugestao: number; reativacao: number } };
  historico: { ligado: boolean; avisarSacola: boolean; horasSacola: number }; caixa: { descontoMaxVendedor: number; parcelasMax: number; chavePix?: string; cidadePix?: string }; catalogo: { margemMinima: number }; pagamentoOnline: { ligado: boolean }; catalogoPublico: boolean;
};

const virgula = (n: number) => String(n).replace('.', ',');

const SECOES = [
  { id: 'vendas', titulo: 'Vendas e pedidos', icone: <ReceiptLongOutlined fontSize="small" /> },
  { id: 'entrega', titulo: 'Entrega e frete', icone: <LocalShippingOutlined fontSize="small" /> },
  { id: 'condicional', titulo: 'Condicional', icone: <Inventory2Outlined fontSize="small" /> },
  { id: 'pagamentos', titulo: 'Pagamentos e caixa', icone: <CreditCardOutlined fontSize="small" /> },
  { id: 'cupons', titulo: 'Cupons', icone: <LocalOfferOutlined fontSize="small" /> },
  { id: 'atendimento', titulo: 'Atendimento e pós-venda', icone: <HeadsetMicOutlined fontSize="small" /> },
  { id: 'divulgacao', titulo: 'Divulgação', icone: <CampaignOutlined fontSize="small" /> },
  { id: 'clientes', titulo: 'Clientes e privacidade', icone: <ShieldOutlined fontSize="small" /> },
] as const;

/** Card de uma seção: ícone, título, explicação curta e o conteúdo em grade. */
function Secao({ id, titulo, icone, sobre, children }: { id: string; titulo: string; icone: ReactNode; sobre: string; children: ReactNode }) {
  return (
    <Card id={id} component="section" aria-labelledby={`t-${id}`} sx={{ p: { xs: 2.25, sm: 3 }, scrollMarginTop: 90 }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start', mb: 2.5 }}>
        <Box sx={{ width: 38, height: 38, borderRadius: 2, display: 'grid', placeItems: 'center', bgcolor: 'marca.bege', color: 'secondary.main', flexShrink: 0 }}>{icone}</Box>
        <Box>
          <Typography id={`t-${id}`} variant="h6" component="h2" sx={{ fontSize: 17 }}>{titulo}</Typography>
          <Typography variant="body2" color="text.secondary">{sobre}</Typography>
        </Box>
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: { sm: '1fr 1fr' }, gap: 2.5 }}>{children}</Box>
    </Card>
  );
}

/**
 * Configurações da loja, só o gestor: uma seção por assunto (com o menu ao lado), chaves para ligar e desligar os
 * recursos (os campos aparecem só com o recurso ligado) e a barra de salvar quando há algo alterado.
 */
export default function Configuracoes({ cfg, vendedores }: { cfg: Cfg; vendedores: { id: string; nome: string }[] }) {
  const { flash } = usePage().props as unknown as { flash: { sucesso: string | null } };
  const form = useForm({
    vendedorPadraoId: cfg.vendedorPadraoId ?? '', cepsCondicional: cfg.cepsCondicional.join(', '), cidadeCondicional: cfg.cidadeCondicional,
    cobrarFrete: !!cfg.frete, freteValor: cfg.frete ? virgula(cfg.frete.valor) : '', freteGratisAcima: cfg.frete ? virgula(cfg.frete.gratisAcima) : '',
    diasExpiracao: String(cfg.diasExpiracao), parcelas: String(cfg.parcelas), cuponsLigados: cfg.cupons.ligados, vendedorAplicaCupom: cfg.cupons.vendedorAplica,
    vitrinesLigadas: cfg.vitrines.ligadas, instagramLoja: cfg.instagramLoja ? `@${cfg.instagramLoja}` : '', atendimentoLigado: cfg.atendimento.ligado,
    diasEntrega: String(cfg.atendimento.diasPosVenda.entrega), diasSatisfacao: String(cfg.atendimento.diasPosVenda.satisfacao), diasSugestao: String(cfg.atendimento.diasPosVenda.sugestao), diasReativacao: String(cfg.atendimento.diasPosVenda.reativacao),
    historicoLigado: cfg.historico.ligado, avisarSacola: cfg.historico.avisarSacola, horasSacola: String(cfg.historico.horasSacola),
    descontoMaxVendedor: String(cfg.caixa.descontoMaxVendedor), margemMinima: String(cfg.catalogo.margemMinima), parcelasMax: String(cfg.caixa.parcelasMax), chavePix: cfg.caixa.chavePix ?? '', cidadePix: cfg.caixa.cidadePix ?? 'Maravilha', catalogoPublico: cfg.catalogoPublico,
  });
  type Campo = keyof typeof form.data;
  const d = form.data;
  const e = form.errors as Record<string, string>;
  const [ativa, setAtiva] = useState<string>('vendas');

  // Marca no menu a seção que está na tela.
  useEffect(() => {
    const obs = new IntersectionObserver(es => { const v = es.filter(x => x.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]; if (v) setAtiva(v.target.id); }, { rootMargin: '-90px 0px -55% 0px' });
    SECOES.forEach(s => { const el = document.getElementById(s.id); if (el) obs.observe(el); });
    return () => obs.disconnect();
  }, []);

  const texto = (k: Campo, rotulo: string, extra: { ajuda?: string; tipo?: string; placeholder?: string; linhas?: number; largo?: boolean; fim?: string } = {}) => (
    <TextField name={String(k)} label={rotulo} type={extra.tipo} value={d[k] as string} onChange={x => form.setData(k, x.target.value as never)} placeholder={extra.placeholder} multiline={!!extra.linhas} minRows={extra.linhas}
      error={!!e[k]} helperText={e[k] ?? extra.ajuda} sx={extra.largo ? { gridColumn: { sm: 'span 2' } } : undefined}
      slotProps={{ inputLabel: { shrink: true }, input: extra.fim ? { endAdornment: <Typography variant="body2" color="text.secondary" sx={{ ml: 1, whiteSpace: 'nowrap' }}>{extra.fim}</Typography> } : undefined }} />
  );
  const chave = (k: Campo, rotulo: string, ajuda?: string) => (
    <Box sx={{ gridColumn: { sm: 'span 2' }, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 2, p: 1.5, borderRadius: 2, bgcolor: (d[k] as boolean) ? 'rgba(94,138,53,.07)' : 'action.hover' }}>
      <Box>
        <Typography sx={{ fontWeight: 600 }}>{rotulo}</Typography>
        {ajuda && <FormHelperText sx={{ m: 0 }}>{ajuda}</FormHelperText>}
      </Box>
      <FormControlLabel sx={{ m: 0 }} label="" control={<Switch name={String(k)} checked={d[k] as boolean} onChange={x => form.setData(k, x.target.checked as never)} slotProps={{ input: { 'aria-label': rotulo } }} />} />
    </Box>
  );
  const grupo = (aberto: boolean, children: ReactNode) => (
    <Collapse in={aberto} sx={{ gridColumn: { sm: 'span 2' } }} unmountOnExit={false}>
      <Box sx={{ display: 'grid', gridTemplateColumns: { sm: '1fr 1fr' }, gap: 2.5, pt: 0.5 }}>{children}</Box>
    </Collapse>
  );
  const salvar = (ev?: React.FormEvent) => { ev?.preventDefault(); form.put('/painel/configuracoes', { preserveScroll: true }); };

  return (
    <PainelLayout>
      <Head title="Configurações" />
      <CabecalhoPagina sobre="Loja" titulo="Configurações">Como a loja vende, entrega, cobra e atende. As mudanças valem assim que você salvar.</CabecalhoPagina>
      {flash.sucesso && <Alert severity="success" sx={{ mb: 2 }}>{flash.sucesso}</Alert>}

      <Box sx={{ display: 'grid', gridTemplateColumns: { lg: '230px minmax(0, 1fr)' }, gap: 3, alignItems: 'start' }}>
        <Box component="nav" aria-label="Seções das configurações" sx={{ position: { lg: 'sticky' }, top: { lg: 88 }, display: { xs: 'none', lg: 'grid' }, gap: 0.25 }}>
          {SECOES.map(s => (
            <Box key={s.id} component="a" href={`#${s.id}`} aria-current={ativa === s.id ? 'true' : undefined}
              sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: 1.5, py: 1, borderRadius: 2, textDecoration: 'none', fontSize: 14, fontWeight: ativa === s.id ? 700 : 500, color: ativa === s.id ? 'secondary.main' : 'text.secondary', bgcolor: ativa === s.id ? 'marca.bege' : 'transparent', '&:hover': { bgcolor: 'action.hover' } }}>
              {s.icone}{s.titulo}
            </Box>
          ))}
        </Box>

        <Stack component="form" onSubmit={salvar} spacing={2.5} sx={{ minWidth: 0, maxWidth: 860, pb: 10 }}>
          <Secao id="vendas" titulo="Vendas e pedidos" icone={SECOES[0].icone} sobre="Para quem vão as clientes novas, o prazo de resposta e o parcelamento exibido.">
            <Box sx={{ gridColumn: { sm: 'span 2' }, p: 1.5, borderRadius: 2, bgcolor: 'action.hover' }}>
              <Typography variant="body2" color="text.secondary">WhatsApp padrão da loja</Typography>
              <Typography sx={{ fontWeight: 700 }}>{formatarTelefone(cfg.whatsappLoja)}</Typography>
              <Typography variant="caption" color="text.secondary">Atende as clientes de quem está sem número. <LinkSimples href="/painel/numeros" sx={{ textDecoration: 'underline' }}>Gerenciar em Números de WhatsApp</LinkSimples></Typography>
            </Box>
            <TextField name="vendedorPadraoId" select label="Vendedora padrão" value={d.vendedorPadraoId} onChange={x => form.setData('vendedorPadraoId', x.target.value)}
              helperText={<>Quando o rodízio está desligado ou ninguém está na fila. <LinkSimples href="/painel/rodizio" sx={{ textDecoration: 'underline' }}>Ver o rodízio</LinkSimples></>} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }} sx={{ gridColumn: { sm: 'span 2' } }}>
              <MenuItem value="">Primeira vendedora cadastrada</MenuItem>
              {vendedores.map(v => <MenuItem key={v.id} value={v.id}><Pessoa nome={v.nome} id={v.id} /></MenuItem>)}
            </TextField>
            {texto('diasExpiracao', 'Prazo de resposta dos pendentes', { tipo: 'number', fim: 'dias', ajuda: 'Depois do prazo o pedido aparece como "Prazo vencido". 0 = sem prazo.' })}
            {texto('parcelas', 'Parcelas exibidas no produto', { tipo: 'number', fim: 'vezes', ajuda: '0 ou 1 esconde o parcelamento.' })}
          </Secao>

          <Secao id="entrega" titulo="Entrega e frete" icone={SECOES[1].icone} sobre="O frete que a sacola e a mensagem mostram. A cliente também pode escolher retirar na loja.">
            {chave('cobrarFrete', 'Cobrar frete pelo site', 'Desligado, a sacola e a mensagem dizem "frete a combinar" e nada é prometido.')}
            {grupo(d.cobrarFrete, <>
              {texto('freteValor', 'Valor do frete', { placeholder: '24,90', fim: 'R$' })}
              {texto('freteGratisAcima', 'Frete grátis acima de', { placeholder: '299,00', fim: 'R$', ajuda: '0 ou vazio: nunca grátis.' })}
            </>)}
          </Secao>

          <Secao id="condicional" titulo="Condicional" icone={SECOES[2].icone} sobre="Onde a loja leva as peças para a cliente provar em casa.">
            {texto('cidadeCondicional', 'Cidade atendida', { placeholder: 'Maravilha' })}
            <Box sx={{ display: { xs: 'none', sm: 'block' } }} />
            {texto('cepsCondicional', 'CEPs atendidos', { linhas: 2, largo: true, ajuda: 'Separe por vírgula. Fora deles, a sacola sugere enviar como pedido.' })}
          </Secao>

          <Secao id="pagamentos" titulo="Pagamentos e caixa" icone={SECOES[3].icone} sobre="Pagamento online pelo link e as regras do caixa da loja física.">
            <Box sx={{ gridColumn: { sm: 'span 2' }, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, p: 1.5, borderRadius: 2, bgcolor: cfg.pagamentoOnline.ligado ? 'rgba(94,138,53,.07)' : 'action.hover' }}>
              <Box>
                <Typography sx={{ fontWeight: 600 }}>Pagamento online (Mercado Pago) · {cfg.pagamentoOnline.ligado ? 'ligado' : 'desligado'}</Typography>
                <Typography variant="caption" color="text.secondary">Pix, cartão, parcelas, conexão e estornos ficam numa página própria.</Typography>
              </Box>
              <Button variant="outlined" href="/painel/configuracoes/pagamento">Configurar →</Button>
            </Box>
            {texto('descontoMaxVendedor', 'Caixa: desconto máximo da vendedora', { tipo: 'number', fim: '%', ajuda: 'Acima disso, o gestor registra ou autoriza com a senha no próprio caixa.' })}
            {texto('margemMinima', 'Alerta de margem mínima', { tipo: 'number', fim: '%', ajuda: 'Quando o gerente ou a planilha deixam um preço abaixo do custo ou desta margem, os gestores recebem um aviso. O gerente não vê o custo.' })}
            {texto('parcelasMax', 'Caixa: crédito em até', { tipo: 'number', fim: 'vezes', ajuda: 'De 1 a 24.' })}
            {texto('chavePix', 'Caixa: chave Pix da loja', { ajuda: 'E-mail, CNPJ, celular (+55…) ou chave aleatória. Com ela, o caixa mostra o QR do Pix já com o valor.' })}
            {texto('cidadePix', 'Caixa: cidade do recebedor Pix', { ajuda: 'Aparece no app do banco da cliente. Até 15 letras.' })}
          </Secao>

          <Secao id="cupons" titulo="Cupons" icone={SECOES[4].icone} sobre="Cupons de desconto na sacola e nos pedidos.">
            {chave('cuponsLigados', 'Cupons de desconto ligados', 'Desligado, a sacola e o painel não mostram nada de cupom. Pedidos que já têm cupom continuam como estão.')}
            {grupo(d.cuponsLigados, chave('vendedorAplicaCupom', 'Vendedoras podem aplicar cupons nos pedidos', 'Só os cupons marcados para a vendedora ou para cliente e vendedora.'))}
          </Secao>

          <Secao id="atendimento" titulo="Atendimento e pós-venda" icone={SECOES[5].icone} sobre="Fila de atendimento, retornos e os contatos depois da venda.">
            {chave('atendimentoLigado', 'Atendimento online ligado', 'Quadro de atendimento, retornos e respostas prontas. Desligado, o menu e as páginas somem; os dados continuam guardados.')}
            {grupo(d.atendimentoLigado, <>
              <Typography variant="body2" sx={{ gridColumn: { sm: 'span 2' }, fontWeight: 600 }}>Pós-venda: quantos dias depois da compra lembrar a vendedora</Typography>
              <Box sx={{ gridColumn: { sm: 'span 2' }, display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: 'repeat(4, 1fr)' }, gap: 1.5 }}>
                {texto('diasEntrega', 'Entrega', { tipo: 'number', fim: 'dias' })}
                {texto('diasSatisfacao', 'Satisfação', { tipo: 'number', fim: 'dias' })}
                {texto('diasSugestao', 'Novas peças', { tipo: 'number', fim: 'dias' })}
                {texto('diasReativacao', 'Reativação', { tipo: 'number', fim: 'dias' })}
              </Box>
            </>)}
          </Secao>

          <Secao id="divulgacao" titulo="Divulgação" icone={SECOES[6].icone} sobre="Vitrines das lives e publicações, e o Instagram da loja.">
            {chave('vitrinesLigadas', 'Vitrines ligadas', 'Páginas públicas com as peças de lives e publicações, em /vitrines e /live.')}
            {texto('instagramLoja', 'Instagram da loja', { placeholder: '@usuario' })}
          </Secao>

          <Secao id="clientes" titulo="Clientes e privacidade" icone={SECOES[7].icone} sobre="O que a loja registra da navegação e quem pode ver o catálogo.">
            {chave('historicoLigado', 'Registrar a navegação das clientes', 'Páginas, peças vistas, buscas e sacola de quem está logada, para a equipe ver na ficha e em Interesse. Guardado por 12 meses, sem IP.')}
            {grupo(d.historicoLigado, <>
              {chave('avisarSacola', 'Avisar a vendedora da sacola parada', 'Quando a cliente separa peças e não envia o pedido.')}
              {grupo(d.avisarSacola, texto('horasSacola', 'Avisar depois de', { tipo: 'number', fim: 'horas', ajuda: 'De 1 a 168 (7 dias). A partir daí a sacola também entra no quadro do Atendimento. Recomendado: 1 hora.' }))}
            </>)}
            {chave('catalogoPublico', 'Catálogo público', 'Visitantes veem o catálogo sem entrar. Enviar pedido continua exigindo conta.')}
          </Secao>

          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Typography variant="h6" component="h2" sx={{ fontSize: 16, mb: 1.5 }}>Outras configurações</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.25 }}>
              {[
                { href: '/painel/configuracoes/pagamento', t: 'Pagamento online', d: 'Mercado Pago, Pix e cartão', i: <CreditCardOutlined /> },
                { href: '/painel/identidade', t: 'Identidade visual', d: 'Logo, cores e nome da loja', i: <PaletteOutlined /> },
                { href: '/painel/configuracoes/empresa', t: 'Empresa e políticas', d: 'CNPJ, trocas e termos', i: <BadgeOutlined /> },
                { href: '/painel/rodizio', t: 'Rodízio de clientes', d: 'Quem recebe as clientes novas', i: <SyncAltOutlined /> },
                { href: '/painel/vendedores', t: 'Vendedores', d: 'Equipe e metas', i: <GroupsOutlined /> },
              ].map(x => (
                <Box key={x.href} component="a" href={x.href} sx={{ display: 'flex', gap: 1.25, alignItems: 'center', p: 1.25, borderRadius: 2, border: 1, borderColor: 'divider', textDecoration: 'none', color: 'inherit', '&:hover': { bgcolor: 'action.hover' } }}>
                  <Box sx={{ color: 'secondary.main', display: 'grid' }}>{x.i}</Box>
                  <Box><Typography sx={{ fontWeight: 600, fontSize: 14 }}>{x.t}</Typography><Typography variant="caption" color="text.secondary">{x.d}</Typography></Box>
                </Box>
              ))}
            </Box>
          </Paper>

          <Box sx={form.isDirty ? { position: 'sticky', bottom: 12, zIndex: 5 } : undefined}>
            <Paper elevation={form.isDirty ? 6 : 0} sx={{ p: 1.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, borderRadius: 3, border: 1, borderColor: form.isDirty ? 'secondary.main' : 'divider' }}>
              <Typography variant="body2" color={form.isDirty ? 'secondary.main' : 'text.secondary'} sx={{ fontWeight: form.isDirty ? 700 : 400 }}>
                {form.isDirty ? 'Alterações não salvas' : 'Tudo salvo'}
              </Typography>
              <Stack direction="row" spacing={1}>
                {form.isDirty && <Button onClick={() => form.reset()} sx={{ color: 'text.secondary' }}>Desfazer</Button>}
                <Button type="submit" variant="contained" disabled={form.processing || !form.isDirty}>Salvar configurações</Button>
              </Stack>
            </Paper>
          </Box>
        </Stack>
      </Box>
    </PainelLayout>
  );
}
