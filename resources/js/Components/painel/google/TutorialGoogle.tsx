import { useState, type ReactNode } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Link, Stack, Typography } from '@mui/material';
import { ContentCopy, ExpandMore, OpenInNew } from '@mui/icons-material';

const G = {
  projeto: 'https://console.cloud.google.com/projectcreate',
  inicio: 'https://console.cloud.google.com/auth/overview',
  marca: 'https://console.cloud.google.com/auth/branding',
  publico: 'https://console.cloud.google.com/auth/audience',
  clientes: 'https://console.cloud.google.com/auth/clients',
};

function Copiar({ texto }: { texto: string }) {
  const [ok, setOk] = useState(false);
  const copiar = async () => { try { await navigator.clipboard.writeText(texto); setOk(true); setTimeout(() => setOk(false), 2000); } catch { setOk(false); } };
  return (
    <Stack component="span" direction="row" useFlexGap sx={{ display: 'flex', my: 0.5, flexWrap: 'wrap', gap: 1, alignItems: 'center' }}>
      <Box component="code" sx={{ wordBreak: 'break-all', px: 1, py: 0.5, borderRadius: 1, bgcolor: 'action.hover', fontSize: 13 }}>{texto}</Box>
      <Button size="small" onClick={copiar} startIcon={<ContentCopy sx={{ fontSize: 14 }} />}>{ok ? 'Copiado' : 'Copiar'}</Button>
    </Stack>
  );
}

/** Abre a tela certa do Google em outra aba. */
const Abrir = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} target="_blank" rel="noopener noreferrer" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.4, fontWeight: 600 }}>{children}<OpenInNew sx={{ fontSize: 14 }} /></Link>
);
/** Nome do botão ou campo como aparece no Google; o painel deles mistura português e inglês. */
const B = ({ pt, en }: { pt: string; en?: string }) => <><strong>{pt}</strong>{en && <Box component="span" sx={{ color: 'text.secondary' }}> ({en})</Box>}</>;
const Lista = ({ children }: { children: ReactNode }) => (
  <Box component="ol" sx={{ m: 0, pl: 2.5, display: 'grid', gap: 1.25, fontSize: 14, lineHeight: 1.6, '& li::marker': { fontWeight: 700, color: 'secondary.main' } }}>{children}</Box>
);

