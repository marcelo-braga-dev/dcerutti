# 25 · Importação da planilha de estoque

Importa a planilha de estoque do sistema da loja ("Relatório de Produtos", `.xlsx`) ou qualquer `.xlsx` com o código das peças. Quem importa diz **o que a planilha traz**, e é isso que decide o que acontece com as peças que não estão nela.

## Os três modos

| Modo | A planilha traz | O que não está nela |
|---|---|---|
| **Atualizar peças** (`atualizacao`, o padrão) | só algumas peças | **fica como está**; nenhum produto é desativado, nem o que zerou |
| **Corrigir fornecedores** (`fornecedores`) | todo o estoque dos fornecedores que aparecem nela | as peças **desses fornecedores** são zeradas e desativadas; os outros não mudam |
| **Corrigir o estoque inteiro** (`completa`) | todo o estoque da loja | toda peça que faltar é zerada e desativada |

Até 16/12/2026 só existia o terceiro. Em 14/12/2026, uma planilha com 567 tamanhos de um fornecedor só desativou 1.215 produtos; por isso o padrão passou a ser a atualização.

O relatório por referência (abaixo) é reconhecido sozinho e vira um quarto tipo, **Custos e marcas** (`cadastro`), que não mexe no estoque.

Na prévia dá para desligar **Preços**, **Cadastrar peças novas**, **Descontar as vendas feitas depois dela** (e **Estoque**, na atualização).

## O caminho de uma planilha

1. **Enviar.** O arquivo é lido e vira um registro em `importacao_estoque`, com dono, impressão digital (`hash`) e a data em que foi gerado. Nada muda no site.
2. **Conferir** (`/painel/produtos/importar/{id}`). Cada escolha refaz a prévia e fica guardada: dá para fechar a página e continuar depois, em **Ainda não importadas**.
3. **Importar.** Vale o que está guardado no servidor, e só se o resultado ainda for o que a pessoa viu.

| `situacao` | O que é |
|---|---|
| `rascunho` | enviada, falta gravar. É só de quem enviou e do gestor, e some em 7 dias (`manutencao`) |
| `gravando` | gravação em curso. Se o servidor cair no meio, vira `falhou`, e nada mudou no site |
| `concluida` | gravada; `desfeitaEm` diz se foi desfeita |
| `falhou` | nada foi gravado; dá para tentar de novo |

A gravação é feita na própria requisição, sem fila: a planilha inteira da loja leva cerca de 1 segundo para ser comparada.

## Vendas depois da planilha

A planilha é uma foto do estoque na hora em que foi gerada. O que o site vendeu depois (movimentos `venda` e `estorno`) é descontado do número dela; sem isso, a peça vendida volta a ficar à venda. Foi o que houve em 16/12/2026: o PED-000023 vendeu 3 peças às 16h42, e a planilha da manhã, importada às 19h40, devolveu as 3.

A data vem das propriedades do arquivo (a criação ou, num arquivo reaproveitado, a última vez que foi salvo) e pode ser corrigida na prévia. Sem data no arquivo, a prévia pede.

## Onde

- **Painel → Catálogo → Importar planilha** (`/painel/produtos/importar`; gerente e gestor). Cada importação tem a página dela (`/painel/produtos/importar/{id}`).
- Linha de comando: `bash deploy/app.sh php artisan estoque:importar caminho/estoque.xlsx --modo=atualizacao` (prévia) e `… --confirmar` (grava). Uma planilha mais velha que a última pede `--aceitar-antiga`. Para gravar uma correção que zera peças é preciso também `--zerar-o-que-falta`.

**Planilhas para baixar**, no alto da página: o **estoque atual** do site (edite e envie de volta; sem editar, nada muda) e um **modelo em branco** com as instruções.

## A planilha

Uma linha por peça num tamanho (SKU). A linha do cabeçalho pode ter outras linhas acima, e vale a primeira aba que tiver o cabeçalho. Só **Código** e uma das colunas **Estoq.** ou **Preço Venda** são obrigatórias; corrigir exige Estoq. (e Fornecedor, no modo de fornecedores). Maiúsculas, acentos e nomes próximos ("Estoque", "Referência", "Preço de Venda") são aceitos.

