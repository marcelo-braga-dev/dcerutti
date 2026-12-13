# 30. Novo visual da loja

Pedido de 28/11/2026: análise completa do visual e do layout da loja e um redesenho que a deixe mais bonita, moderna, atraente, confiável, imersiva e que converta mais. Vale para a versão Laravel (`resources/js`), que é a que vai para a produção.

## 1. Diagnóstico (telas de 28/11, computador 1440 px e celular Pixel 7)

O que já funciona e fica: a identidade (marrom, creme, caramelo, Fraunces nos títulos), o tom de voz próximo ("de pessoa para pessoa"), os diferenciais reais (prove em casa, parcelas, atendimento pelo WhatsApp), a barra de avisos, o editor da página inicial e a acessibilidade básica.

| Onde | Problema | Efeito |
|---|---|---|
| Geral | Tudo tem o mesmo peso: cartões arredondados iguais, mesmo espaçamento, nenhuma hierarquia de seção. Sem movimento, sem profundidade. | Parece modelo pronto; nada guia o olho para comprar. |
| Cabeçalho | Busca é só um campo que leva ao catálogo; navegação é uma linha de textos; nada condensa ao rolar. | Busca sem sugestões; cabeçalho ocupa espaço o tempo todo no celular. |
| Início | Quatro grades de 8 cartões quase iguais (novidades, imperdível, promoções); no celular a página passa de 17 mil px. Categorias como bolinhas de cor sólida. | Rolagem cansativa, repetição; categorias não convidam. |
| Cartão de produto | Foto + texto pequeno; nenhuma segunda foto, nenhum "adicionar rápido", tamanhos em texto minúsculo. | Cada compra exige abrir a página da peça. |
| Catálogo | Filtros em coluna de texto; no celular, botão flutuante sobre a grade; sem filtros ativos visíveis, sem densidade da grade. | Difícil saber o que está filtrado; navegação lenta. |
| Produto | Galeria grande e estática, sem zoom; no celular a barra fixa "Escolher tamanho" cobre o título; dois botões de compra; selos de confiança em quatro caixas iguais. | Perde a peça como protagonista; bug visual no celular. |
| Sacola | Vazia: caixa encostada à esquerda, sem sugestões. Ao adicionar, só um aviso. | Momento de maior intenção sem estímulo; sem barra de frete grátis à vista. |
| Minha conta | Lista de pedidos sem paginação (a cliente de teste tem 13 mil px de pedidos). | Página pesada e difícil de ler. |
| Entrar | Cartão centralizado sobre fundo escuro, sem foto nem motivo para criar conta. | Primeira impressão fria para quem chega por convite. |
| Movimento | Troca de página seca; nada aparece com transição. | Sensação de site antigo. |

## 2. Direção

**"Editorial aconchegante"**: a loja como uma revista de moda casual da cidade. Foto grande e protagonista, tipografia serifada com contraste, muito respiro, camadas de creme e marrom, detalhes em caramelo. Movimento discreto e com propósito (respeita `prefers-reduced-motion`).

Princípios:

1. **A peça é a protagonista**: fotos maiores, segunda foto ao passar o mouse, galeria imersiva com zoom e tela cheia.
2. **Menos cliques até a sacola**: adicionar rápido no cartão (escolhe o tamanho ali), mini sacola lateral, barra fixa de compra no celular sem cobrir nada.
3. **Confiança com fatos reais**: prove em casa, atendimento por pessoa, estoque real ("Última peça", "Restam 2"), frete grátis com barra de progresso. Nada inventado (sem avaliações ou contadores falsos).
4. **Ritmo**: seções alternam formato (carrossel, editorial, grade, faixa escura) em vez de repetir grades.
5. **Rápido e fluido**: View Transitions entre páginas, prefetch ao passar o mouse, esqueletos, imagens com proporção fixa e carregamento preguiçoso.

## 3. Técnicas e bibliotecas

