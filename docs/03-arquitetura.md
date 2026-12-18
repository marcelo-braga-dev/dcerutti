# 03 · Arquitetura

## Visão geral

Uma única aplicação **Next.js** serve a loja (hoje restrita a clientes logados) e o painel interno. Não há API separada: páginas e ações rodam no servidor Next.js e acessam o MariaDB via Prisma.

```
Navegador (cliente / vendedor / gestor)
        │
        ▼
Nginx (HTTPS) → Next.js (PM2, VPS própria)
 ├─ (loja)    páginas da loja, exigem login (catálogo privado)
 ├─ (painel)  páginas dinâmicas, protegidas por papel
 ├─ Server Actions  → validação Zod → exigirPapel() → Prisma
 └─ Better Auth     → sessões em cookie
        │                         │
        ▼                         ▼
  MariaDB 10.11 (VPS)       armazenamento/ (fotos e vídeos, no servidor)
                               SMTP (recuperação de senha e avisos de pedido)
```

A sacola e a geração da imagem do pedido rodam no navegador. O WhatsApp é aberto por link `api.whatsapp.com/send` com o texto pronto (o `wa.me` estraga emojis no redirecionamento, D-19) — não há integração com a API do WhatsApp. E-mails saem por SMTP (`nodemailer`) depois da resposta (`after()`), e uma falha no envio nunca derruba o pedido.

## Stack

| Uso | Biblioteca | Observação |
|---|---|---|
| Framework | `next` 16 (App Router, Turbopack), `react` 19, `typescript` | Node 22 LTS. No Next 16 o antigo `middleware.ts` chama-se `proxy.ts` |
| Banco | MariaDB 10.11 (servidor, Docker local e CI) | `utf8mb4` / `utf8mb4_unicode_ci`, fuso UTC |
| ORM | `prisma` 6 | Migrations em `prisma/migrations`. O Prisma 7+ exige driver adapter; migrar quando estabilizar |
| Autenticação | `better-auth` | Adapter Prisma; e-mail + senha; cadastro público desligado (contas criadas pelas nossas Server Actions) |
| Validação | `zod` 4 | Nas Server Actions |
| Formulários | `useActionState` do React + componentes próprios (`Formulario`, `Campo`) | Sem biblioteca: erros por campo e valores preservados vêm da própria action |
| Interface | `tailwindcss` 4 + componentes próprios em `src/components/ui` | Tokens da marca em `src/app/globals.css` ([Identidade visual](11-identidade-visual.md)) |
| Imagens e vídeos | `next/image` + `sharp`; `<video>` nativo | Arquivos em `armazenamento/`, servidos por `/arquivos/...` (D-13, D-29) |
| Datas | `Intl` nativo | Fuso America/Sao_Paulo em `src/lib/datas.ts` |
| E-mail | `nodemailer` | `SMTP_URL`; sem ele, a mensagem vai para o log (`src/server/email.ts`) |
| Testes | `vitest` (unidade e integração contra MariaDB), `@playwright/test` (ponta a ponta) | Ver [Testes](14-testes.md) |
| Qualidade | `eslint` (config do Next) | |
| Pacotes | `npm` | |

## Estrutura de pastas

