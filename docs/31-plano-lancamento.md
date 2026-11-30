# 31. Plano para o lançamento em produção

Análise de 29/11/2026 de todo o sistema na versão Laravel (`laravel/`): 67 páginas (loja 10, conta 5, painel 43, caixa 2, públicas 6, erro 1), 189 testes de integração e a suíte ponta a ponta herdada do Next. Foi feita olhando o código, as telas reais (computador e celular, com fotos) e o que a operação na VPS exige. O objetivo é chegar a um lançamento **prático para a equipe, bonito e confiável para a cliente, e seguro para a loja**.

## 1. Veredito

O sistema está **funcionalmente completo** e acima do comum para uma loja deste porte:
- loja com catálogo, sacola, prove em casa e pedido pelo WhatsApp;
- painel com pedidos, clientes e metas;
- atendimento com fila e pós-venda;
- sugestões e vitrines;
- caixa da loja física;
- pagamento online revisado duas vezes;
- importação de estoque e relatórios de lucro.

A loja já ganhou o visual novo (docs/30) e o painel, o menu novo.

O que separa o sistema de um lançamento "top" são quatro frentes:

1. **Obrigações e segurança da operação:** dados legais da empresa na loja, páginas de trocas e privacidade completas, páginas de erro em português, CI do Laravel, e-mail real, monitoramento e backup testado.
2. **Acabamento do painel:** ele funciona, mas parece "sistema interno". Tem título repetido, confirmações com a janela nativa do navegador, listas longas sem densidade nem paginação e relatórios sem gráficos.
3. **Velocidade no celular:** as fotos têm até 1600 px e são usadas até em miniaturas de 56 px.
4. **Documentação da equipe** desatualizada: o "Como usar" ainda fala das abas antigas.

Nada disso exige reescrever. São cinco ondas de trabalho, e a primeira é a única que bloqueia o lançamento.

## 2. Diagnóstico por área

Gravidade: **B** bloqueia o lançamento · **I** importante para o lançamento · **M** melhoria logo depois.

### 2.1 Loja (cliente)

| # | Achado | Grav. |
|---|---|---|
| L1 | Rodapé sem razão social, CNPJ, endereço e canal de atendimento: o comércio eletrônico é obrigado a mostrar (Decreto 7.962/2013) | B |
| L2 | Não há página de **trocas e devoluções** nem de **direito de arrependimento** (7 dias na compra fora da loja física, CDC art. 49); a de privacidade existe | B |
| L3 | Fotos de 1600 px em todas as telas (cartão, miniaturas, sacola): pesa no 4G e atrasa a primeira imagem | I |
| L4 | Peça esgotada sem "Avise-me quando chegar": a cliente sai e a loja não sabe da procura | M |
| L5 | Sem "Vistos recentemente" e sem "Mais vendidos" (prova social real, com dados do sistema) | M |
| L6 | Página de produto sem guia de medidas | M |
| L7 | Favicon, ícone de app e cor do tema do navegador (`theme-color`, `manifest`) para quem salva a loja na tela inicial | I |

### 2.2 Painel (equipe)

| # | Achado | Grav. |
|---|---|---|
| P1 | Título repetido: a barra de cima mostra "Novo pedido" e a página repete "Novo pedido" logo abaixo (o mesmo em Início, Fila etc.) | I |
| P2 | 15 confirmações com `window.confirm` (excluir, cancelar, desativar): visual de navegador, sem explicar a consequência | I |
| P3 | Listas longas sem densidade nem paginação: a Fila de hoje passa de 13 mil px; Pedidos e Clientes também são longas | I |
| P4 | "Como usar" descreve as abas antigas: o menu agora tem submenus | B |
| P5 | Resultados e Início sem gráficos (tendência do mês, comparação com o mês anterior): só números e barras | M |
| P6 | Busca do topo leva a uma página; não mostra resultados enquanto digita (a loja já tem) | M |
| P7 | Avisos de sucesso e erro em lugares diferentes em cada tela (alerta no topo, abaixo do botão, no quadro) | I |
| P8 | Celular: algumas tabelas e quadros largos não viram cartões (Resultados, Equipe) | I |
| P9 | Sem atalhos para quem usa o dia todo: Novo pedido, Buscar, Próximo da fila | M |
| P10 | Vendedora não recebe aviso no celular quando chega pedido (só e-mail e o sino) | M |

