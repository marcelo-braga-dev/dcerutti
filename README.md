# D'Cerutti — Catálogo e Gestão de Vendas

Catálogo online da **D'Cerutti** (Maravilha/SC, "O básico aconchego"), loja de roupas Hering, Hering Sports e Hering Intimates, com painel interno para gestor e vendedores.

O cliente navega pelo catálogo, monta uma sacola e envia o pedido — ou um **condicional** (provar em casa) — direto para o WhatsApp do seu vendedor. A loja acompanha pedidos, clientes, metas, estoque e lucro pelo painel.

> **Estado atual (30/11/2026):** o sistema é o app **Laravel**, na raiz do repositório (estrutura padrão do Laravel). A versão em Next.js foi migrada (ver [29 · Migração para Laravel](docs/29-migracao-laravel.md)) e removida do repositório; o histórico dela fica no git. O que falta para a produção: [31 · Plano de lançamento](docs/31-plano-lancamento.md).

## Stack

| Camada | Tecnologia |
|---|---|
| Back-end | Laravel 13 (PHP 8.4) |
| Front-end | Inertia 3 + React 19 + TypeScript + MUI |
| Banco de dados | MariaDB 10.11 (MySQL no desenvolvimento, pelo Sail) |
| Fotos | Imagick (WebP em 400, 800 e 1600 px); arquivos no próprio servidor (`storage/app/public`, servidos em `/arquivos`) |
| Pagamento online | Mercado Pago (Pix e cartão por link) |
| Testes | PHPUnit (feature) + Playwright (ponta a ponta) |

## Início rápido

```bash
cp .env.example .env                 # ajuste o banco e a SEED_SENHA dos usuários de teste
composer install && npm install
./vendor/bin/sail up -d              # app em http://localhost:8000, MySQL na 3308
./vendor/bin/sail artisan migrate
npm run build                        # ou npm run dev
```

| Entrar como | E-mail |
|---|---|
| Gestor | gestor@dcerutti.local |
| Vendedora | ana@dcerutti.local |
| Cliente | cliente@dcerutti.local |

Testes: `./vendor/bin/sail artisan test --compact` (PHPUnit) e `npm run test:e2e` (ponta a ponta contra o app rodando; na primeira vez, `npx playwright install chromium`). Deploy no servidor: `bash deploy/deploy.sh`.

Os documentos de 01 a 28 descrevem as regras de negócio (continuam valendo) e citam a implementação antiga em Next.js; a implementação atual está nos documentos 29 a 31 e no código.

## Documentação

| Documento | Conteúdo |
|---|---|
| [01 · Visão geral](docs/01-visao-geral.md) | Negócio, usuários, escopo e glossário |
| [02 · Requisitos](docs/02-requisitos.md) | Funcionalidades, regras de negócio e requisitos não funcionais |
| [03 · Arquitetura](docs/03-arquitetura.md) | Stack, estrutura de pastas, cache, fotos e vídeos e padrões de código |
| [04 · Banco de dados](docs/04-banco-de-dados.md) | Modelo de dados (MariaDB) e consultas importantes |
| [05 · Fluxos](docs/05-fluxos.md) | Pedido, condicional, seleção e venda na loja, convite, estoque, fotos e vídeos, expiração, senha e LGPD |
| [06 · Permissões](docs/06-permissoes.md) | Papéis e matriz de acesso |
| [07 · Ambiente e deploy](docs/07-ambiente-e-deploy.md) | Instalação local, variáveis, scripts, o servidor atual e o deploy |
| [08 · Migração do protótipo](docs/08-migracao-do-prototipo.md) | Como os dados do protótipo foram importados |
| [09 · Roadmap](docs/09-roadmap.md) | O que está pronto e o que falta |
| [10 · Decisões](docs/10-decisoes.md) | Registro de decisões (D-01 a D-33) e pendências |
| [11 · Identidade visual](docs/11-identidade-visual.md) | Cores, tipografia, componentes e tom |
| [12 · Guia de uso](docs/12-guia-de-uso.md) | Passo a passo para gestor, vendedores e clientes |
| [13 · Guia do desenvolvedor](docs/13-guia-do-desenvolvedor.md) | Convenções, receitas e armadilhas |
| [14 · Testes](docs/14-testes.md) | Seed completo, unidade, integração e ponta a ponta: o que é testado e como rodar |
| [15 · Operação e suporte](docs/15-operacao.md) | Deploy, backup, restauração e problemas comuns |
| [16 · Plano de atualizações](docs/16-plano-de-atualizacoes.md) | Histórico: análise de 02/10/2026 (correções críticas, estrutura e roadmap) |
| [17 · Go-live](docs/17-go-live.md) | Histórico: análise de 07/10/2026, substituída pela 19 |
| [18 · Auditoria](docs/18-auditoria.md) | 40 problemas de bugs, usabilidade e coerência e a situação de cada um |
| [19 · Lançamento](docs/19-lancamento.md) | O que falta para lançar: bloqueadores, andamento, passo a passo da virada e plano até 28/10 |
| [20 · Cupons](docs/20-cupons.md) | Cupons de desconto: regras, telas e fases |
| [21 · Histórico do cliente](docs/21-historico-do-cliente.md) | Navegação e interesse das clientes, o que a equipe vê e a retenção |
| [22 · Caixa](docs/22-caixa.md) | Caixa da loja física (D-23) |
| [23 · Sugestões](docs/23-selecoes.md) | Sugestões para você: peças escolhidas pelo vendedor para a cliente (D-27) |
| [24 · Acompanhamento da equipe](docs/24-acompanhamento-da-equipe.md) | Login, presença e ações da equipe (D-26) |
| [25 · Importação de estoque](docs/25-importacao-de-estoque.md) | Planilha de estoque como padrão do catálogo |
| [26 · Atendimento e Vitrines](docs/26-atendimento-e-vitrines.md) | Números da loja, atendimento online, envio de peças, vitrines e pós-venda |
| [27 · Pagamento online (Mercado Pago)](docs/27-pagamento-online-mercado-pago.md) | Análise e plano da integração: link de pagamento, Pix, cartão, webhook, estorno (proposta) |
| [28 · Pagamento online: revisão](docs/28-pagamento-online-revisao.md) | Achados da revisão, o que confirmar no sandbox, checklist da produção e evoluções |
| [29 · Migração para Laravel](docs/29-migracao-laravel.md) | Como o sistema foi levado para Laravel + Inertia, fases e roteiro da virada no servidor |
| [30 · Visual da loja](docs/30-redesign-loja.md) | Redesenho da loja e do menu do painel |
| [31 · Plano de lançamento](docs/31-plano-lancamento.md) | Análise completa, ondas de melhoria, etapas do pedido, checkout e rodízio de clientes |
| [33 · WhatsApp integrado](docs/33-whatsapp.md) | Conversas dentro do painel com GOWA: possibilidades, telas, regras, arquitetura, fases e decisões da loja |
| [CHANGELOG](CHANGELOG.md) | Histórico de versões |