```
.
├─ prisma/schema.prisma, migrations/   # modelo de dados (fonte da verdade)
├─ scripts/
│  ├─ importar-prototipo.ts           # catálogo + custos + logo/fotos do protótipo
│  ├─ seed.ts                         # usuários de desenvolvimento
│  ├─ seed-completo.ts, seed/         # seed com todas as tabelas e variações (testes)
│  ├─ preparar-banco-teste.ts         # recria um banco test_* com o seed completo
│  ├─ criar-gestor.ts                 # primeiro gestor em produção
│  ├─ manutencao-historico-cliente.ts # cron: retenção do histórico e aviso de sacola parada
│  ├─ guardar-fotos-originais.ts, fotos-cache.ts, migrar-fotos.ts   # fotos da Hering → servidor
│  └─ reduzir-fotos-teste.ts          # só no ambiente de teste
├─ prototipo/                         # index.html e loja.html originais (só referência)
├─ deploy/                            # PM2, Nginx, deploy.sh, backup, app.sh/pm2.sh, scripts da produção
├─ docker-compose.yml                 # MariaDB local na porta 3307
├─ tests/unit, tests/integracao, tests/e2e
└─ src/
   ├─ proxy.ts                        # sem cookie de sessão → /entrar (painel e minha-conta)
   ├─ app/
   │  ├─ (conta)/entrar, cadastro     # login e cadastro (com convite ?v=)
   │  ├─ (conta)/esqueci-senha, redefinir-senha
   │  ├─ privacidade/                 # política de privacidade (LGPD)
   │  ├─ p/[chave]/ (page, cartao.jpg)  # pedido público assinado e o cartão da prévia no WhatsApp (D-20)
   │  ├─ (loja)/                      # layout exige login enquanto o catálogo for privado
   │  │  ├─ page.tsx                  # home
   │  │  ├─ catalogo/                 # filtros na URL
   │  │  ├─ produto/[referencia]/
   │  │  ├─ sacola/                   # compra e condicional → WhatsApp
   │  │  └─ minha-conta/
   │  ├─ (caixa)/caixa/ (e vendas/)    # caixa da loja física, tela cheia, só equipe (D-23)
   │  ├─ (painel)/painel/             # layout exige vendedor ou gestor
   │  │  ├─ page.tsx                  # resumo e metas
   │  │  ├─ pedidos/ (lista, [id], novo)
   │  │  ├─ clientes/ (lista, novo, [id], [id]/historico)
   │  │  ├─ interesse/                # o que as clientes veem e procuram (docs/21)
   │  │  ├─ vendas/
   │  │  └─ resultados/ produtos/ vendedores/ configuracoes/   # só gestor (checado em cada página)
   │  ├─ api/auth/[...all], api/upload, api/saude   # saúde: para o monitor externo
   │  ├─ api/upload/video             # vídeo do produto, gravado em partes direto no disco (D-29)
   │  ├─ api/atividade                # histórico do cliente: lotes de eventos da loja (sendBeacon)
   │  └─ arquivos/[...caminho]        # serve fotos, vídeos (com Range) e os arquivos da marca de armazenamento/
   ├─ components/ui | loja | painel
   ├─ server/                         # só servidor ('server-only')
   │  ├─ db.ts, auth.ts, permissoes.ts, config.ts, site.ts, arquivos.ts
   │  ├─ notificacoes.ts              # notificações: notificar, verificações de hora em hora, sino (D-28)
   │  ├─ sugestoes.ts                 # sugestões de peças para a cliente (D-27)
   │  ├─ equipe.ts                    # acompanhamento da equipe: login, presença, ações (D-26)
   │  ├─ marca.ts                     # identidade visual em uso: cores, CSS do tema, logos, favicon (D-25)
   │  ├─ contas.ts                    # criação de conta (também usado pelos scripts)
   │  ├─ catalogo.ts                  # catálogo ativo em cache de memória
   │  ├─ pedidos.ts                   # criar / confirmar / editar / cancelar (transações)
   │  ├─ expiracao.ts                 # prazo vencido dos pendentes (marca; não cancela, D-17)
   │  ├─ email.ts, avisos.ts          # envio por SMTP e aviso de pedido à equipe
   │  ├─ link-pedido.ts, cartao-pedido.ts  # link público assinado do pedido e a imagem do cartão (sharp)
   │  ├─ navegacao.ts                 # histórico do cliente: grava eventos, sacola guardada, retenção, aviso de sacola parada
   │  ├─ historico.ts                 # histórico do PEDIDO (o que mudou em cada edição) — não confundir com navegacao.ts
   │  ├─ exclusao.ts                  # apaga do disco fotos, vídeos e capas que nada mais usa
   │  ├─ estoque.ts                   # ÚNICA porta de alteração de estoque (reservar, baixar, liberar, movimentar)
   │  ├─ erros.ts                     # ErroNegocio e gravar(): erros previsíveis viram mensagem
   │  ├─ limite.ts                    # limite de tentativas (login, cadastro, redefinição de senha)
   │  ├─ relatorios.ts                # metas, resultados, indicadores de estoque
   │  ├─ consultas/                   # LEITURAS das páginas, já com o escopo do usuário
   │  └─ acoes/                       # Server Actions (escritas): conta, pedidos, clientes, gestao, produtos
   └─ lib/                            # código puro compartilhado (testado em tests/unit)
      ├─ catalogo.ts                  # tipos + filtros do catálogo
      ├─ dinheiro.ts, datas.ts, telefone.ts, whatsapp.ts, imagens.ts, formulario.ts
      ├─ pedido.ts                    # totais, frete e prazo de expiração (compartilhado)
      ├─ url.ts                       # redirecionamento seguro (só caminhos internos)
      ├─ mensagem-pedido.ts           # mensagem do pedido da cliente ao vendedor (prévia e link usam a mesma)
      ├─ atividade.ts                 # histórico do cliente: aparelho, classificação do caminho, visitas, rankings
      ├─ identidade.ts                # cores do tema, CSS das mudadas, contraste (D-25)
      ├─ cpf.ts                       # máscara e dígitos verificadores do CPF (D-24)
      ├─ caixa.ts                     # caixa: preços com desconto, pagamentos, troco, comprovante, filtros (D-23)
      ├─ cores.ts                     # cor da peça, modelo (cores do mesmo produto) e tom da bolinha (D-21)
      ├─ rastro.ts                    # fila de eventos do navegador → /api/atividade
      └─ imagem-pedido.ts             # arte do pedido em canvas (navegador)
```