| Recurso | Como |
|---|---|
| Animações | `motion` (Framer Motion 12+): revelar ao rolar, layout animado (filtros, sacola), microinterações (coração, adicionar). |
| Carrosséis e galeria | `embla-carousel-react` (+ autoplay): banner do início, trilhos de produtos com arraste e setas, galeria do produto com miniaturas sincronizadas. |
| Troca de página | View Transitions do navegador pelo Inertia (`viewTransition`), com a foto da peça "voando" do cartão para a página (`view-transition-name`). |
| Visual | Tokens novos no tema da loja: tipografia fluida (`clamp`), sombras suaves em camadas, raios consistentes, vidro fosco no cabeçalho (`backdrop-filter`), granulado sutil nos fundos escuros. |
| Desempenho | Prefetch do Inertia no hover, `content-visibility` nas seções longas, `fetchpriority` na primeira foto, esqueletos. |

As cores continuam vindo da identidade (o gestor muda em Identidade); o redesenho só usa os tokens.

## 4. Telas

**Cabeçalho**: barra de avisos girando; cabeçalho de vidro fosco que encolhe ao rolar; menu grande (mega menu) com categorias por gênero e uma foto em destaque; busca instantânea em sobreposição (sugestões de peças com foto e preço, categorias e buscas populares); contadores animados de favoritos e sacola. No celular: menu de gaveta em tela cheia com categorias em cartões.

**Início**: banner em carrossel (o banner atual como primeiro slide, mais as entradas de gênero), faixa de confiança, categorias em cartões com foto, trilho de novidades, editorial "Prove em casa" com passos animados, ofertas lado a lado, trilho imperdível com contagem de modelos, compre por preço, marcas, e chamada final do WhatsApp. Todos os textos, fotos, links e seções continuam editáveis no editor.

**Cartão de produto**: foto 3:4, segunda foto ao passar o mouse, selos (desconto, imperdível, última peça), coração animado, tamanhos visíveis, e "Adicionar" rápido com escolha de tamanho no próprio cartão (computador) ou numa folha de baixo (celular).

**Catálogo**: cabeçalho da coleção, barra fixa com filtros rápidos, filtros ativos em fichas removíveis, densidade da grade (2/3/4 colunas), gaveta de filtros no celular com contagem, esqueleto ao filtrar, "Carregar mais" com progresso.

**Produto**: galeria imersiva (miniaturas verticais + foto principal com zoom ao passar o mouse; no celular, carrossel em tela cheia com bolinhas), coluna de compra fixa ao rolar, preço com economia, seletor de tamanho grande com estoque baixo destacado, guia de medidas em gaveta, benefícios em linha compacta, descrição em abas/acordeão, "Complete o look" e "Vistas recentemente". No celular, barra de compra fixa embaixo.

**Mini sacola**: gaveta lateral ao adicionar, com a peça recém-adicionada, barra de frete grátis, total e "Ver sacola / Enviar pedido".

**Sacola**: duas colunas (itens + resumo fixo), barra de frete grátis, cupom, alternância Pedido/Condicional mais clara, vazia com sugestões.

**Minha conta**: cabeçalho com saudação e atalhos, pedidos em cartões com linha do tempo e paginação.

**Entrar e cadastro**: tela dividida com foto/manifesto da loja e benefícios ao lado do formulário.

**Rodapé**: faixa de confiança, colunas de navegação, WhatsApp e Instagram em destaque, formas de pagamento.

## 5. Restrições

- **Contrato dos testes ponta a ponta** (`tests/e2e`): textos, papéis ARIA e nomes de botões usados pelos testes ficam iguais (ex.: "Adicionar à sacola", `article h3`, `[role=radio]` dos tamanhos, aba "Condicional", "Carregar mais", `aside` da sacola).
- **Editor da página inicial**: o modelo de conteúdo (`lib/conteudo-inicio.ts`) e os componentes editáveis continuam funcionando.
- **Identidade configurável**: só tokens do tema, nada de cor fixa no código.
- **Build com pouca memória** (1,5 GB): bibliotecas leves e pedaços carregados sob demanda.

## 6. Fases