### 2.3 Caixa da loja

| # | Achado | Grav. |
|---|---|---|
| C1 | Ícone da venda vazia aparece como um retângulo (caractere que a fonte não tem) | I |
| C2 | Começa com a grade vazia: as peças mais vendidas poderiam aparecer de cara | M |
| C3 | Comprovante só pelo WhatsApp; impressão térmica (80 mm) é pedido comum no balcão | M |

### 2.4 Páginas públicas (link da peça, vitrine, sugestão, pedido, pagamento)

Usam o visual da loja e estão boas. O ponto é **I**: conferir as prévias de link (`og:image`) no WhatsApp com fotos reais e o título de cada página.

### 2.5 Plataforma e operação

| # | Achado | Grav. |
|---|---|---|
| O1 | CI do GitHub roda só o app Next: falta PHPUnit, Pint, tipos, build e e2e do Laravel | B |
| O2 | Páginas de erro 500, 503 (manutenção), 419 (sessão expirada) e 429 são as do Laravel, em inglês | B |
| O3 | E-mail em `MAIL_MAILER=log`: a produção precisa de SMTP (redefinir senha, avisos da equipe) | B |
| O4 | Log num arquivo só (`single`): na produção, diário com rotação, para não encher o disco | B |
| O5 | Monitoramento: sem aviso externo se o site cair (`/api/saude` existe, falta quem consulte) e sem rastreio de erros | I |
| O6 | Backup: o script existe na raiz (Next); falta apontar para o banco e as fotos do Laravel e **testar a restauração** | B |
| O7 | Cabeçalhos de segurança: faltam HSTS, Referrer-Policy e Permissions-Policy no nginx | I |
| O8 | Ensaio da virada com cópia do banco de produção (docs/29, seção 11) | B |
| O9 | Fotos de teste (`armazenamento/produtos/DEMO`) e contas de teste só no desenvolvimento: conferir que nada disso vai para a produção | B |
| O10 | Depois de uma semana no ar: desligar o Next, `virada:limpar` e tirar o código do Next do repositório | M |

### 2.6 Segurança e dados

O que já está bem:
- papéis e escopo do vendedor testados;
- limites de tentativa (login, cadastro, cupom, pagamento);
- links assinados;
- LGPD com aceite e exclusão de conta;
- CSRF;
- sessão só leitura nos sinais;
- pagamento revisado.

| # | Achado | Grav. |
|---|---|---|
| S1 | Gestor sem segundo fator: é a conta que vê custo, lucro e estorna pagamentos | I |
| S2 | Registro de ações da equipe existe (Acompanhamento), mas não registra mudanças de configuração e de preço | M |

## 3. Plano em ondas

### Onda 1: pronto para lançar (bloqueadores) — 3 a 4 dias

1. **Dados legais da loja** (L1): campos razão social, CNPJ, endereço e e-mail de atendimento em Configurações → Identidade; no rodapé da loja, nas páginas públicas e no comprovante.
2. **Páginas Trocas e devoluções e Termos de uso** (L2): texto padrão editável em Configurações, com o direito de arrependimento de 7 dias e a regra do prove em casa; links no rodapé, na sacola e no cadastro.
3. **"Como usar" atualizado** (P4) para o menu com submenus, com atalhos para cada página.
4. **Páginas de erro em português** (O2): 500, 503 com "voltamos já" para o `php artisan down`, 419 com "sua sessão expirou, entre de novo" e 429, no visual da loja.
5. **CI do Laravel** (O1): Pint, PHPUnit com MySQL, tipos, build e a suíte e2e contra o Laravel.
6. **Produção**:
   - log diário com rotação (O4);
   - `.env.example` de produção comentado (SMTP, Mercado Pago, app);
   - cabeçalhos de segurança no nginx (O7);
   - backup do banco e das fotos do Laravel, com **teste de restauração** documentado (O6).