## Estratégia de renderização e cache

| Área | Modo | Motivo |
|---|---|---|
| Loja (home, catálogo, produto) | Renderizada por requisição; dados do catálogo em **cache de memória** (`src/server/catalogo.ts`, 5 min), invalidado por `invalidarCatalogo()` em toda alteração de produto, estoque ou reserva | Catálogo privado (D-09). ~600 produtos cabem em memória e filtrar em JS é instantâneo |
| Filtros do catálogo | `searchParams` na URL (`/catalogo?genero=feminino&tamanho=M`) | Link com filtro é compartilhável |
| Sacola | Client Component + `localStorage` | Ao abrir, `conferirSacola` confere preço e estoque e avisa o que mudou; ao enviar, preços vêm do banco |
| Envio do pedido | Server Action grava o pedido → navegador abre `api.whatsapp.com/send` (D-07, D-19); a sacola mostra antes a prévia da mensagem | |
| Histórico do cliente | `<Rastreador>` (Client Component no layout da loja) envia páginas, tempo, sacola e cliques em lote por `sendBeacon` | O layout não roda de novo a cada navegação e o prefetch renderiza páginas não abertas: contar no servidor daria errado ([21](21-historico-do-cliente.md)) |
| Painel | Server Components dinâmicos, com `loading.tsx` | Dados por usuário. Pendentes com prazo vencido aparecem marcados; nada é cancelado sozinho (D-17) |

> O cache de memória e o limite de tentativas valem para **um processo** Node (PM2 em modo fork, `deploy/ecosystem.config.cjs`). Se um dia rodar mais de um processo, trocar por cache compartilhado.

## Padrões de código

**Toda leitura de página passa por `src/server/consultas/`.** Cada função recebe o usuário e aplica o escopo (vendedor só vê o que é dele; consultas de gestor chamam `exigirGestor`). Páginas e componentes não importam `@/server/db`; uma regra do ESLint (`no-restricted-imports`) barra isso.

**Estoque só muda por `src/server/estoque.ts`**, sempre dentro de transação, com `UPDATE` condicional ou `SELECT … FOR UPDATE`.

**Toda escrita passa por uma Server Action, nesta ordem:**

```ts
'use server';
export async function confirmar(pedidoId: string, situacoes: ...) {
  const u = await exigirPapel(EQUIPE);        // 1. quem é (fora do try: o redirect não pode virar mensagem de erro)
  try {
    await garantirAcesso(u, pedidoId);         // 2. pode mexer nisso?
    await confirmarPedido(pedidoId, ...);      // 3. regra de negócio em transação
  } catch (e) { return { ok: false, erro: ... }; }
  revalidatePath('/painel', 'layout');
}
```

- Formulários: a action tem a assinatura `(estado, formData) => EstadoForm`; em erro devolve `falha(fd, erros)`, que traz as mensagens por campo e os valores digitados.
- Estoque sempre com `UPDATE ... WHERE estoque - reservado >= qtd` dentro de `db.$transaction`: duas pessoas não conseguem reservar a mesma última peça.
- Custo só é lido em `server/relatorios.ts`, `acoes/produtos.ts`, páginas de produtos/resultados (todas exigem gestor) e em `confirmarPedido` (gravação do custo no item).
- Valores `Decimal` do Prisma viram número só para exibir.
- Nomes de domínio em português; termos técnicos do framework em inglês.

## Autenticação

- **Better Auth** com e-mail + senha; tabelas `user`, `session`, `account`, `verification` (ver [Banco de dados](04-banco-de-dados.md)).
- Campo adicional `papel` no usuário: `cliente | vendedor | gestor`.
- Cadastro público cria sempre `cliente`. Vendedores e gestores são criados pelo gestor.
- `src/proxy.ts` só verifica se há cookie de sessão em `/painel` e `/minha-conta` (checagem rápida). A loja é protegida pelo próprio layout, que respeita a chave "Catálogo público". A verificação de **papel** acontece no servidor, em cada layout, página e Server Action; nunca confiar só no proxy. Detalhes em [Permissões](06-permissoes.md).
- Recuperação de senha por e-mail pelo Better Auth (`sendResetPassword`): link de uso único válido por 1 hora; redefinir encerra as sessões. O gestor também redefine a senha de vendedores e clientes pelo painel.
- Limite de tentativas em memória (`src/server/limite.ts`) no login, no cadastro e na redefinição; o Nginx soma um limite por IP nas rotas de conta.
- LGPD: o aceite da política fica em `user.aceitouPrivacidadeEm`; sem ele, o layout da loja leva a cliente a `/privacidade` antes de qualquer página, exceto Minha conta (para quem prefere excluir a conta).