| Fase | Entrega |
|---|---|
| R1 Fundação | Bibliotecas, tokens do tema da loja, componentes base (revelar, trilho, seção, cartão de produto novo, selos), View Transitions |
| R2 Moldura | Cabeçalho novo (vidro, mega menu, busca instantânea), gaveta do celular, mini sacola, rodapé |
| R3 Início | Página inicial redesenhada, ainda editável |
| R4 Catálogo | Barra de filtros, fichas ativas, densidade, gaveta de filtros, esqueletos |
| R5 Produto | Galeria imersiva, coluna fixa, seletor de tamanho, guia de medidas, trilhos |
| R6 Sacola, conta e acesso | Sacola em duas colunas, conta com paginação, entrar/cadastro divididos |
| R7 Polimento | Desempenho, acessibilidade, suíte e2e, comparação antes/depois |

## 7. Andamento

| Fase | Situação |
|---|---|
| R1 Fundação | ✅ `motion` e `embla-carousel`; `Movimento.tsx` (revelar, escalonar, movimento reduzido), `Trilho.tsx` (arraste, setas, progresso), View Transitions entre páginas da loja (foto que "voa" do cartão para a galeria), `loja.css` (granulado, transições); cartão de produto novo (selos "Restam N", adição rápida em vidro, folha de tamanhos no celular, coração animado) |
| R2 Moldura | ✅ avisos girando no celular, cabeçalho de vidro que encolhe, menu grande por gênero com fotos (`Loja::menu`), busca instantânea (`/busca/sugestoes`, buscas recentes, atalho "/"), menu do celular com categorias em cartões, mini sacola com barra de frete grátis, rodapé com faixa de confiança |
| R3 Início | ✅ banner editorial animado, entradas em mosaico (deslizando no celular), vantagens em vidro, categorias em trilho com foto, faixa clara do Imperdível, passos animados do Prove em casa; tudo continua editável |
| R4 Catálogo | ✅ barra fixa com filtrar e ordenar (sem o botão flutuante), densidade da grade, grade esmaecida ao filtrar |
| R5 Produto | ✅ galeria em Embla com zoom que segue o mouse, miniaturas, bolinhas no celular e tela cheia com arraste |
| R6 Sacola e acesso | ✅ barra de frete grátis animada, sacola vazia centralizada; entrar e cadastro em tela dividida |
| R7 Polimento | ✅ Meus pedidos com filtro (todos, em aberto, finalizados) e 10 por vez; botões do banner lado a lado no celular; transbordo horizontal corrigido (texto oculto com `width: 1` = 100% no sx); conferido no celular e no computador com fotos reais; suíte e2e da loja passando |

Ajustes pedidos no caminho: raios menores (unidade de 4 px na loja, teto de 20 px nos blocos, botões com 10 px) e fotos genéricas repetidas nos produtos de teste (`armazenamento/produtos/SEED`, só no ambiente de desenvolvimento).

Corrigido junto: fotos servidas pelo Laravel sem sessão (cada foto consumia a mensagem de erro da página) e o sinal da equipe sem envio ao trocar de página (disputava a sessão com o formulário).

## 8. Menu do painel (29/11/2026)

Pedido: menu lateral com submenus, mais prático. Substitui a decisão D-35 (itens diretos e abas no topo): agora grupos por tarefa, que abrem e fecham, e o grupo da página aberta abre sozinho (os outros lembram como a pessoa deixou). Recolhido, o ícone do grupo abre o submenu flutuante. As abas do topo saíram; no lugar, o caminho "Grupo › Página" acima do título.

| Menu | Submenus |
|---|---|
| Início, Caixa da loja | diretos |
| Vendas | Pedidos, Novo pedido, Vendas do mês (Minhas vendas), Resultados e lucro*, Pagamentos online* |
| Atendimento | Fila de hoje, Todos os atendimentos, Novo atendimento, Respostas prontas |
| Clientes | Clientes (Meus clientes), Cadastrar cliente, Interesse na loja |
| Divulgação | Sugestões, Nova sugestão, Vitrines, Cupons, Campanhas* |
| Catálogo* | Produtos e estoque, Cadastrar produto, Importar planilha |
| Equipe* | Vendedores, Novo vendedor, Acompanhamento, Atendimento da equipe, Números de WhatsApp |
| Configurações* | Geral, Pagamento online, Identidade visual (com o botão Editar página inicial) |
| Como usar | direto |

\* só o gestor. Definição em `resources/js/lib/menu-painel.ts`; teste em `tests/e2e/menu.spec.ts`.