7. **Ícone do caixa** (C1) e conferência de que fotos e contas de teste não vão para a produção (O9).
8. **Ensaio da virada** (O8) com cópia do banco, seguindo a docs/29, seção 11, e medindo o tempo de cada página com PHP-FPM e OPcache.

### Onda 2: painel prático — 4 a 5 dias

1. **Cabeçalho único** (P1): a barra mostra só o caminho e as ações; o título fica na página. Ações principais da página ("+ Novo pedido") na barra, sempre à vista.
2. **Diálogo de confirmação próprio** (P2) no lugar dos 15 `window.confirm`: diz o que vai acontecer ("as peças voltam ao estoque"), com o botão perigoso em vermelho e o nome do item.
3. **Avisos padronizados** (P7): um só sistema de mensagens (canto da tela, some sozinho, com "desfazer" onde der).
4. **Listas com densidade e paginação** (P3):
   - Fila de hoje compacta, com grupos que recolhem e "ver mais";
   - Pedidos e Clientes paginados, com filtros que ficam no endereço (dá para voltar e mandar o link);
   - esqueleto ao carregar.
5. **Celular** (P8): tabelas viram cartões; botões de ação com 44 px.
6. **Busca instantânea no painel** (P6): cliente, pedido e peça enquanto digita, com atalho "/".
7. **Atalhos** (P9): N = novo pedido, / = buscar, G depois P = pedidos; ajuda com "?".

### Onda 3: painel bonito e profissional — 3 a 4 dias

1. **Design do painel**:
   - tipografia e tokens alinhados com a loja (títulos com mais presença, números tabulares);
   - cartões com hierarquia;
   - estados vazios com ilustração e próxima ação.
2. **Gráficos** (P5):
   - Início: vendido por dia no mês contra a meta, e comparação com o mês anterior;
   - Resultados: faturamento e lucro por dia, por categoria e por vendedor, ticket médio e Pix contra cartão.
   - Biblioteca leve (MUI X Charts ou Recharts, carregada só nessas páginas).
3. **Ficha da cliente** como linha do tempo única: pedidos, atendimentos, sugestões, navegação e pagamentos.
4. **Caixa**:
   - mais vendidas na tela inicial (C2);
   - comprovante para impressora térmica de 80 mm (C3).

### Onda 4: loja que converte mais — 3 a 5 dias

1. **Fotos em tamanhos** (L3): ao enviar, gerar 400, 800 e 1600 px; a loja usa `srcset` e `sizes` (o cartão baixa a de 400 ou 800). Também converter as fotos que já existem. É o maior ganho de velocidade no celular.
2. **Avise-me quando chegar** (L4): a cliente marca na peça esgotada; quando a peça volta ao estoque, a vendedora dela recebe a lista para chamar no WhatsApp.
3. **Vistos recentemente e Mais vendidos** (L5), com dados reais.
4. **Guia de medidas** (L6) por categoria, editável no painel.
5. **Ícone de app, `manifest` e `theme-color`** (L7); prévias de link conferidas com fotos reais.

### Onda 5: crescer depois do lançamento — contínuo

- **Painel como app no celular da vendedora** (PWA) com aviso de pedido novo (P10).
- **Segundo fator para o gestor** (S1) e registro das mudanças de configuração e preço (S2).
- **Monitoramento** (O5): consulta externa a `/api/saude` a cada minuto e rastreio de erros (com a aprovação da loja para o serviço escolhido).
- **Indicadores do pagamento online** (docs/28): conversão do link, Pix contra cartão, tarifa sobre o faturamento.
- **Desligar o Next** e limpar o repositório (O10).