## Imagens e vídeos

- Fotos ficam no próprio servidor, no disco `public` do Laravel (`storage/app/public`), fora do Git; `public/arquivos` é o link para ela (`php artisan storage:link`, configurado em `config/filesystems.php`). Decisão D-13.
- Caminho: `storage/app/public/produtos/<REFERENCIA>/<id>.webp`; URL pública `/arquivos/produtos/<REFERENCIA>/<id>.webp`, servida por `src/app/arquivos/[...caminho]/route.ts` com cache permanente (nomes nunca se repetem).
- Upload: o painel envia a foto para `/api/upload` (só gestor). O servidor confere pelo conteúdo que é imagem, gira conforme o EXIF, reduz para no máximo 1600 px e grava em WebP (`src/server/arquivos.ts`). Limite: 8 MB no app, 10 MB no Nginx.
- Vídeos (D-29): até 5 por produto, na tabela `produto_video` (url, capa, ordem), separada das fotos para a capa do produto, os cards e o pedido continuarem sendo foto. O painel (`components/painel/videos-produto.tsx`) envia o arquivo como corpo da requisição para `POST /api/upload/video?referencia=<REF>` (só gestor), com barra de progresso. `salvarVideoProduto` grava em partes direto no disco (nunca junta o vídeo na memória), corta em 100 MB e confere o formato pelo conteúdo: MP4/MOV (caixa `ftyp`, codec H.264, AV1 ou VP9 dentro do `moov`) ou WebM. Não há conversão (o servidor não tem ffmpeg): HEVC, padrão do iPhone, é recusado porque não toca em Android nem no Windows. MOV é gravado como `.mp4` (mesmo contêiner).
- Capa do vídeo: o navegador do gestor tira um quadro (perto de 1 s) num `<canvas>` e envia como foto por `/api/upload`, que converte para WebP. Sem capa (navegador que não abre o vídeo), a loja mostra o primeiro quadro do próprio vídeo (`#t=0.1`).
- `/arquivos` responde a pedidos por faixa (`Range`, status 206; `lerFaixa` em `server/arquivos.ts`): o navegador baixa o vídeo aos poucos e o Safari do iPhone não toca sem isso. A CSP tem `media-src 'self' blob:` (o `blob:` é para a capa no painel).
- Na loja, `components/loja/galeria.tsx` monta a lista primeira foto → vídeos → demais fotos. O vídeo toca sozinho, sem som e em repetição, só enquanto está na tela (miniatura escolhida no computador, posição do trilho no celular, tela cheia), com os controles nativos para som e tela cheia.
- Nginx: o limite geral é 10 MB; `location = /api/upload/video` libera 110 MB com `proxy_request_buffering off` (`deploy/nginx.conf`).
- `next/image` otimiza só `/arquivos/**`, `/ambiente/**` e o logo (`localPatterns`, sem query string).
- Fotos antigas da Hering/Dafiti: `npm run fotos:migrar` baixa todas para o servidor e atualiza produtos e pedidos (`--remover-quebradas` apaga as que não existem mais). Relatório em `storage/app/private/migracao-fotos/` (em `storage/app/public` só ficam foto e vídeo: é a pasta que a web entrega).
- Ambiente de teste: `npm run fotos:reduzir-teste -- --confirmar` troca as fotos por um conjunto pequeno e repetido (até 3 por categoria e gênero, 2 por produto) e apaga o resto do disco. Em 07/10/2026 isso levou o teste de 2.177 arquivos (210 MB) para 112 (7,9 MB). Nunca rodar em produção.
- Exclusão: o banco apaga em cascata fotos, tamanhos, custo e histórico de estoque do produto, mas não os arquivos. `src/server/exclusao.ts` apaga do disco as fotos, vídeos e capas que nenhum produto nem pedido usa mais; é chamado ao excluir um produto (Painel → Produtos → Excluir produto) e ao tirar fotos ou vídeos da lista na edição. Produto que já entrou em pedido não é excluído (`pedido_item` bloqueia): desative no catálogo.
- Backup: a pasta `storage/app/public` não entra no dump do banco; o backup diário guarda as duas coisas ([Operação](15-operacao.md)).
- Fotos originais da Hering: `npm run fotos:guardar-originais` baixa as fotos ainda existentes para um cache fora do projeto (`../fotos-originais`, ou `FOTOS_CACHE_DIR`), e `fotos:migrar` lê desse cache antes de tentar a internet. É assim que a produção recebe as fotos reais (L-01).
