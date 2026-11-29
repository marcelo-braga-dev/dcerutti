import { useState, type ReactNode } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, Link, Stack, Typography } from '@mui/material';
import { CheckCircle, ContentCopy, ExpandMore, OpenInNew, RadioButtonUnchecked, WarningAmber } from '@mui/icons-material';

/** O que a página de pagamento sabe do servidor (App\Queries\Pagamentos::saude). */
export type SaudeTutorial = {
  modo: 'mercadopago' | 'simulado' | 'bloqueado'; ambiente: 'producao' | 'teste' | null;
  credenciais: { token: string | null; segredo: string | null; segredoAnterior: string | null };
  urlAviso: string; urlAvisoHttps: boolean; ultimoAviso: { criadoEm: string } | null; totalCobrancas: number;
  recusadosHoje: number; ultimaConciliacao: string | null;
};

const MP = {
  site: 'https://www.mercadopago.com.br',
  integracoes: 'https://www.mercadopago.com.br/developers/panel/app',
  credenciais: 'https://www.mercadopago.com.br/developers/pt/docs/your-integrations/credentials',
  webhooks: 'https://www.mercadopago.com.br/developers/pt/docs/your-integrations/notifications/webhooks',
  contasTeste: 'https://www.mercadopago.com.br/developers/pt/docs/your-integrations/test/accounts',
  cartoesTeste: 'https://www.mercadopago.com.br/developers/pt/docs/your-integrations/test/cards',
  documentacao: 'https://www.mercadopago.com.br/developers/pt/docs',
};

function Externo({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} target="_blank" rel="noopener noreferrer" component="a" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.4, fontWeight: 600 }}>
      {children}<OpenInNew sx={{ fontSize: 14 }} />
    </Link>
  );
}

/** Valor para copiar (endereço do aviso, trecho do .env). */
function Copiar({ texto, rotulo = 'Copiar', bloco = false }: { texto: string; rotulo?: string; bloco?: boolean }) {
  const [ok, setOk] = useState(false);
  const copiar = async () => { try { await navigator.clipboard.writeText(texto); setOk(true); setTimeout(() => setOk(false), 2000); } catch { setOk(false); } };
  return (
    <Box sx={{ position: 'relative', my: 1, borderRadius: 2, bgcolor: 'primary.main', color: 'primary.contrastText', pl: 1.5, pr: 11, py: 1.25, fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12.5, lineHeight: 1.6, whiteSpace: bloco ? 'pre' : 'normal', wordBreak: bloco ? 'normal' : 'break-all', overflowX: 'auto' }}>
      {texto}
      <Button size="small" onClick={copiar} startIcon={<ContentCopy sx={{ fontSize: 14 }} />} sx={{ position: 'absolute', right: 6, top: 6, color: 'inherit', bgcolor: 'rgba(255,255,255,.1)', '&:hover': { bgcolor: 'rgba(255,255,255,.18)' } }}>{ok ? 'Copiado' : rotulo}</Button>
    </Box>
  );
}

const Lista = ({ children, inicio }: { children: ReactNode; inicio?: number }) => <Box component="ol" start={inicio} sx={{ m: 0, pl: 2.5, display: 'grid', gap: 1, '& li': { pl: 0.5, lineHeight: 1.6 }, '& li::marker': { fontWeight: 700, color: 'secondary.main' } }}>{children}</Box>;
const Caminho = ({ children }: { children: ReactNode }) => <Box component="span" sx={{ px: 0.75, py: 0.1, borderRadius: 1, bgcolor: 'marca.bege', fontWeight: 600, fontSize: '0.92em', whiteSpace: 'nowrap' }}>{children}</Box>;

type Passo = { titulo: string; resumo: string; feito: boolean | null; corpo: ReactNode };

/**
 * Tutorial completo da integração com o Mercado Pago (docs/27, seção 13): da conta à primeira venda real, com os links,
 * os valores para copiar e a marcação do que o servidor já confirma. Abre no primeiro passo que falta.
 */