| Coluna | Uso no site |
|---|---|
| Fornecedor | `produto.fornecedor`; define a marca dos produtos novos (regra editável) |
| Código | `variante.codigoInterno`: é por ele que a peça do site é encontrada (o mesmo código da etiqueta e do caixa) |
| Refer. | agrupa os tamanhos num produto; base da `produto.referencia` dos produtos novos |
| Cód. Barras | `variante.ean`, quando tem de 8 a 14 dígitos |
| Descrição | nome, categoria, gênero e estação dos produtos novos |
| Tam. | `variante.tamanho` (U, UN e UNI viram UNI) |
| Cód. Cor / Cor Visual | separa as cores de uma referência; a Cor Visual vira a cor do nome ("… - Preto") |
| Estoq., Cond., Res. EC | estoque à venda no site = Estoq. − Cond. − Res. EC. É a quantidade que a peça tem, não a que entrou. Célula vazia ou com texto: o estoque não muda e a prévia avisa |
| Preço Venda | `produto.precoCheio`. Vazio: o preço não muda |

A aba "Totais" do relatório é ignorada.

## O relatório por referência (custos e marcas)

É o "Relatório de Produtos" da loja com `Fornecedor, Marca, Refer., Descrição, Estoq., Últ. Custo, Custo Médio, Preço Venda` e **sem Código, tamanho nem cor**. Só o gestor importa e vê, porque traz custo ([06](06-permissoes.md)).

- **Peça do site:** achada por fornecedor + `variante.referenciaLoja` (a Refer. da loja, guardada em cada tamanho pelas importações por código) ou pela `produto.referencia`. `php artisan estoque:referencias` preenche as antigas, a partir das planilhas guardadas.
- **Custo:** o Custo Médio (ou o Últ. Custo), pesado pela quantidade quando a referência tem várias linhas. Custo igual ou maior que o preço é engano da loja: não entra, e a prévia avisa.
- **Marca:** corrige a da peça. Uma marca do site mais específica não volta para a geral (Hering Intimates → Hering), e uma marca em até 2 linhas de um fornecedor com 20 ou mais de outra é tratada como engano.
- **Preço:** desligado; dá para ligar na prévia.
- **Referência que não está no site:** vira produto desativado e sem tamanhos. A planilha por código completa o mesmo produto depois.
- **Fornecedor** sem marca, ou com a marca tirada do nome dele, passa a ter a da planilha quando ela é uma só.

## Como as linhas viram produtos

- **Produto = fornecedor + referência + cor.** A cor é o código de cor quando ele é um código de verdade (Hering: "N1007S"); senão, a Cor Visual (a Garra escreve "PRETA" e "PRETO" no código de cor da mesma calça).
- **Referência com o tamanho no fim** (Actum "020345996051G", Carlota "…-0000PP", Randall "ACT3773.107.39"): o tamanho sai antes de agrupar, menos quando a mesma referência aparece em mais de um tamanho ("5023G" em M e G): aí a letra é dela.
- **Referência própria por tamanho** (Macropampa, Angela, Cotton Star: mais de 60% das referências do fornecedor numa linha só): as linhas soltas com a mesma descrição (sem o tamanho), a mesma cor e o mesmo preço se juntam.
- Peça já no site: encontrada pelo **Código**. Linha nova de um produto que já existe vira um **tamanho novo** dele, mesmo sem os outros tamanhos na planilha: aí ele é achado por fornecedor, referência e cor.
- Na atualização, um tamanho que no site tem **outro código** não é trocado: a linha fica de fora e a prévia avisa.
- Dois códigos para o mesmo tamanho do mesmo produto (cadastro duplicado na loja): o estoque é somado no primeiro código e a prévia avisa. Se a planilha de atualização traz só um dos dois, vale só o estoque dele.

## O que a importação muda