## 4. Dia do lançamento

1. Avisar a equipe do horário (de preferência à noite).
2. Backup do banco e das fotos, e conferir que o arquivo abre.
3. `php artisan down` com a página de manutenção (Onda 1).
4. `bash laravel/deploy/deploy.sh`, depois `bash laravel/deploy/verificar.sh` sem nenhum ✗.
5. Apontar o nginx para o Laravel, `php artisan up`.
6. Testes à mão, em 15 minutos:
   - entrar como gestor, vendedora e cliente;
   - abrir a loja no celular;
   - mandar um pedido;
   - confirmar no painel;
   - uma venda no caixa;
   - um link de pagamento de R$ 1 com estorno.
7. Acompanhar por uma hora: log de erros, Pagamento online → saúde da integração, e a fila e o agendador no PM2.
8. Volta, se preciso: religar o Next e voltar o nginx (o banco é o mesmo).

## 5. Riscos

| Risco | Como reduzir |
|---|---|
| Algo do Next que o Laravel faz diferente só aparece com dados reais | Ensaio com cópia do banco (Onda 1) e uma semana com o Next pronto para voltar |
| Fotos pesadas no 4G derrubam a conversão | Fotos em tamanhos (Onda 4, item 1) logo depois do lançamento, ou antes se der tempo |
| Equipe estranha o menu novo | "Como usar" atualizado (Onda 1) e cinco minutos de demonstração antes do lançamento |
| E-mail de redefinir senha não chega | SMTP com domínio próprio (SPF e DKIM) testado no ensaio |

## 6. Ordem e esforço

| Onda | Quando | Esforço |
|---|---|---|
| 1 Pronto para lançar | antes do lançamento | 3–4 dias |
| 2 Painel prático | antes do lançamento (recomendado) | 4–5 dias |
| 3 Painel profissional | primeira semana depois | 3–4 dias |
| 4 Loja que converte | primeira semana depois (o item 1 pode vir antes) | 3–5 dias |
| 5 Crescer | contínuo | — |

Sugestão: **Ondas 1 e 2 antes do lançamento**, com o item 1 da Onda 4 (fotos em tamanhos) junto, porque é o que mais pesa para a cliente no celular.

## 7. Andamento

