# 34 · Fotos dos produtos

Meta: **nenhum produto sem foto**. Uma foto por produto basta. O sistema busca sozinho, põe direto o que é certo e deixa o resto para aprovar com um clique em **Catálogo → Fotos dos produtos** (`/painel/produtos/fotos`, gerente e gestor).

## Busca assistida (sem chave nenhuma)

A página lista os ativos sem foto (os que têm sugestão primeiro, depois os com mais estoque). Em cada cartão:

1. **G** (ou o botão **Google Imagens**) abre a busca de imagens já com marca + referência. Também há Bing, Mercado Livre, o código de barras e o nome.
2. Na busca, botão direito na foto → **Copiar imagem**.
3. De volta ao painel, **Ctrl+V** em qualquer lugar da página (fora de um campo). A foto vai para o produto ativo, entra nele na hora e o próximo produto fica ativo.

Também dá para **arrastar** a foto da outra aba para o cartão, ou colar o endereço dela. O servidor baixa só de endereços http(s) públicos, conferindo o IP (nunca da própria rede) e cada redirecionamento. Foto com menos de 300 px no menor lado é recusada, com o aviso para abrir a foto grande e copiar de novo. A foto colada fica registrada como "Escolhida na web" (`foto_candidata`, origem `manual`).

Quem busca é a pessoa, no navegador dela: o servidor não consulta buscadores. Uma busca automática na web só com chave de um serviço pago (abaixo, opcional).

## De onde vêm as fotos

| Fonte | Como acha | Entra |
|---|---|---|
| Loja da marca (Hering, Oh, Boy!, Elian, Acostamento; [docs/25](25-importacao-de-estoque.md#fotos-das-marcas)) | EAN, referência, modelo com a mesma cor | **direto**, se é a mesma peça; outra cor vai para a revisão |
| Outro produto do site | mesma referência sem a cor no fim | revisão |
| Colada na revisão (busca assistida) | quem revisa escolhe | direto |
| Busca automática na web (opcional, Brave ou SerpApi) | marca + referência; se não vier nada bom, o EAN | sempre revisão (nota até 89) |
| Envio em lote (painel) | nome da pasta ou do arquivo: referência, EAN, código interno, referência da loja | direto (padrão) ou revisão |

Cada sugestão tem uma **nota** de 0 a 100. Na web: 20 de base; +45 com o EAN ou a referência no título ou no endereço da página; +30 só com o modelo; +20 na loja da marca (+10 se só o nome da marca aparece); +5 com a cor; −15 se a foto tem menos de 400 px. Referência curta e só de números (2536) não conta: aparece por acaso em qualquer endereço. Facebook, Instagram, YouTube, TikTok e X ficam de fora.

## Quando busca

- Na fila, depois de cada importação de planilha com produtos novos.
- Todo dia às 4h30 (`Schedule::job(BuscarFotos)`).
- Pelo botão **Buscar fotos dos sem foto** (mostra o andamento).
- Por produto, no cartão da revisão, com outro texto.
- `php artisan fotos:sugerir [--limite=300] [--sem-web]`.

Entra na busca automática o produto sem foto, sem sugestão esperando e não buscado nos últimos 7 dias (na web, 21). Os ativos com mais estoque vêm primeiro. Cada busca fica em `busca_de_foto`.

## Revisão

Um cartão por produto: dados para conferir (referência, cor, tamanhos, EAN, estoque), os botões da busca assistida, o espaço para colar e as sugestões, da maior nota para a menor. A melhor sugestão já vem escolhida se a nota é 60 ou mais. Abas: **Sem foto** (todos os ativos sem foto) e **Com sugestões**.

- Clique escolhe uma; Ctrl/⌘ ou Shift escolhe várias (a primeira vira a capa).
- **Usar esta foto** põe no produto e tira as outras sugestões dele. **Nenhuma serve** recusa todas. A recusada não volta: o endereço e o conteúdo ficam guardados, sem o arquivo.
- **Usar as escolhidas** aprova de uma vez a escolha de cada cartão na tela.
- Atalhos: ↑↓ produto, G abre a busca de imagens, Ctrl+V cola a foto, ←→ ou 1–9 sugestão, Enter usa a sugestão, X recusa as sugestões, Z amplia, B busca sugestões com outro texto (só com a busca automática ligada).

## Envio em lote

Botão **Enviar pasta de fotos**: arraste a pasta do fornecedor (ou escolha a pasta ou as fotos). O navegador envia três fotos por vez, e cada uma acha o produto pelo caminho: `Lee/5501L/5501L_01.jpg`, `5501L (2).jpg`, `7900230173006.jpg`, `SC0T/SC0T_SC0TN10SI_09.jpg`. O código mais longo que casa vence. O que não achar produto fica numa lista para digitar a referência. Com **Pôr direto no produto** (padrão), a foto entra na hora, até 8 por produto.

`php artisan fotos:pendencias` gera a planilha de cada fornecedor com o que falta ([docs/25](25-importacao-de-estoque.md#fotos-das-marcas)).

## Busca automática na web (opcional)

No `.env`:

```
BUSCA_IMAGENS_PROVEDOR=brave     # ou serpapi
BUSCA_IMAGENS_CHAVE=...
BUSCA_IMAGENS_POR_DIA=100        # buscas automáticas por dia (a do painel, por produto, também conta)
```

- **Brave Search API** (api-dashboard.search.brave.com): plano Search, com imagens; US$ 5 de crédito por mês, cerca de 1.000 buscas.
- **SerpApi** (serpapi.com, Google Imagens): 250 buscas por mês grátis; US$ 25 por 1.000.
- A API de busca do Google (Custom Search) não aceita clientes novos e acaba em 01/01/2027.

Cada produto gasta 1 busca, ou 2 se a primeira não trouxer nada bom. Se a cota acabar ou a chave for recusada, o resto da rodada segue sem a web.

## Arquivos

- Sugestões: `storage/app/private/fotos-candidatas/<produtoId>/<sha1>.<ext>` e `-400.webp` (miniatura). Saem ao aprovar ou recusar, e a pasta sai ao excluir o produto.
- Aprovada: convertida como qualquer foto do produto (`armazenamento/produtos/<REF>/`, WebP até 1600 px, com 400 e 800 px).
- Tabelas: `foto_candidata` (origem, fonte, nota, motivo, situação, quem revisou) e `busca_de_foto`.