| No site | Regra |
|---|---|
| Estoque de cada tamanho | Estoq. − Cond. − Res. EC; cada diferença vira um movimento `ajuste` ("Importação da planilha …"), tamanho novo vira `entrada`. O `reservado` dos pedidos pendentes do site não muda (a prévia avisa quando a planilha tem menos que o reservado) |
| Tamanho que não está na planilha | depende do modo (acima) |
| Preço cheio | Preço Venda (o mais comum entre os tamanhos) |
| Preço de venda | igual ao cheio; uma promoção do site (preço menor que o cheio) continua enquanto for menor que o cheio novo |
| Produto sem nenhuma linha na planilha | depende do modo (acima) |
| Produto desativado sem estoque que volta a ter | reativado. Nos modos de correção, o desativado no painel ainda com estoque continua desativado, e a prévia avisa |
| Produto novo | criado com nome, categoria, gênero e estação deduzidos da descrição, a marca do fornecedor, sem foto e sem custo |
| Nome, categoria, gênero, estação, fotos, descrição, custo, imperdível | **nunca** mudam nos produtos que já existem: o que o gestor editou no painel fica |

Linhas ignoradas: fornecedores marcados como ignorados (padrão: aviamentos e tecidos, como Makro e Lunelli; as peças deles no site não mudam em nenhum modo), peças novas sem preço, descrição ou fornecedor, e códigos repetidos.

A prévia avisa também quando um preço cheio muda 50% ou mais.

### Produtos novos

- **Nome:** a descrição sem o tamanho e sem códigos do fornecedor, com as abreviações por extenso (MM → Manga Curta, ML → Manga Longa, MASC → Masculina/o…), em maiúsculas e minúsculas, e a cor no fim ("Camiseta Manga Curta Masculina - Preto"), que é como o site junta as cores de um modelo.
- **Categoria:** pela primeira palavra (CAMISETA → Camisetas, POLO → Camisas Polo, SANDALIA/TENIS → Calçados, modelos de jeans → Calças…); o que não se encaixa vai para **Outros**. Categorias que não existem são criadas.
- **Gênero:** MASC/FEM na descrição, a categoria (vestido, calcinha: feminino; cueca: masculino) ou calça de cintura alta/skinny/mom/flare/wide (feminino); sem pista, unissex.
- **Marca:** a da coluna Marca, se houver; senão, a das outras cores da mesma referência; senão, a regra do fornecedor. Peças íntimas da Hering vão para a Hering Intimates. Marcas que não existem são criadas. Marca em branco na prévia vira "Marca não informada".
- **Referência:** a da planilha sem o tamanho (com a cor quando a mesma referência tem várias cores), até 20 letras e única.

Os produtos novos entram **sem foto**, e a fila busca as fotos deles ([docs/34](34-fotos-dos-produtos.md)). Na vitrine, os sem foto vão para o fim em todas as ordens, e a página inicial só mostra peças com foto. Em Catálogo → **Fotos dos produtos**, o gestor aprova as sugestões; em Produtos → **Sem foto**, confere nome, categoria e gênero.

### Fotos em lote

`php artisan fotos:importar <pasta>` mostra o que vai subir, e `--confirmar` sobe. Cada subpasta tem o nome da **referência do produto no site**, e as fotos entram na ordem do nome (`K6U3/K6U3_01.jpg`).

- Arquivo com o código da cor (`SC0T/SC0T_SC0TN10SI_09.jpg`) vai para o produto daquela cor; cor que a loja não tem fica de fora. O código vem das planilhas já importadas.
- Produto que já tem foto não muda. `--fora=REF,ARQUIVO` deixa de fora o que falta conferir.
- As fotos são convertidas para `armazenamento/produtos/<REF>/`, e os originais passam para `storage/app/private/fotos-originais/<REF>/`. O que não sobe continua na pasta.

### Fotos das marcas

`php artisan fotos:buscar` procura as fotos dos produtos sem foto nas lojas on-line das marcas, e `--confirmar` baixa. Produto que já tem foto não muda. Cada rodada gera um relatório em `storage/app/private/fotos-das-marcas/` (abas Achadas e Sem foto).

| Marca | Loja | Como acha |
|---|---|---|
| Hering, Hering Sports, Intimates e Calçados | hering.com.br e o outlet (VTEX) | EAN do tamanho; depois a referência inteira; depois o modelo (4 primeiros caracteres) com a mesma cor e o mesmo tipo de peça |
| Oh, Boy! · Elian | ohboy.com.br · elian.com.br (VTEX) | EAN; depois o modelo com a mesma cor |
| Acostamento | acostamento.com.br (Shopify) | a referência de 9 dígitos nos tags do produto, com a mesma cor |