| Onda | Situação | O que foi feito |
|---|---|---|
| 1 Pronto para lançar | ✅ (falta o ensaio na VPS) | Configurações → **Empresa e políticas** (razão social, CNPJ, endereço, e-mail, horário; textos de Trocas e Termos com modelo editável); páginas públicas `/trocas` e `/termos`; rodapé legal na loja, nas políticas e na privacidade (sem o CNPJ fixo no código); links no cadastro e na sacola; "Como usar" com o menu novo; páginas de erro 403, 419, 429, 500 e 503 em português (Blade puro, servem até com o front quebrado) e sessão expirada nas ações voltando à tela com aviso; job do Laravel no CI (Pint, tipos, PHPUnit no MariaDB 10.11 do servidor, build) e testes independentes do build (`withoutVite`); log diário com rotação; `.env.example` comentado para produção; cabeçalhos de segurança no nginx (Referrer-Policy, Permissions-Policy, HSTS); `deploy/testar-backup.sh` (restaura o último backup num banco à parte e compara as contagens, testado: 9 s); `verificar.sh` confere SMTP, log e build; ícone do caixa vazio |
| 2 Painel prático | ✅ (P7 e P8 em parte) | Barra do painel só com o caminho; **diálogo de confirmação próprio** (`lib/confirmar.tsx`) no lugar dos 15 `window.confirm`, dizendo o que acontece e com o botão perigoso em vermelho; **busca do painel** (botão "Buscar no painel", atalho `/`) com clientes, pedidos e peças enquanto digita; atalho `N` = novo pedido; Fila de hoje compacta, com grupos que recolhem. Ficou para depois: um só sistema de avisos (cada página ainda tem o seu) e tabelas em cartões no celular nas telas que restam |
| Pedidos por cor e quadro | ✅ | Cada etapa do pedido tem uma cor fixa (`lib/etapa-pedido.ts`: novo, aguardando pagamento, pago, condicional, confirmado, cancelado), usada na etiqueta de status em todas as telas e na faixa da lista; **Quadro de pedidos** (`/painel/pedidos/quadro`, kanban): colunas por etapa, arrastar para Confirmado confirma (condicional abre o pedido para fechar) e para Cancelado pede o motivo; filtro por vendedora; no menu, **Vendas → Pedidos abre o quadro** (a lista abre pelo botão Lista). **Pílulas de status** no topo dos quadros, com a quantidade de cada etapa; as que pedem ação já (pedidos Novo e Pago, atendimento Novo) ficam cheias e pulsando; tocar leva à coluna. **Pedidos novos em destaque**: contador do menu na cor do "Novo", pulsando, e botão "N pedidos novos" sempre na barra do topo. **Atendimento num quadro só** (`/painel/atendimento`; o antigo `/quadro` redireciona) com **quatro situações**: Novo, Em conversa (junta as antigas Proposta e Aguardando pagamento, com a etiqueta "Pedido feito"), Vendido e Perdido; os valores no banco não mudaram; arrastar para Em conversa pede a data do retorno (Hoje, Amanhã, 3 dias, 1 semana ou data), para Perdido o motivo; cartões da fila de hoje com borda laranja e atrasados em vermelho; chave "Só a fila de hoje"; filtro por responsável; WhatsApp ou Direct no cartão; no fim, uma coluna "Também para hoje" com pós-venda, interesse e condicionais (cada cartão com a etiqueta do tipo). Painel mostra a **foto atual da peça** nos pedidos (a cópia gravada fica só para produto apagado) e um **spinner** no lugar dos blocos cinza ao trocar de página. **Sugestões passaram a se chamar Condicional** em todas as telas, avisos e mensagens (endereços e código continuam `sugestoes`) |
| 3 Painel bonito | ✅ (linha do tempo da ficha fica para depois) | **Gráfico do mês** em SVG próprio (sem biblioteca): acumulado contra o mês anterior, barras por dia e linha da meta, no Início e em Resultados (com Faturamento/Lucro); caixa com as **mais vendidas** na tela inicial; **comprovante para impressora térmica de 80 mm** (botão "Imprimir (80 mm)" na venda concluída, com nome, razão social e CNPJ) |
| 4 Loja que converte | ✅ | **Fotos em 400 e 800 px** geradas ao enviar e pelo comando `fotos:variantes` (o deploy roda), com `srcset`/`sizes` na loja e volta para a original se faltar a variante; **Avise-me quando chegar**: a cliente marca o tamanho esgotado na peça e a vendedora dela vê em Clientes → "Avise-me quando chegar" (contador no menu quando a peça volta), com o botão do WhatsApp e "Avisei"; os que seguem esgotados mostram a procura por peça e tamanho; **Vistos recentemente** na página da peça; **Guia de medidas** (feminino/masculino, parte de cima e de baixo, como medir) na peça; ícones de app, `manifest` e `theme-color`. Ficou para depois: guia editável no painel |
| 5 Crescer | ⏳ depois do lançamento | PWA do painel com aviso de pedido novo, segundo fator do gestor, monitoramento externo, indicadores do pagamento e desligar o Next |

### 7.1 Etapas do pedido (revisão de 29/11/2026)

Para evitar venda confirmada sem dinheiro e pedido esquecido depois da venda, o pedido segue etapas fixas, sem pular:

| Tipo | Etapas |
|---|---|
| Compra (loja, link ou vendedora) | **Novo** (combinar) → **Aguardando pagamento** → **Pago** → **A enviar** → **Enviado** → **Finalizado** |
| Retirada na loja / entrega em mãos | … → **A enviar** → **Finalizado** |
| Condicional | **Condicional com a cliente** → fechar pela página do pedido (o que ficou) → **Finalizado** |
| Venda no caixa | já nasce **Finalizada** |
| Qualquer pendente | → **Cancelado** (com motivo); venda confirmada só sai por "Desfazer a venda" |

- Confirmar a venda (baixa o estoque e conta na meta) é passar de **Pago** para **A enviar**; o servidor recusa confirmar compra que não esteja paga.
- Pelo Mercado Pago, Aguardando e Pago mudam sozinhos (e a venda confirma sozinha, se ligado). Pix, cartão ou dinheiro combinados: a equipe marca "Recebi o pagamento".
- Frete com só duas etapas: **A enviar** (separar, embalar, postar ou combinar a retirada) e **Enviado** (postado ou a caminho). Quando a cliente recebe, **Finalizado**.
- Proteções: pago pelo Mercado Pago não volta para aguardando (é estorno); venda confirmada não perde o "Pago"; com link de pagamento ativo não volta para "a combinar". Cada mudança de pagamento entra no histórico do pedido.
- No quadro, só as colunas permitidas acendem ao arrastar; fora delas aparece o motivo ("Primeiro marque como Pago…"). Na página do pedido, o "Próximo passo" mostra as três etapas (combinar, receber, confirmar) e só oferece "Confirmar venda" depois de pago.
- A cliente vê: Pendente, Confirmado, Enviado, Entregue ou Cancelado.

### 7.2 Cadastro mínimo, checkout e rodízio de clientes (29/11/2026)

**Cadastro da cliente:** só nome, WhatsApp, e-mail e senha (mais o aceite da privacidade, exigido pela LGPD). Endereço, CPF e ofertas ela completa depois em Minha conta, ou na hora em que precisa. No painel, o cadastro pela equipe também pede só nome e WhatsApp; o resto fica em "Mais dados (opcional)".

**Checkout (sacola):** "Retirar na loja" ou "Receber em casa". Em casa: o CEP preenche rua, bairro e cidade pelo ViaCEP (só o CEP sai do navegador); ela completa número e complemento. O endereço fica no pedido (`pedido.formaEntrega`, `pedido.enderecoEntrega`) e no cadastro, e vem pronto na próxima compra. No condicional a entrega é obrigatória e o CEP é conferido antes do resto. O CPF é pedido só no Pix, só para quem ainda não tem (o Mercado Pago usa na identificação do pagador); no cartão, o próprio Mercado Pago pede.

**Rodízio de clientes** (`/painel/rodizio`, menu Equipe):
- Quem chega sozinha (cadastro na loja, link da peça, vitrine) e não tem dona vai para a vendedora **que está há mais tempo sem receber**; quem recebeu vai para o fim da fila. Vendedora nova entra na próxima vez. A escolha trava a fila (`lockForUpdate`), então duas clientes ao mesmo tempo não caem na mesma pessoa.
- Antes do rodízio continuam valendo: telefone já conhecido (a dona da ficha), convite da vendedora e link da peça dela. Sem ninguém no rodízio (ou desligado), vale a vendedora padrão.
- O gestor liga/desliga, tira uma vendedora da fila, pausa até uma data (férias) e "passa a vez".
- Cada encaminhamento fica em `rodizio_encaminhamento` (vendedora, cliente ou atendimento, origem e motivo). A página mostra, por período: clientes novas, contatadas, sem contato há mais de 24 h, com pedido, compraram, conversão e valor vendido; por vendedora, o tempo mediano até o primeiro contato; e a lista de cada cliente encaminhada com a situação.