export function TutorialMercadoPago({ s, ligado, pronto }: { s: SaudeTutorial; ligado: boolean; pronto: boolean }) {
  const real = s.modo === 'mercadopago';
  const conferindo = !!s.ultimaConciliacao && Date.now() - new Date(s.ultimaConciliacao).getTime() < 30 * 60_000;
  const envTeste = `PAGAMENTO_GATEWAY=\nMP_AMBIENTE=teste\nMP_ACCESS_TOKEN=cole-aqui-o-access-token-de-teste\nMP_WEBHOOK_SECRET=cole-aqui-a-assinatura-secreta\nQUEUE_CONNECTION=database`;
  const envProducao = `MP_AMBIENTE=producao\nMP_ACCESS_TOKEN=cole-aqui-o-access-token-de-producao\nMP_WEBHOOK_SECRET=cole-aqui-a-assinatura-secreta-de-producao`;

  const passos: Passo[] = [
    {
      titulo: 'Conta do Mercado Pago da loja', resumo: 'Conta no CNPJ da loja, identidade validada e chave Pix cadastrada.', feito: real && pronto ? true : null,
      corpo: (
        <Lista>
          <li>Entre em <Externo href={MP.site}>mercadopago.com.br</Externo> e crie a conta (ou entre na que a loja já tem). Use a conta <strong>no CNPJ da loja</strong>: é nela que o dinheiro cai.</li>
          <li>Complete o cadastro e valide a identidade quando o Mercado Pago pedir (documento e selfie do responsável).</li>
          <li><strong>Cadastre uma chave Pix na conta</strong> (no app do Mercado Pago: <Caminho>Seu perfil → Pix → Suas chaves</Caminho>). Sem chave Pix, o Mercado Pago não gera o código do Pix.</li>
          <li>Confira as taxas e o prazo para o dinheiro ficar disponível em <Caminho>Seu negócio → Custos</Caminho>. Isso é escolhido na conta, não aqui.</li>
        </Lista>
      ),
    },
    {
      titulo: 'Criar a aplicação (integração)', resumo: 'Em "Suas integrações", uma aplicação de pagamentos online.', feito: real && pronto ? true : null,
      corpo: (
        <Lista>
          <li>Abra <Externo href={MP.integracoes}>Suas integrações</Externo> (entre com a conta da loja) e clique em <Caminho>Criar aplicação</Caminho>.</li>
          <li>Nome: <strong>Loja online</strong> (ou o nome da loja). Tipo de solução: <strong>Pagamentos online</strong>. Quando perguntar se usa plataforma de e-commerce, responda <strong>não</strong> (a loja tem sistema próprio).</li>
          <li>Escolha a integração por <strong>API</strong> (Checkout Transparente / API de Orders). É a que o sistema usa para o Pix na própria página e para o cartão no checkout do Mercado Pago.</li>
          <li>Aceite os termos e crie. A aplicação abre com o menu lateral: <Caminho>Credenciais de teste</Caminho>, <Caminho>Credenciais de produção</Caminho>, <Caminho>Webhooks</Caminho>.</li>
        </Lista>
      ),
    },
    {
      titulo: 'Credenciais de teste no servidor', resumo: 'MP_ACCESS_TOKEN de teste e MP_AMBIENTE=teste no .env.', feito: !!s.credenciais.token && s.ambiente === 'teste' ? true : s.ambiente === 'producao' ? true : false,
      corpo: (
        <>
          <Lista>
            <li>Na aplicação, abra <Caminho>Credenciais de teste</Caminho> e copie o <strong>Access Token</strong>. (Ajuda: <Externo href={MP.credenciais}>o que são as credenciais</Externo>.)</li>
            <li>Quem cuida do servidor põe no arquivo <code>laravel/.env</code>, junto das outras linhas abaixo. <strong>Nunca mande o token por WhatsApp ou e-mail.</strong></li>
          </Lista>
          <Copiar texto={envTeste} rotulo="Copiar" bloco />
          <Lista inicio={3}>
            <li>Depois, no servidor: <code>php artisan optimize</code> e <code>php artisan queue:restart</code> (o <code>deploy/deploy.sh</code> já faz os dois).</li>
            <li>Volte aqui e clique em <strong>Testar conexão</strong> (acima): deve aparecer o nome da conta e "conta de teste".</li>
          </Lista>
        </>
      ),
    },
    {
      titulo: 'Aviso de pagamento (webhook)', resumo: 'O Mercado Pago avisa o sistema na hora em que a cliente paga.', feito: !!s.credenciais.segredo && !!s.ultimoAviso,
      corpo: (
        <>
          <Lista>
            <li>Na aplicação, abra <Caminho>Webhooks → Configurar notificações</Caminho>. (Ajuda: <Externo href={MP.webhooks}>como funcionam os webhooks</Externo>.)</li>
            <li>Em <strong>URL para teste</strong> (e depois em <strong>URL de produção</strong>), cole este endereço:</li>
          </Lista>
          <Copiar texto={s.urlAviso} rotulo="Copiar endereço" />
          {!s.urlAvisoHttps && <Alert severity="error" sx={{ my: 1 }}>O endereço precisa começar com <strong>https://</strong>. Ajuste o <code>APP_URL</code> do servidor; o Mercado Pago não chama endereço sem https.</Alert>}
          <Lista inicio={3}>
            <li>Em eventos, marque <strong>Order (Mercado Pago)</strong> e salve.</li>
            <li>Copie a <strong>Assinatura secreta</strong> que aparece na tela e ponha no servidor como <code>MP_WEBHOOK_SECRET</code>. Ela prova que o aviso veio mesmo do Mercado Pago.</li>
            <li>Use o botão <strong>Simular notificação</strong> do Mercado Pago. Em "Último aviso", acima, deve aparecer o horário. Se aparecer <strong>aviso recusado</strong>, a assinatura secreta do servidor não é a da tela.</li>
          </Lista>
        </>
      ),
    },
    {
      titulo: 'Fila e conferência automática', resumo: 'Os processos que atualizam os pagamentos rodando no servidor.', feito: conferindo,
      corpo: (
        <Lista>
          <li>No servidor, com o arquivo <code>laravel/deploy/ecosystem.config.cjs</code>: <code>pm2 start laravel/deploy/ecosystem.config.cjs</code> e depois <code>pm2 save</code>. Sobem a <strong>fila</strong> (processa os avisos) e o <strong>agendador</strong> (confere os pagamentos a cada 10 minutos, mesmo que um aviso se perca).</li>
          <li>Confira com <code>bash laravel/deploy/verificar.sh</code>: ele aponta o que falta (fila, credenciais, https, ambiente).</li>
          <li>Em "Conferência", acima, deve aparecer "em dia" em até 10 minutos.</li>
        </Lista>
      ),
    },
    {
      titulo: 'Testar com contas de teste', resumo: 'Um pagamento de teste do link ao painel, sem dinheiro de verdade.', feito: real && s.ambiente === 'teste' && s.totalCobrancas > 0 ? true : s.ambiente === 'producao' ? true : false,
      corpo: (
        <Lista>
          <li>Crie um <strong>comprador de teste</strong> em <Externo href={MP.contasTeste}>contas de teste</Externo> (na aplicação, <Caminho>Contas de teste → Criar conta</Caminho>). Guarde o usuário e a senha.</li>
          <li>Ligue o pagamento online em "Como a loja recebe" (o modo de teste não cobra ninguém).</li>
          <li>No painel, abra um pedido com frete definido e clique em <strong>Gerar link de pagamento</strong>. Abra o link numa janela anônima.</li>
          <li>Pague com cartão usando os <Externo href={MP.cartoesTeste}>cartões de teste</Externo>, entrando com o comprador de teste. Com o nome do titular indicado na lista de cartões, dá para simular aprovado e recusado.</li>
          <li>Confira: o pedido fica <strong>Pago</strong>, aparece em <Link href="/painel/pagamentos">Pagamentos recebidos</Link> e, se "Confirmar a venda sozinho" estiver ligado, o pedido é confirmado sozinho. Teste também um <strong>estorno</strong> pelo quadro Pagamento online do pedido.</li>
        </Lista>
      ),
    },
    {
      titulo: 'Passar para produção', resumo: 'Credenciais de produção, aviso de produção e MP_AMBIENTE=producao.', feito: real && s.ambiente === 'producao' && !!s.credenciais.token && !!s.credenciais.segredo,
      corpo: (
        <>
          <Lista>
            <li>Na aplicação, abra <Caminho>Credenciais de produção → Ativar credenciais</Caminho>. O Mercado Pago pede o ramo do negócio e o site: informe o endereço da loja.</li>
            <li>Copie o <strong>Access Token de produção</strong>. Em <Caminho>Webhooks</Caminho>, confira a <strong>URL de produção</strong> (o mesmo endereço do passo do aviso) e copie a <strong>assinatura secreta de produção</strong>.</li>
            <li>No servidor, troque estas linhas no <code>.env</code> e rode <code>bash laravel/deploy/deploy.sh</code>:</li>
          </Lista>
          <Copiar texto={envProducao} rotulo="Copiar" bloco />
          <Lista inicio={4}>
            <li>Rode <code>bash laravel/deploy/verificar.sh</code> e clique em <strong>Testar conexão</strong> aqui: agora sem "conta de teste".</li>
            <li>Ao trocar a assinatura secreta, dá para manter a antiga por uns dias em <code>MP_WEBHOOK_SECRET_ANTERIOR</code>, para nenhum aviso se perder na troca.</li>
          </Lista>
        </>
      ),
    },
    {
      titulo: 'Ligar e escolher como a loja recebe', resumo: 'Pix, cartão, parcelas e confirmação automática, nesta página.', feito: ligado,
      corpo: (
        <Lista>
          <li>Em "Como a loja recebe", acima: ligue o pagamento online, marque <strong>Pix</strong> e <strong>Cartão</strong>, defina o tempo de validade de cada um e as <strong>parcelas</strong> (e até quantas sem juros, se a loja assumir os juros).</li>
          <li><strong>Confirmar a venda sozinho quando a compra é paga</strong>: com isso ligado, o pedido pago é confirmado sozinho e a baixa do estoque acontece na hora.</li>
          <li><strong>Pagar agora</strong> para a cliente: mostra o botão depois de enviar a sacola e em Minha conta. Desligado, só pelo link que a vendedora manda.</li>
          <li>Defina <strong>quem pode estornar</strong> (só o gestor, ou também a vendedora nos pedidos dela).</li>
        </Lista>
      ),
    },
    {
      titulo: 'Primeiro pagamento real', resumo: 'R$ 1 com Pix, conferido no painel e estornado, antes de mandar para as clientes.', feito: real && s.ambiente === 'producao' && s.totalCobrancas > 0,
      corpo: (
        <Lista>
          <li>Faça um pedido de teste com uma peça barata (ou ajuste o valor para R$ 1) e gere o link.</li>
          <li>Pague com Pix pelo seu celular. Em segundos o pedido fica <strong>Pago</strong> e chega a notificação de pagamento aprovado.</li>
          <li>Confira em <Link href="/painel/pagamentos">Pagamentos recebidos</Link> o valor, a tarifa e o líquido; estorne pelo quadro do pedido e veja o estorno chegar.</li>
          <li>Pronto: avise a equipe que os links de pagamento estão liberados.</li>
        </Lista>
      ),
    },
  ];
  const primeiroFalta = passos.findIndex(p => p.feito !== true);
  const [aberto, setAberto] = useState<number | false>(primeiroFalta === -1 ? false : primeiroFalta);
  const feitos = passos.filter(p => p.feito === true).length;

  return (
    <Box sx={{ display: 'grid', gap: 1.5 }}>
      <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', gap: 2, flexWrap: 'wrap' }}>
        <Typography component="h2" variant="h6">Passo a passo para ligar o Mercado Pago</Typography>
        <Chip size="small" label={`${feitos} de ${passos.length} feitos`} color={feitos === passos.length ? 'success' : 'default'} />
      </Stack>
      <Typography variant="body2" color="text.secondary">Do zero até a primeira venda. Os passos com ✓ o sistema já confirmou sozinho; os outros são marcados quando o servidor perceber.</Typography>
      <Box>
        {passos.map((p, i) => (
          <Accordion key={p.titulo} expanded={aberto === i} onChange={(_, sim) => setAberto(sim ? i : false)} disableGutters elevation={0}
            sx={{ bgcolor: 'transparent', borderBottom: 1, borderColor: 'divider', '&:before': { display: 'none' } }}>
            <AccordionSummary expandIcon={<ExpandMore />} sx={{ px: 0.5, '& .MuiAccordionSummary-content': { alignItems: 'center', gap: 1.5, my: 1.25 } }}>
              {p.feito === true ? <CheckCircle sx={{ color: 'success.main' }} /> : <Box sx={{ position: 'relative', display: 'grid', placeItems: 'center' }}><RadioButtonUnchecked sx={{ color: i === primeiroFalta ? 'secondary.main' : 'text.disabled' }} /><Box component="span" sx={{ position: 'absolute', fontSize: 11, fontWeight: 700, color: i === primeiroFalta ? 'secondary.main' : 'text.secondary' }}>{i + 1}</Box></Box>}
              <Box sx={{ minWidth: 0 }}>
                <Typography sx={{ fontWeight: 600, lineHeight: 1.3 }}>{p.titulo}{i === primeiroFalta && <Chip size="small" label="Próximo" color="secondary" sx={{ ml: 1, height: 20, fontSize: 11 }} />}</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.35 }}>{p.resumo}</Typography>
              </Box>
            </AccordionSummary>
            <AccordionDetails sx={{ px: { xs: 0.5, sm: 5 }, pb: 2.5, fontSize: 14, color: 'text.primary' }}>{p.corpo}</AccordionDetails>
          </Accordion>
        ))}
      </Box>

      <Box sx={{ mt: 1, borderRadius: 2, bgcolor: 'marca.creme', p: 2 }}>
        <Typography sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 0.75, mb: 1 }}><WarningAmber fontSize="small" color="secondary" />Se algo não funcionar</Typography>
        <Box component="dl" sx={{ m: 0, display: 'grid', gap: 1, fontSize: 14, '& dt': { fontWeight: 600 }, '& dd': { m: 0, color: 'text.secondary' } }}>
          <Box><dt>"Aviso recusado" na saúde da integração</dt><dd>A <code>MP_WEBHOOK_SECRET</code> do servidor é diferente da assinatura secreta da tela de Webhooks (cuidado: teste e produção têm assinaturas diferentes).</dd></Box>
          <Box><dt>O Pix não é gerado</dt><dd>Falta chave Pix na conta do Mercado Pago, ou a cliente não tem e-mail na ficha (a página pede o e-mail nesse caso).</dd></Box>
          <Box><dt>"Testar conexão" falha</dt><dd>Token copiado errado ou de outra conta. Copie de novo o Access Token da aplicação e rode <code>php artisan optimize</code>.</dd></Box>
          <Box><dt>"Aviso do ambiente errado"</dt><dd>O token é de produção e o <code>MP_AMBIENTE</code> diz teste (ou o contrário). Deixe os dois iguais.</dd></Box>
          <Box><dt>Pagou e o pedido não mudou</dt><dd>A conferência resolve em até 10 minutos. Se "Conferência" estiver parada, o agendador não está rodando (PM2 <code>dcerutti-agenda</code>). Dá para abrir o pedido e usar "Conferir no Mercado Pago".</dd></Box>
        </Box>
        <Typography variant="body2" sx={{ mt: 1.5 }}>Documentação oficial: <Externo href={MP.documentacao}>Mercado Pago Developers</Externo>.</Typography>
      </Box>
    </Box>
  );
}