- **Exata** é a foto da mesma peça na mesma cor. **Aproximada** (`--aproximadas`) é a do mesmo modelo em outra cor, na loja da marca ou num produto do site que já tem foto (mesma referência sem a cor no fim). A aproximada sai no relatório como "Conferir" e no histórico do produto como "outra cor, conferir".
- A busca roda sozinha, junto com a busca na web e a revisão das sugestões: ver [Fotos dos produtos](34-fotos-dos-produtos.md).
- Lee (leebrasil.com.br recusa acesso automático), John John (só a coleção atual no ar), Trifil (os códigos da distribuidora não são os da loja) e as marcas sem loja on-line ficam para o fornecedor ou para a foto na loja.

`php artisan fotos:pendencias` grava em `storage/app/private/fotos-pendentes/<data>/` uma planilha por fornecedor com os produtos ainda sem foto (referência, cor, tamanhos, códigos de barras, estoque), com uma aba explicando como mandar as fotos. O que o fornecedor devolver, uma pasta por referência, entra com `fotos:importar`.

## Fornecedores e marcas

Na prévia, a tabela **Fornecedores e marcas** mostra cada fornecedor da planilha com a marca que ele terá no site e a opção de ignorá-lo. Fornecedor novo vem com uma sugestão: marcas conhecidas (Cia. Hering → Hering, Veste → John John, D Cerutti → D'Cerutti, Pasquini e Randall → Acostamento) ou o nome fantasia (sem LTDA, EIRELI…). Ao importar, as regras ficam salvas (configuração `fornecedores`) e valem para as próximas planilhas e para a linha de comando. Mudar a marca de um fornecedor muda também os produtos dele que já estão no site, menos as linhas da marca (Hering Sports, Hering Intimates).

O nome do fornecedor é comparado sem acento, espaço nem pontuação: "CIA. HERING" é o "CIA. HERING." do site.

### Nomes de marca na planilha

A tabela `marca_planilha` guarda como cada marca é escrita na planilha e qual é no site (AREZZO → Hering Calçados). Vale, nesta ordem: a escolha feita na prévia, o que está guardado, a marca com o mesmo nome, a que as mesmas peças já têm no site (80% ou mais), uma de nome parecido e, por fim, uma marca nova. "NAO" e "Sem Marca" querem dizer sem marca: vale a do fornecedor.

A prévia mostra cada nome e como ele foi achado; o que foi usado fica guardado ao importar. Para corrigir depois: **Marcas e categorias → Nomes na planilha**. Renomear ou juntar marcas no painel mantém os nomes apontando para a certa.

## Segurança

- **Prévia assinada:** a prévia tem uma assinatura de tudo o que seria gravado. Na confirmação ela é refeita; se uma venda ou edição mudou o resultado, nada é gravado e a prévia nova aparece. Durante a gravação, produtos e tamanhos ficam travados e são conferidos mais uma vez.
- **Ciência:** é preciso marcar que está ciente quando algo sai do site por faltar na planilha e quando a planilha é mais velha que a última (ou é uma já importada, com outra depois dela). A repetida sem outra depois só avisa.
- **Cobertura:** numa correção que cobre menos de 80% do estoque, a prévia avisa que a planilha parece ser só uma atualização e oferece a troca.
- **Tudo ou nada:** peças, preços, custos, movimentos, regras de fornecedor, nomes de marca e a conclusão do registro vão na mesma transação. Uma importação por vez; clicar duas vezes não importa duas vezes.
- **Linha ruim não derruba as outras:** código com mais de 20 letras, estoque ou preço fora do normal e linha sem código ficam de fora, com o motivo. **Baixar pendências** traz essas linhas e os avisos em `.xlsx`.
- **Arquivo perigoso:** é recusado o que passa de 20 MB, de 150 MB depois de aberto ou de 50 mil linhas, o que declara DTD e o que tem senha. São no máximo 20 envios por minuto.
- **Acesso:** gerente e gestor. O rascunho de um gerente só ele e o gestor veem; custo, só o gestor.

## Histórico e desfazer

Cada importação fica em **Importações feitas** (`importacao_estoque`), com o modo, quem fez, o que mudou e a **planilha enviada para baixar** (guardada em `storage/app/planilhas/`, pasta privada). O gestor baixa todas; o gerente, só as que enviou, porque a aba Totais do relatório traz o valor a custo ([06](06-permissoes.md)).

A **última** importação pode ser desfeita; desfeita ela, a anterior passa a poder.

- **Estoque:** volta pela diferença, então as vendas feitas depois continuam descontadas.
- **Preço, custo, situação, marca, fornecedor e códigos:** voltam só se ninguém mexeu neles depois.
- **Peças criadas por ela:** não são apagadas; ficam desativadas e sem o estoque que ganharam.
- **Regras de fornecedor e nomes de marca:** voltam, se ninguém os corrigiu depois. Marcas e categorias criadas ficam.
- As importações de antes de 16/12/2026 não guardaram as mudanças e não podem ser desfeitas.

## Código

| Arquivo | O quê |
|---|---|
| `app/Enums/ModoImportacao.php`, `app/Support/OpcoesImportacao.php` | Os modos e o que a planilha pode mudar |
| `app/Support/PlanilhaEstoque.php` | Lê as linhas, agrupa em produtos e deduz nome, categoria, gênero, estação, referência e marca (sem banco) |
| `app/Support/LeitorXlsx.php`, `app/Support/EscritorXlsx.php` | Leem e geram o `.xlsx` |
| `app/Models/ImportacaoEstoque.php`, `app/Enums/SituacaoImportacao.php` | O registro, quem pode vê-lo e em que pé está |
| `app/Services/Importacao/Importacoes.php` | O caminho: receber, conferir, confirmar, descartar e limpar |
| `…/ArquivosDaImportacao.php` | Guarda e lê os arquivos |
| `…/Planejador.php`, `PlanoPorCodigo.php`, `PlanoPorReferencia.php` | Comparam a planilha com o site, sem gravar |
| `…/VendasDepoisDaPlanilha.php` | O que o site vendeu depois que ela foi gerada |
| `…/ResumoDoPlano.php` | As listas da tela e a assinatura |
| `…/GravacaoDoPlano.php`, `DesfazerImportacao.php` | Gravam e desfazem |
| `…/MarcasDaPlanilha.php`, `app/Models/MarcaPlanilha.php` | De qual marca do site a planilha está falando |
| `…/PlanilhasDeEstoque.php` | Estoque atual, modelo e pendências para baixar |
| `app/Http/Controllers/Painel/ImportacaoController.php` | As rotas |
| `resources/js/Pages/Painel/Produtos/Importar.tsx`, `ConferirImportacao.tsx`, `Importacao.tsx`, `resources/js/Components/painel/estoque/` | As telas |
| `tests/Feature/ImportacaoEstoqueTest.php`, `tests/Unit/PlanilhaEstoqueTest.php`, `LeitorXlsxTest.php` | Testes |

## Primeira importação (05/11/2026)

Planilha de 2.784 SKUs (3.365 peças, R$ 659 mil a preço de venda, 25 fornecedores): 811 produtos novos, 1.560 tamanhos novos, 254 estoques corrigidos, 25 preços, 57 produtos desativados e 20 marcas criadas, mais as categorias Bolsas, Calçados e Outros. O site passou de 1.714 para 3.279 peças à venda. Ficaram de fora o forro da Makro, as ribanas da Lunelli e as sacolas sem preço (66 peças).

## Planilhas de 15 e 16/12/2026

- **SKU de 16/12**, como estoque inteiro (2.836 tamanhos, 3.372 peças): 156 produtos novos, 15 tamanhos novos, 99 estoques, 32 preços, 314 tamanhos zerados e 100 produtos desativados. O site foi de 3.313 para 3.264 peças: 3.372 menos 42 em condicional e 66 de tecidos e sacolas.
- **Marcas de 15/12** (1.257 linhas, 25 nomes de marca): 1.173 custos e 100 marcas corrigidas.