/** Passo a passo para criar as credenciais no Google, clique a clique, e os erros mais comuns. */
export function TutorialGoogle({ retorno, origem, loja, pronto, ligado }: { retorno: string; origem: string; loja: string; pronto: boolean; ligado: boolean }) {
  const [aberto, setAberto] = useState<number | null>(ligado ? null : pronto ? 5 : 0);
  const dominio = new URL(origem).hostname.replace(/^www\./, '');
  const passos: { titulo: string; corpo: ReactNode }[] = [
    { titulo: 'Criar o projeto', corpo: <Lista>
      <li>Abra <Abrir href={G.projeto}>Novo projeto</Abrir> e entre com a conta Google da loja (um Gmail comum serve). Use sempre essa mesma conta nos próximos passos.</li>
      <li>Se for o primeiro acesso, o Google pede o país e o aceite dos termos: aceite e continue. Este login não exige cartão; se aparecer "Teste gratuito" ou "Ativar faturamento", ignore.</li>
      <li>Em <B pt="Nome do projeto" en="Project name" />, escreva:<Copiar texto="Login da loja" /></li>
      <li>Em <B pt="Local" en="Location" />, deixe como está. Clique em <B pt="Criar" en="Create" /> e espere uns 30 segundos.</li>
      <li>No alto da página, ao lado de "Google Cloud", clique no seletor de projetos e escolha <strong>Login da loja</strong>. Confira esse nome no alto em todos os passos.</li>
    </Lista> },
    { titulo: 'Apresentar a loja ao Google', corpo: <Lista>
      <li>Abra <Abrir href={G.inicio}>Google Auth Platform</Abrir>. Se aparecer "ainda não configurado", clique em <B pt="Começar" en="Get started" />. Se não aparecer, esta parte já foi feita: vá ao passo 3.</li>
      <li><B pt="Informações do app" en="App information" />: em <B pt="Nome do app" en="App name" /> use o texto abaixo; em <B pt="E-mail para suporte do usuário" en="User support email" /> escolha o e-mail da lista. Clique em <B pt="Próxima" en="Next" />.<Copiar texto={loja} /></li>
      <li><B pt="Público-alvo" en="Audience" />: marque <B pt="Externo" en="External" />, para qualquer pessoa com conta Google poder entrar. Não use "Interno" nem "Pessoal". Clique em <B pt="Próxima" en="Next" />.</li>
      <li><B pt="Informações de contato" en="Contact information" />: escreva o seu e-mail e clique em <B pt="Próxima" en="Next" />.</li>
      <li><B pt="Concluir" en="Finish" />: marque que concorda com a política, clique em <B pt="Continuar" en="Continue" /> e em <B pt="Criar" en="Create" />.</li>
    </Lista> },
    { titulo: 'Informar o site e a política de privacidade', corpo: <Lista>
      <li>Abra <Abrir href={G.marca}>Branding</Abrir> (no menu da esquerda, "Branding" ou "Marca").</li>
      <li><strong>Não envie logotipo:</strong> com logotipo, o Google exige uma verificação. O login funciona sem ele.</li>
      <li>Em <B pt="Domínios autorizados" en="Authorized domains" />, clique em <B pt="Adicionar domínio" en="Add domain" /> e cole só o domínio, sem https:<Copiar texto={dominio} /></li>
      <li>Em <B pt="Página inicial do aplicativo" en="Application home page" />:<Copiar texto={origem} /></li>
      <li>Em <B pt="Link da Política de Privacidade" en="Privacy policy link" />:<Copiar texto={`${origem}/privacidade`} /></li>
      <li>Em <B pt="Link dos Termos de Serviço" en="Terms of service link" />:<Copiar texto={`${origem}/termos`} /></li>
      <li>Clique em <B pt="Salvar" en="Save" />.</li>
    </Lista> },
    { titulo: 'Criar o ID do cliente e a chave secreta', corpo: <>
      <Lista>
        <li>Abra <Abrir href={G.clientes}>Clientes</Abrir> e clique em <B pt="Criar cliente" en="Create client" />, no alto.</li>
        <li>Em <B pt="Tipo de aplicativo" en="Application type" />, escolha <B pt="Aplicativo da Web" en="Web application" />. Os outros campos só aparecem depois disso.</li>
        <li>Em <B pt="Nome" en="Name" />, escreva qualquer nome, por exemplo "Site". As clientes não veem.</li>
        <li><B pt="Origens JavaScript autorizadas" en="Authorized JavaScript origins" />: <strong>deixe vazio</strong>.</li>
        <li>Mais abaixo, em <B pt="URIs de redirecionamento autorizados" en="Authorized redirect URIs" />, clique em <B pt="Adicionar URI" en="Add URI" /> e cole exatamente, sem barra no fim:<Copiar texto={retorno} /></li>
        <li>Clique em <B pt="Criar" en="Create" />. Abre uma janela com o <B pt="ID do cliente" en="Client ID" /> e a <B pt="Chave secreta do cliente" en="Client secret" />.</li>
        <li><strong>Não feche a janela ainda.</strong> Copie os dois ou clique em <B pt="Fazer o download do JSON" en="Download JSON" />: a chave secreta só aparece inteira nessa hora.</li>
      </Lista>
      <Alert severity="info" sx={{ mt: 2 }}>Fechou sem copiar? Em Clientes, clique no nome do cliente e em <B pt="Adicionar chave secreta" en="Add secret" />. Copie a chave nova.</Alert>
    </> },
    { titulo: 'Publicar o aplicativo', corpo: <Lista>
      <li>Abra <Abrir href={G.publico}>Público-alvo</Abrir>.</li>
      <li>Em <B pt="Status da publicação" en="Publishing status" />, se estiver <B pt="Teste" en="Testing" />, clique em <B pt="Publicar aplicativo" en="Publish app" /> e confirme.</li>
      <li>O status deve mudar para <B pt="Em produção" en="In production" />. A loja só pede nome e e-mail: não peça outras permissões em "Acesso a dados".</li>
    </Lista> },
    { titulo: 'Colar aqui, testar e ligar', corpo: <Lista>
      <li>Nesta página, cole o <strong>ID do cliente</strong>. Ele termina com <code>.apps.googleusercontent.com</code>.</li>
      <li>Cole a <strong>Chave secreta do cliente</strong>. Ela costuma começar com <code>GOCSPX-</code>. No arquivo JSON, são os valores de <code>client_id</code> e <code>client_secret</code>, sem as aspas.</li>
      <li>Clique em <strong>Salvar</strong> e depois em <strong>Testar credenciais</strong>. A resposta certa é "O Google reconheceu o ID e a chave secreta".</li>
      <li>Marque <strong>Login com Google ligado</strong> e salve de novo.</li>
      <li>Abra uma janela anônima, vá ao endereço abaixo e toque em "Continuar com o Google", com um e-mail que não seja da equipe (a equipe só entra se você liberar):<Copiar texto={`${origem}/entrar`} /></li>
    </Lista> },
  ];
  const erros: [string, ReactNode][] = [
    ['Erro 400: redirect_uri_mismatch', <>O endereço do passo 4 está diferente. Abra o cliente em <Abrir href={G.clientes}>Clientes</Abrir> e compare letra por letra: https, sem www, sem barra no fim, em "URIs de redirecionamento" e não em "Origens JavaScript". A correção pode levar de 5 minutos a algumas horas para valer.</>],
    ['"O Google recusou as credenciais" ou Erro 401: invalid_client', 'O ID ou a chave foi copiado pela metade, ou a chave é de outro cliente. Crie uma chave nova (passo 4) e cole os dois de novo.'],
    ['Erro 403: org_internal', <>O público ficou como Interno. Em <Abrir href={G.publico}>Público-alvo</Abrir>, mude para Externo.</>],
    ['Erro 403: access_denied', 'O aplicativo ainda está em teste. Faça o passo 5.'],
    ['"Você não tem permissão" ou a tela abre vazia', 'O projeto ou a conta Google no alto da página é outro. Escolha a conta da loja e o projeto "Login da loja". Contas de empresa ou escola podem ter a criação de projetos bloqueada: use um Gmail comum.'],
    ['"A equipe entra com e-mail e senha"', 'O login funcionou, mas esse e-mail é de alguém da equipe. Marque "A equipe também pode entrar pelo Google" ou teste com outro e-mail.'],
  ];
  return (
    <>
      <Typography component="h2" variant="h6">Passo a passo no Google</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Leva uns 15 minutos, de preferência no computador. Deixe esta página aberta numa aba e o Google em outra. Entre parênteses está o nome em inglês, porque algumas telas do Google não são traduzidas, e os nomes em português podem variar um pouco.</Typography>
      {!/^(https:\/\/|http:\/\/localhost[:/])/.test(retorno) && <Alert severity="warning" sx={{ mb: 2 }}>O Google só aceita endereços https (menos em localhost). Confira APP_URL no servidor.</Alert>}
      {passos.map((p, i) => (
        <Accordion key={p.titulo} expanded={aberto === i} onChange={(_, x) => setAberto(x ? i : null)} variant="outlined" disableGutters>
          <AccordionSummary expandIcon={<ExpandMore />}><Typography component="h3" sx={{ fontWeight: 600, fontSize: 15 }}>{i + 1}. {p.titulo}</Typography></AccordionSummary>
          <AccordionDetails>
            {p.corpo}
            {i < passos.length - 1 && <Button size="small" variant="outlined" onClick={() => setAberto(i + 1)} sx={{ mt: 2 }}>Feito, ir para o passo {i + 2}</Button>}
          </AccordionDetails>
        </Accordion>
      ))}
      <Typography component="h2" variant="h6" sx={{ mt: 3, mb: 1 }}>Deu erro?</Typography>
      <Box component="dl" sx={{ m: 0, fontSize: 14, lineHeight: 1.6 }}>
        {erros.map(([t, c]) => <Box key={t} sx={{ py: 1.25, borderTop: 1, borderColor: 'divider' }}><Box component="dt" sx={{ fontWeight: 600 }}>{t}</Box><Box component="dd" sx={{ m: 0, color: 'text.secondary' }}>{c}</Box></Box>)}
      </Box>
      <Alert severity="info" sx={{ mt: 2 }}>Quem já tem conta com o mesmo e-mail entra uma vez com a senha para ligar o Google. Assim ninguém assume a conta de outra pessoa.</Alert>
    </>
  );
}
