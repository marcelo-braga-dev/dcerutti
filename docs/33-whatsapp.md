# 33 · WhatsApp integrado ao painel

Análise e plano de 14/12/2026 · situação: **conversas, envio pelas outras telas, avisos automáticos e indicadores prontos; número de teste conectado em 14/12/2026** ([o que já existe](#0-o-que-já-existe)) · decisão [D-37](10-decisoes.md) · parte dos módulos do capítulo [26](26-atendimento-e-vitrines.md) (números da loja, atendimento, respostas prontas e pós-venda), que continuam valendo.

## 0. O que já existe

Feito em 14/12/2026, com as respostas da loja: risco aceito (WA-01), conexão por QR code (WA-02) e uso por toda a equipe, menos clientes (WA-03).

| Pronto | Ainda não |
|---|---|
| GOWA 10.1.0 como serviço próprio, com limpeza diária do histórico interno | Prova com celular do áudio gravado, vídeo, documento e avisos |
| Conectar por QR code em **Equipe → Números de WhatsApp → o número** | Texto novo da política de privacidade no ar (WA-07; [rascunho](#81-rascunho-para-a-política)) |
| **Atendimento → WhatsApp**, e o ícone no alto que abre o mesmo chat por cima de qualquer página do painel e do caixa; visual novo em 14/12/2026 com a foto do contato: receber e responder, foto, vídeo, documento, áudio gravado, peça do catálogo, respostas prontas, nota interna | Avisos 24 a 30 da [seção 4.3](#43-avisar-a-cliente-na-hora-certa) e aviso à equipe (37) |
| Botões de WhatsApp do painel e do caixa abrem uma janela com o texto pronto e enviam pela conversa. Sem conversa com a pessoa, abrem o WhatsApp, como antes | Origem do contato (31 a 34), peças parecidas (17), vitrine (18) e localização (21) |
| Pedido (com a imagem), condicional, link de pagamento e cupom a partir da conversa | Inteligência artificial (4.6) |
| Avisos automáticos, **desligados de início**: fora do horário, pagamento aprovado e andamento do pedido | |
| Indicadores: tempo até responder, quem espera, mensagens por pessoa e quantas compraram | |
| **Configurações → WhatsApp**: horário, avisos, limites e prazos de guarda | |

**Conferido:** testes automáticos com o motor simulado e, em 14/12/2026, um número de teste real: leitura do QR, recebimento de texto e áudio (em até 1,5 s), foto enviada pelo painel e lida, respostas do celular aparecendo no painel e reconexão sozinha depois de reiniciar o serviço. **Falta conferir** com celular: áudio gravado no painel, vídeo, documento e avisos automáticos. Onde as seções 9 a 13 descreviam outra forma, vale o que está marcado como *entregue*.

## 1. Em resumo

A vendedora passa a ler e responder a cliente dentro do painel, com a ficha, a sacola e os pedidos ao lado, e envia peça, condicional, pedido e link de pagamento sem trocar de tela. A conversa fica guardada no sistema, e a gestora passa a medir a resposta de verdade, não o clique.

| Pergunta | Resposta |
|---|---|
| Com o quê? | **GOWA 10.1.0**, escolhido pela loja. Roda no nosso servidor, sem mensalidade |
| Qual o maior risco? | O GOWA não é oficial, e o WhatsApp **pode bloquear o número**. O piloto usa um chip secundário, nunca o número principal |
| E se bloquear? | O chat avisa e oferece **Abrir WhatsApp**, o link de antes. Pedidos, vendas e atendimentos não dependem do GOWA. A API oficial é o plano B, sem refazer as telas |
| Quanto tempo? | **22 a 29 dias** de desenvolvimento para o essencial (fases 0 a 5) e 2 semanas de piloto. Automações e inteligência artificial são opcionais: mais 7 a 10 dias |
| O que falta para usar? | Ler o QR code com o celular da loja e, antes de clientes reais, o [backup do banco](#16-antes-de-começar) e o texto de privacidade |

**Como ler:** as seções 2 a 8 explicam o que muda no dia a dia e servem para a loja decidir. As seções 9 a 15 são para quem vai desenvolver.

## 2. Como é hoje e o que falta

O sistema já sabe quem atender, o que enviar e quando retomar. O que ele não vê é a conversa.

| Hoje | Consequência |
|---|---|
| O botão abre o WhatsApp em outra aba, com o texto pronto | A vendedora vai e volta, e registra à mão o que combinou |
| Quem escreve direto para a loja só aparece no painel se alguém lançar | Contato novo pode ser esquecido |
| O histórico guarda o clique, não a resposta | Não se sabe quanto tempo a cliente esperou |
| O link só leva texto | Foto é enviada à mão, uma por uma |
| Quem sai da equipe continua com o WhatsApp no aparelho até alguém desconectar | Acesso indevido às conversas |
| Pagamento aprovado, peça que voltou e prazo vencendo avisam só a equipe | A cliente depende de alguém lembrar de escrever |

**O que já existe e será reaproveitado:** números e vínculos (`Numeros`), atendimento e etapas (`Atendimentos`), carteira e rodízio (`Rodizio`), respostas prontas, notificações, pós-venda, avise-me, sacola parada, vitrines, cupons, links assinados (`App\Support\Links`), consentimento de ofertas e o padrão de aviso assinado do Mercado Pago.

## 3. Os caminhos possíveis

| | Links (hoje) | **GOWA** | API oficial da Meta | Ferramenta pronta (Chatwoot e similares) |
|---|---|---|---|---|
| Conversa no painel | Não | Sim | Sim | Em outro sistema |
| Custo do canal | Zero | Zero, usa o servidor atual | Por mensagem (abaixo) | O do canal, mais hospedagem ou mensalidade |
| Risco de bloqueio | Baixo | **Real** | Baixo, seguindo as regras | Depende do canal ligado a ela |
| Celular da loja continua normal | Sim | Sim | Sim, no modo de convivência | Depende do canal |
| Escrever primeiro para a cliente | Livre | Livre, com os nossos limites | Só com modelo aprovado pela Meta, fora das 24 h | Depende do canal |
| Botões, lista e catálogo na conversa | Não | Experimental: não usar | Sim | Depende do canal |
| Estoque, sacola e pedido ao lado | Sim, sem a conversa | Sim | Sim | Exige outra integração |
| Depende de aprovação | Não | Não | Sim, da Meta | Depende do canal |

**Escolha: GOWA, atrás de uma camada trocável.** O painel nunca fala direto com o GOWA, e sim com um contrato chamado `Motor`. Se o risco não compensar, escreve-se um `MotorOficial`, e as telas, a fila e o histórico continuam.

### Quanto custaria a API oficial

É a referência para decidir se vale trocar depois.

- A [página de preços da Meta](https://developers.facebook.com/docs/whatsapp/pricing) diz que cada número tem **1.000 mensagens de atendimento grátis por mês** desde 01/10/2026 e paga a partir da 1.001ª. Mensagem recebida não é cobrada. Conversa que começa por um anúncio de clique para o WhatsApp não é cobrada por até 7 dias, se a loja responder na janela.
- Valores citados por [sites especializados](https://wabaindex.com/learn/whatsapp-api-pricing-brazil) em outubro de 2026: **R$ 0,035** por mensagem de atendimento ou de utilidade e **R$ 0,3217** por mensagem de marketing. Não confirmei esses valores na tabela da própria Meta; confira antes de contratar.
- Exemplo com esses valores: 3.000 respostas e 200 ofertas num mês, em um número, dariam cerca de **R$ 134** (2.000 × 0,035 + 200 × 0,3217).

**Quando trocar de caminho:** uma restrição do WhatsApp durante o piloto, o número virar essencial para o faturamento, ou a loja querer ofertas para muitas clientes.

## 4. Tudo o que dá para fazer

São 40 possibilidades, avaliadas pelo ganho para a loja, pelo que já existe no sistema e pelo risco para o número. A coluna **Fase** aponta para a [seção 14](#14-fases).

**Como a mensagem sai:** 👆 a vendedora toca e envia · 💡 o sistema sugere, a vendedora aprova · ⚙️ sai sozinha, se a gestora ligar.

### 4.1 Atender melhor

| # | Possibilidade | O que muda na prática | Sai | Fase |
|---|---|---|---|---|
| 1 | Caixa de conversas | Ler e responder sem sair do painel | 👆 | 1 e 2 |
| 2 | Ficha ao lado | Tamanhos, últimas compras, sacola e condicional visíveis durante a conversa | — | 1 |
| 3 | Fila por espera | Quem espera há mais tempo vem primeiro | — | 1 |
| 4 | Dona da conversa | A mensagem vai para a vendedora da carteira; contato novo, para quem assumir | — | 1 |
| 5 | Reconhecer o código | `PED-`, `COND-`, `SUG-`, `AT-` ou a referência da peça no texto abrem o item ao lado | — | 1 |
| 6 | Respostas prontas com `/` | Texto já preenchido com nome, peça e preço | 👆 | 2 |
| 7 | Nota interna e passar a conversa | A equipe combina sem a cliente ver | — | 2 |
| 8 | Foto, áudio, vídeo e documento | Tudo pela mesma tela, com prévia | 👆 | 2 e 4 |
| 9 | Situação da mensagem | Enviada, entregue, lida ou falhou, com o motivo | — | 2 |
| 10 | Busca nas conversas | Achar "casaco verde" em qualquer conversa permitida | — | 4 |
| 11 | Aviso fora do horário | "Recebemos sua mensagem, voltamos às 9h", uma vez por dia e por cliente | ⚙️ | 6 |

### 4.2 Vender pela conversa

| # | Possibilidade | O que muda na prática | Sai | Fase |
|---|---|---|---|---|
| 12 | Enviar peça | Busca o estoque e manda foto, preço, tamanhos livres e link | 👆 | 3 |
| 13 | Montar o condicional ali mesmo | As peças conversadas viram o condicional, e o link volta na conversa | 👆 | 3 |
| 14 | Virar pedido | Cliente, peças e vendedora já preenchidos | 👆 | 3 |
| 15 | Link de pagamento | Pix ou cartão (D-34) enviado pela conversa | 👆 | 3 |
| 16 | Aplicar cupom | Mostra os cupons que valem para aquela cliente | 👆 | 3 |
| 17 | Peças parecidas | Se esgotou, sugere outras do mesmo tamanho e categoria | 💡 | 3 |
| 18 | Enviar vitrine | Manda a seleção pronta da semana | 👆 | 3 |
| 19 | Comprovante do caixa | A venda do balcão chega no WhatsApp da cliente com um toque | 👆 | 3 |
| 20 | Cartão do pedido como imagem | A imagem que já existe no link vai direto na conversa | 👆 | 3 |
| 21 | Localização da loja | Envia o mapa para quem vai retirar | 👆 | 4 |

### 4.3 Avisar a cliente na hora certa

Todos já têm o gatilho no sistema. Falta o aviso chegar à cliente.

| # | Aviso | Gatilho que já existe | Sai | Fase |
|---|---|---|---|---|
| 22 | Pagamento aprovado | Confirmação do Mercado Pago | 💡, depois ⚙️ | 6 |
| 23 | Pedido separado, enviado ou entregue | Mudança de `entregaSituacao` | 💡, depois ⚙️ | 6 |
| 24 | Pedido ou condicional perto do prazo | `prazosVencendo` e `sugestoesVencendo` | 💡 | 6 |
| 25 | A peça que ela pediu voltou | `aviso_estoque`; ela mesma pediu o aviso | 💡 | 6 |
| 26 | Sacola parada | `avisarSacolasParadas` | 💡 | 6 |
| 27 | Pix perto de vencer | Cobrança aberta | 💡 | 6 |
| 28 | Retomada e pós-venda | Retornos e `pos_venda_contato` | 💡 | 3 |
| 29 | Cupom da próxima compra | Cupom gerado na venda | 💡 | 6 |
| 30 | Peça favorita em promoção | Favoritos e promoções. **Só para quem aceitou ofertas** | 💡 | 6 |

Sacola parada fica em 💡 de propósito: a cliente não pediu o aviso, e receber "você esqueceu algo" sem ninguém por trás pode incomodar.

### 4.4 Trazer contato novo

| # | Possibilidade | O que muda na prática | Fase |
|---|---|---|---|
| 31 | Origem no texto | Cada botão da loja e das vitrines leva um código curto. O painel sabe de onde a pessoa veio e qual peça viu | Já: não precisa do GOWA |
| 32 | QR code na loja física | Na vitrine, no provador e na sacola: abre a conversa com o assunto pronto | Já: não precisa do GOWA |
| 33 | Anúncio de clique para o WhatsApp | O código da campanha chega na primeira mensagem, e a venda fica ligada ao anúncio | 5 |
| 34 | Instagram para WhatsApp | O link da bio e as vitrines já existem; com a origem, dá para medir | Já |

### 4.5 Gestão

| # | Possibilidade | O que muda na prática | Fase |
|---|---|---|---|
| 35 | Tempo de resposta real | Primeira resposta, espera atual e conversas sem retorno, por pessoa | 5 |
| 36 | Da conversa à venda | Quantas conversas viraram pedido, por origem e vendedora | 5 |
| 37 | Aviso à equipe | Pedido novo e número desconectado chegam no WhatsApp da vendedora ou da gestora | 6 |

### 4.6 Inteligência artificial (opcional)

A IA **sugere, e uma pessoa envia**. Ela nunca promete preço, desconto, prazo ou estoque.

| # | Possibilidade | O que muda na prática | Fase |
|---|---|---|---|
| 38 | Transcrever áudio | Ler o áudio de 2 minutos em 10 segundos, e achá-lo na busca | 7 |
| 39 | Sugerir resposta e resumir | Rascunho com o estoque real; resumo quando a conversa muda de vendedora | 7 |
| 40 | Achar peça por foto | A cliente manda uma foto, e o painel sugere as parecidas do estoque | 7 |

Exige contratar um serviço, com custo por uso, e mandar a ele trechos da conversa. Por isso depende de aprovação, de citação na política de privacidade e de uma chave própria para ligar e desligar.

### 4.7 O que não fazer

| Ideia | Por que não |
|---|---|
| Disparo em massa e lista comprada | É o caminho mais curto para o bloqueio, e fere o consentimento |
| Robô que conversa sozinho | O atendimento pessoal é o diferencial da loja |
| Botões e listas na mensagem | No GOWA são experimentais, e podem não aparecer no aparelho da cliente |
| Grupos, canais e status pelo sistema | Trazem conversa de terceiros e pouco ganho. A equipe segue usando no celular |
| Ligações | Entraram só na 10.2.0, em dezembro de 2026. Muito novo, e o celular já resolve |
| Código de acesso da cliente por WhatsApp | Se o número cair, ninguém entra na loja. Senha e Google continuam |
| Esconder que é automático, simular digitação ou variar o texto para enganar o WhatsApp | Não protege de verdade e piora a situação se for notado |

### 4.8 Por onde começar

As cinco que mais mudam o dia a dia, na ordem:

1. **Caixa de conversas com fila por espera** (1 a 4): ninguém fica sem resposta.
2. **Enviar peça com estoque real** (12): a tarefa mais repetida do atendimento.
3. **Pedido e pagamento na conversa** (14 e 15): menos passos entre o "quero" e o dinheiro.
4. **A peça voltou** (25): a cliente já pediu, então é venda quase pronta.
5. **Pagamento aprovado e pedido enviado** (22 e 23): acaba a pergunta "deu certo?".

As possibilidades 31, 32 e 34 podem ser feitas **agora**, sem GOWA e sem risco. Parte dos textos já ajuda: a página do produto manda nome, referência e tamanho. O link da peça e as vitrines mandam só o nome, e os botões gerais da loja não dizem a origem.

## 5. As telas

### 5.1 Conversas (`/painel/conversas`)

```
┌ Conversas ──────────────────────────────────────────────────────────────────┐
│ [Responder 3] [Minhas] [Novas 1] [Todas]            🔍 nome, telefone, texto │
├─────────────────────┬────────────────────────────────┬──────────────────────┤
│ Juliana M.   12 min │ Juliana M. · número Online 1   │ Cliente da Ana       │
│ Tem esse no M?      │                                │ Veste M · calça 40   │
│─────────────────────│  Oi! Ainda tem o casaco verde? │ Comprou há 34 dias   │
│ Patrícia A.   8 min │                          14:02 │                      │
│ 🎤 Áudio 0:21       │     Tem P, M e G. R$ 259,90    │ Sacola: 2 peças      │
│─────────────────────│     Ana · 14:05 · lida         │ R$ 418,80            │
│ +55 49 9••••  3 min │  Tem esse no M?          14:06 │                      │
│ Novo · Oi, vi no... │  ┄ nota: prefere provar em casa│ Condicional SUG-142  │
│                     ├────────────────────────────────┤ vista hoje           │
│                     │ Escreva para a Juliana...      │                      │
│                     │ [Peça][Pronta][Foto][Nota] [➤] │ [Pedido][Condicional]│
└─────────────────────┴────────────────────────────────┴──────────────────────┘
```

| Elemento | Comportamento |
|---|---|
| **Ordem da lista** | *Entregue.* Sempre da mensagem mais recente para a mais antiga, em qualquer filtro, separada em Hoje, Ontem, Últimos 7 dias e Mais antigas. Mostra 80 e cresce com **Mostrar mais conversas** |
| **Número do WhatsApp** | *Entregue.* Seletor no alto da lista, com a situação e quem espera em cada número. Só aparecem os números a que a pessoa está ligada, e a lista é sempre de um só |
| **Cor do número** | *Entregue.* Escolhida no cadastro, entre oito. Pinta o chat inteiro, a janela e o cartão do número. Vermelho fica de fora, pois indica demora ou erro |
| **Sem responsável e Minhas** | Só para quem supervisiona o número escolhido |
| **Foto do contato** | *Entregue.* A do WhatsApp, guardada reduzida em pasta privada e conferida no máximo uma vez por dia. Sem foto, as iniciais. Some com "Não é cliente", com a exclusão da conta e quando a pessoa tira a foto |
| **Status** | *Entregue.* Esperando, Atendendo e Resolvida, nos botões da conversa e nos filtros da lista. Mensagem da cliente volta para Esperando; resposta da equipe, para Atendendo; mensagem automática não muda nada |
| **Áudio** | *Entregue.* Desenho do som, velocidade 1×, 1,5× e 2×, um por vez. Ao gravar, envia direto ou depois de ouvir |
| **Escrever** | Enter envia, Shift+Enter quebra a linha, `/` abre as respostas prontas. O rascunho fica salvo por conversa |
| **Mensagem enviada** | Aparece na hora e muda: enviando, enviada, entregue, lida ou falhou, com o motivo e **Tentar de novo** |
| **Nota interna** | Fundo e ícone próprios, e o botão muda para **Salvar nota**. Não pode ser confundida com mensagem à cliente |
| **Foto** | Colar, arrastar ou escolher, sempre com prévia antes do envio |
| **Duas pessoas** | Quem abre uma conversa alheia vê "Ana está atendendo", e o campo fica bloqueado |
| **Celular** | Lista, conversa e ficha são três telas. Campo fixo embaixo, botões de pelo menos 44 px, e voltar mantém a posição na lista |
| **Acessibilidade** | Tudo pelo teclado, situação da mensagem também em texto, e mensagem nova anunciada ao leitor de tela |
| **Sem conversa** | Explica o próximo passo: conectar um número (gestora) ou aguardar (vendedora) |

### 5.2 O que muda nas telas atuais

| Tela | Mudança |
|---|---|
| **Números de WhatsApp** | Assistente **Conectar**: explica o risco, mostra o QR que se renova ou o código para digitar, e confere se o aparelho lido é o do cadastro. Cada cartão mostra conectado, reconectando, desconectado ou restrito |
| **Quadro de atendimento** | O cartão ganha "Aguardando resposta há 12 min" e abre a conversa |
| **Ficha, pedido, condicional, sacola, avise-me e pós-venda** | O botão de WhatsApp abre uma gaveta com o texto pronto, sem sair da página. Sem número conectado, abre o link, como hoje |
| **Caixa** | O comprovante vai direto para a cliente. O fechamento continua por link, pois a pessoa escolhe o destino |
| **Barra superior** | Contador de conversas a responder. Som opcional, desligado de início |
| **Configurações** | Nova página **WhatsApp**: ligar o módulo, limites, horário, automações e prazos de guarda |
| **Privacidade** | Texto novo sobre a guarda das conversas |
| **Como usar** | Passo novo: responder, assumir, enviar peça e o que fazer se o número cair |
| **Loja da cliente** | Nada muda, fora os textos com origem (31) |

O menu ganha **Conversas** como primeiro item do grupo Atendimento, com o contador.

### 5.3 Uma venda, do oi ao pagamento

1. A cliente escreve. A mensagem aparece em **Responder**, já com a ficha reconhecida pelo telefone.
2. Ana toca em **Peça**, escolhe o casaco e envia foto, preço, tamanhos e link.
3. A peça entra no atendimento, no tamanho M.
4. **Criar pedido** manda o resumo na mesma conversa, e em seguida o link de pagamento.
5. O pagamento aprova, a equipe é avisada, e o painel deixa pronta a confirmação para a cliente.

## 6. Regras do atendimento

### 6.1 De quem é a conversa

| Quem escreveu | Para quem vai |
|---|---|
| Cliente com ficha | A vendedora da carteira (D-30), se ela está ligada àquele número |
| Cliente cuja vendedora não está naquele número | Sem responsável, com a supervisão. Ligada ao número, a vendedora recebe as conversas da carteira dela |
| Contato novo, número com uma pessoa de carteira | Essa pessoa |
| Contato novo, número com várias | Sem responsável: só a supervisão vê, e assume ou passa para alguém |
| Conversa que a própria pessoa começou | Ela |
| Responsável que sai do número | Volta para a dona da carteira, se estiver no número, ou para a supervisão |

*Desde 16/12/2026* o vínculo com o número (`vinculo_numero`) é a única porta de entrada, e cada vínculo pode ser de **supervisor**. Isso substituiu as opções "Toda a equipe atende por este número" e "Todos veem todas as conversas". Número conectado sem supervisor aparece em **Precisa de atenção**, porque ninguém veria os contatos novos.

### 6.2 Conversa e atendimento são coisas diferentes

A **conversa** é permanente: uma por número e contato. O **atendimento** é uma oportunidade de venda, com as etapas de hoje.

- Um "obrigada" não cria atendimento. Ele nasce quando a vendedora adiciona uma peça, marca um retorno ou toca em **Abrir atendimento**.
- Contato novo não vira ficha sozinho. A vendedora escolhe **É cliente** ou **Não é cliente** (fornecedor, engano).
- Com atendimento aberto, uma mensagem recebida traz o retorno para agora. Uma resposta adia para o dia seguinte.

### 6.3 Quem pode o quê

| Ação, nos números a que está ligada | Vendedora e gerente | Supervisora do número | Gestora |
|---|---|---|---|
| Ver conversas | As suas | Todas | Todas |
| Responder | As suas | Todas; nas sem responsável, responder assume | Todas, sem virar dona |
| Passar para outra pessoa do número | Não | Sim | Sim |
| Conectar, pausar ou desconectar número; definir supervisores | Não | Não | Sim |
| Ligar automações e mudar limites | Não | Não | Sim |
| Apagar dados do contato | Não | Não | Sim, com registro |

Quem não está ligado a um número não o vê no seletor do chat, nem a gestora, que pode entrar nele em **Números de WhatsApp**. A ficha da cliente continua só para a carteira. Quem sai de um número perde o acesso às conversas dele **na hora**. Quando a gestora abre uma conversa só para olhar, a cliente não recebe a confirmação de leitura.

## 7. Como proteger o número

### 7.1 Limites

| Situação | Regra inicial |
|---|---|
| Responder quem escreveu nos últimos 7 dias | Sem teto diário, em qualquer horário |
| Chamar quem parou de escrever há mais de 7 dias, ou nunca escreveu para o número (desde 14/12/2026, a pedido da loja) | Até 20 pessoas por dia e por número, com 60 s entre uma e outra |
| Insistir com quem não respondeu | Até 5 mensagens em 24 h |
| Oferta e novidade | Só para quem aceitou ofertas, e uma cliente por vez |
| Duas retomadas seguidas sem resposta | O painel sugere esperar |
| WhatsApp restringiu o número | As retomadas param na hora, até a data que o WhatsApp informar |

São estimativas cautelosas, **não regras publicadas pelo WhatsApp**: cumpri-las reduz o risco, mas não o elimina. Ficam em Configurações e são revistas com os dados do piloto. O dia é contado no horário de Brasília.

### 7.2 Automações sem perder o controle

Toda automação nasce **desligada**, e a gestora liga uma por vez.

1. Começa em 💡: o sistema prepara, e a vendedora envia com um toque, na fila do dia.
2. Só depois de 2 semanas em 💡, sem reclamação, pode passar a ⚙️. E só os avisos 11, 22 e 23, sobre algo que a própria cliente fez.
3. Uma mensagem ⚙️ só sai para quem **já escreveu para aquele número**. Para as outras, vira 💡.
4. Sai entre 8h e 20h. Fora disso, espera. O aviso 11 é a exceção.
5. Cada evento gera no máximo uma mensagem, pela chave única (por exemplo, `pago:PED-000123`).
6. Se a situação mudar antes do envio, como um pedido cancelado, a mensagem é descartada.
7. Na conversa, ela aparece como **automática**, e a resposta da cliente cai na fila da vendedora.

### 7.3 Pedido para parar

O sistema não bloqueia ninguém por palavra: "cancelar" pode ser só o pedido. Frases como "não quero mais ofertas" fazem aparecer um botão, e a pessoa confirma. As ofertas param, e a conversa continua aberta.

## 8. Privacidade (LGPD)

Hoje o sistema não guarda o conteúdo das conversas (D-18 e D-26). Com este módulo, passa a guardar, e isso exige novas regras.

| Tema | Regra proposta |
|---|---|
| **Aviso** | A política de privacidade cita mensagens, fotos e áudios, o motivo e o prazo, **antes** do primeiro contato real |
| **Prazo** | Mensagens por 12 meses, e arquivos por 6. "Não é cliente": 30 dias |
| **Finalidade** | Falar sobre o pedido não exige aceite de ofertas. Oferta exige (`aceitaOfertasEm`) |
| **Exclusão de conta** | Passa a apagar também conversas, mensagens e arquivos |
| **Número exclusivo da loja** | Um celular pessoal traria conversas particulares para o servidor |
| **Dados sensíveis** | Documento, cartão e saúde não devem ser pedidos na conversa. Aviso na tela |
| **Cópia dentro do GOWA** | Ele guarda todo o histórico, inclusive de grupos, e não tem limpeza automática. **Sem a rotina de limpeza testada (fase 0), não há uso com clientes reais** |

O texto da política é da loja, de preferência com revisão jurídica.

### 8.1 Rascunho para a política

**Não está no ar.** Publicar muda a versão da política e pede um novo aceite às clientes.

- *Quais dados coletamos:* "as mensagens, fotos, áudios e documentos que você troca com a loja pelo WhatsApp".
- *Para que usamos:* "guardamos essas conversas para dar continuidade ao seu atendimento, conferir o que foi combinado e registrar o pedido. Alguns avisos sobre o seu pedido podem ser automáticos".
- *Com quem compartilhamos:* "as conversas ficam no servidor contratado pela loja e são vistas só pela equipe que atende você e pela gestão".
- *Por quanto tempo:* "mensagens, por até 12 meses; fotos, áudios e documentos, por até 6 meses; conversas de quem não é cliente, por até 30 dias sem movimento. Se você excluir a conta, apagamos tudo isso do nosso sistema; as mensagens continuam no seu celular".

## 9. Arquitetura

```mermaid
flowchart LR
  C[Cliente] <--> W[WhatsApp]
  W <--> G["GOWA 10.1.0<br/>127.0.0.1:3020"]
  G -->|aviso assinado| E[POST /api/whatsapp/aviso]
  E --> B[(whatsapp_evento)]
  B --> F1[Fila whatsapp-entrada]
  F1 --> M[(conversas e mensagens)]
  P[Painel] -->|consulta 4 s / 15 s| M
  P -->|responder| S[Envio: a única porta de saída]
  A[Automações] --> S
  S --> M
  S --> F2[Fila whatsapp-saida]
  F2 -->|Motor| G
  R[Conferência a cada 5 min] --> G
  R --> M
```

| Escolha | Motivo |
|---|---|
| **GOWA em serviço próprio** (`systemd`, usuário `dcerutti-wa`, porta 3020, só interno) | O GOWA do outro sistema do servidor (porta 3010) não é tocado, e a falha de um não derruba o outro |
| **Gravar o aviso e responder 200 na hora** | O processamento pode falhar e ser refeito sem perder a mensagem |
| **Duas filas próprias** | A fila atual atende o pagamento. Um envio lento não pode atrasá-la |
| **Consulta em vez de tempo real** | Dispensa instalar outro serviço. A sessão é só leitura, porque o PHP-FPM tem 8 processos |
| **Arquivos em `storage/app/private/whatsapp`** | `armazenamento/` é pública |
| **Nenhuma dependência nova** | Laravel, MUI e o ffmpeg já instalado bastam |

### 9.1 Código

```
app/Services/WhatsApp/
  Motor.php          contrato: conectar, situação, enviar, baixar, marcar lida
  MotorGowa.php      API 10.x               MotorFalso.php   testes e ambiente local
  Entrada.php        aviso → conversa       Envio.php        a única porta de saída
  Conversas.php      dona, assumir, passar  Protecao.php     limites e restrições
  Conexoes.php       QR, saúde, desligar    Contato.php      nono dígito e LID
  Midias.php         arquivos privados      Limpeza.php      prazos de guarda
app/Queries/ConversasWhatsApp.php            o que a tela mostra
app/Jobs/            ProcessarAvisoWhatsApp · EnviarMensagemWhatsApp · BaixarMidiaWhatsApp
app/Http/Controllers/  Api/WhatsAppController · Painel/ConversaController
app/Http/Middleware/   SessaoSoLeitura
resources/js/Pages/Painel/Conversas/Index.tsx
resources/js/Components/painel/conversas/   Lista · Balao · Escrever · FichaAoLado · tipos
resources/js/Components/painel/numeros/ConexaoWhatsApp.tsx
```

`BotaoConversa` (ainda não feito) é a peça que troca os links do painel: recebe cliente, texto e contexto, e decide entre a gaveta e o link. Assim, a troca nos 23 arquivos do painel e do caixa que hoje abrem o WhatsApp é mecânica, e desligar o módulo devolve o comportamento atual.

### 9.2 Rotas

| Rota | Uso |
|---|---|
| `POST /api/whatsapp/aviso` | Recebe o GOWA. Sem a assinatura certa, recusa |
| `GET /painel/conversas?n=&c=` | Lista do número escolhido e conversa aberta |
| `GET /api/whatsapp/novidades?versao=` | O que mudou: consulta leve, sem gravar a sessão |
| `POST /painel/conversas/{id}/enviar`, `/peca`, `/nota` e `/tentar/{mensagem}` | Texto ou arquivo, peça, nota interna e nova tentativa |
| `POST /painel/conversas/{id}/assumir` e `/passar` | Responsável |
| `POST /painel/conversas/{id}/lida`, `/contato` e `/atendimento` | Leitura, "não é cliente" e abrir atendimento |
| `GET /painel/conversas/arquivos/{id}` | Arquivo, com a permissão conferida |
| `POST /painel/numeros/vinculos/{id}/supervisor` | Define o supervisor. Só gestora |
| `POST /painel/numeros/{id}/whatsapp/qr`, `/leitura`, `/ajustes` e `/desconectar` | Só gestora |

## 10. Banco de dados

*Entregue:* seis tabelas, na migration `2026_12_14_100000_whatsapp_conversas`. As reações ficam numa coluna da mensagem, e não em tabela própria; o atendimento é achado pela cliente ou pelo telefone, sem `conversaId`.

| Tabela | Colunas principais | Travas |
|---|---|---|
| `whatsapp_conexao` | numeroId, dispositivo, situacao, modo (`leitura`, `completo`), restritoAte, falhas, conectadaEm, conferidaEm | Única por `numeroId` |
| `whatsapp_evento` | requestId, evento, corpo (json), recebidoEm, processadoEm, tentativas, erro | `requestId` único. Apagado 7 dias depois de processado |
| `whatsapp_conversa` | conexaoId, contatoJid, contatoLid, telefone, nome, clienteId, responsavelId, naoLidas, esperandoDesde, resolvidaEm, ultimaRecebidaEm, ultimaMensagemEm, tipoContato, origem | Única por `conexaoId` e `contatoJid` |
| `whatsapp_mensagem` | conversaId, externoId, direcao, tipo, texto, autorId, automatica, situacao, motivoFalha, respondeAId, chave, contexto (json), horarioEm, entregueEm, lidaEm | `externoId` único por conversa; `chave` única |
| `whatsapp_midia` | mensagemId, caminho, tipoReal, tamanho, duracao, situacao, apagadaEm | Única por mensagem |
| `whatsapp_ocorrencia` | conexaoId, tipo, detalhe, usuarioId, criadaEm | Só cresce. Queda que o motor refaz sozinho em segundos não entra; se demorar, a conferência anota e avisa |

- `contexto` liga a mensagem ao que ela levou: peça, pedido, condicional, cupom ou vitrine. É a base dos resultados da possibilidade 36.
- Índices da tela: `whatsapp_conversa (responsavelId, esperandoDesde)`, `whatsapp_conversa (conexaoId, ultimaMensagemEm)` e `whatsapp_mensagem (conversaId, horarioEm)`.
- Os limites e prazos ficam em `Config::PADRAO`, na chave `whatsapp`. Sem `WHATSAPP_URL` no `.env`, o módulo some.

**Telefone:** o WhatsApp pode devolver o celular brasileiro sem o nono dígito. Guardamos o endereço original para enviar e a versão com 11 dígitos para achar a ficha. Às vezes vem um código interno (LID) no lugar do telefone: a conversa funciona, e a tela pede o número antes de criar a ficha. Quando o telefone aparece, as duas conversas são unidas. Número estrangeiro conversa, mas não vira ficha, porque a RN-02 exige 11 dígitos.

## 11. Entrada e saída de mensagens

### 11.1 Entrada

1. Confere a assinatura (`X-Webhook-Signature-256`, que inclui o horário) e recusa aviso com mais de 5 minutos.
2. Grava em `whatsapp_evento`. O `X-Webhook-Request-Id` é o mesmo em todas as tentativas, então a repetição é ignorada.
3. Responde 200 e coloca na fila.
4. Acha ou cria a conversa, a ficha e a responsável.
5. Grava a mensagem, ordenada pelo horário do WhatsApp, e atualiza a espera e as notificações.
6. Baixa o arquivo em outra tarefa, só das conversas aceitas.

### 11.2 Saída

Nenhuma tela e nenhuma automação chama o GOWA. Tudo passa por `Envio`:

1. Confere pessoa, conversa, número e limites.
2. Grava a mensagem com uma `chave` única: dois cliques geram uma só.
3. A fila envia uma por vez por número, na ordem, com a chave no cabeçalho `Idempotency-Key`.
4. A situação só avança: enviada, entregue e lida.

**Sem resposta do GOWA:** repetir com a mesma chave devolve o primeiro envio, em vez de mandar de novo. O sistema tenta mais uma vez e, se a dúvida continuar, marca "não confirmada" e pede que a vendedora confira. Nunca cria outra chave sozinho.

### 11.3 Conferência

A cada 5 minutos, uma tarefa compara as mensagens recentes do GOWA com as do banco e busca o que faltou. É a rede de segurança para uma parada do site.

## 12. Instalação e segurança

```
APP_HOST=127.0.0.1                  APP_PORT=3020
APP_OS=DCerutti                     APP_BASIC_AUTH=(gerada na instalação)
APP_STATICS_REQUIRE_AUTH=true       APP_UI_ENABLED=false
APP_UI_AUTO_UPDATE=false            MCP_ENABLED=false
WHATSAPP_AUTO_DOWNLOAD_MEDIA=false  WHATSAPP_AUTO_MARK_READ=false
WHATSAPP_WEBHOOK=https://dcerutti.com.br/api/whatsapp/aviso
WHATSAPP_WEBHOOK_SECRET=(gerado)    WHATSAPP_WEBHOOK_INCLUDE_OUTGOING=false
WHATSAPP_WEBHOOK_MAX_ATTEMPTS=20    WHATSAPP_WEBHOOK_RETRY_DELAY=1s
WHATSAPP_WEBHOOK_IGNORE_JIDS=@g.us,@newsletter,status@broadcast
WHATSAPP_WEBHOOK_EVENTS=message,message.reaction,message.revoked,message.edited,
  message.ack,device.paired,device.connected,device.disconnected,
  device.logged_out,device.temporary_ban,device.reachout_timelock
```

- **Instalar ou atualizar:** `bash deploy/whatsapp-instalar.sh`, como root. Pode rodar de novo: mantém as senhas e a sessão. O serviço é o `dcerutti-whatsapp`, em `/opt/dcerutti-whatsapp`, com usuário próprio (`dcerutti-wa`).
- **Versão fixa**, conferida pelo código de verificação do arquivo, e nunca atualizada sozinha. A 10.2.0 saiu em 13/12/2026; para este plano, ela é igual à 10.1.0.
- **20 tentativas de aviso, não 5:** com o padrão, se o site recusar o aviso durante uma publicação, o GOWA desiste em cerca de 15 segundos. Com 20, insiste por uns 14 minutos.
- **Resposta dada pelo celular** também chega ao painel, com `is_from_me: true`. O que sai pelo próprio painel não volta como aviso, porque `WHATSAPP_WEBHOOK_INCLUDE_OUTGOING` fica em `false`: essas mensagens já estão gravadas.
- **Filas:** conexão própria (`whatsapp`), com devolução em 240 s, acima do limite de cada tarefa, para nunca rodar em dobro. São dois processos no PM2: `dcerutti-wa-entrada` e `dcerutti-wa-saida`.
- **Senhas** só no `.env` e no arquivo do serviço. O texto das mensagens não vai para os logs.
- **Sessão:** quem copia a pasta `storages/` do GOWA pode usar o número. O backup dela é criptografado.
- **Arquivos recebidos:** tipo conferido pelo conteúdo; executável e HTML são recusados; documento só baixa, não abre na página. Até 16 MB para enviar e 25 MB para receber.
- **Microfone:** hoje bloqueado em `deploy/nginx.conf`. Será liberado só para o próprio site, na fase 4.

## 13. Quando algo falha

| Falha | O que o sistema faz | O que a equipe vê |
|---|---|---|
| Site fora por alguns minutos | O GOWA insiste, e a conferência busca o que faltou | As mensagens, na ordem certa |
| GOWA parado | O serviço reinicia sozinho; 3 testes seguidos com falha avisam a gestora | "Reconectando" e o botão do link comum |
| Número desconectado no celular | Para os envios e avisa a gestora | **Conectar de novo** |
| Bloqueio temporário | Para tudo até o fim do prazo. Não tenta reconectar em sequência | Motivo, prazo e "atenda pelo celular" |
| Bloqueio definitivo | O número vira "só link", e o número padrão assume | O histórico continua no painel |
| Versão recusada pelo WhatsApp | Registra `client_outdated` e avisa | Aviso de manutenção |
| Arquivo expirado | Tenta por até 24 h | "Não foi possível baixar. Veja no celular" |

**Botão de emergência:** na página do número, a gestora desliga o envio (o painel só recebe) ou desconecta.

**Atualização do GOWA:** cópia de segurança, teste no número de testes, repetição dos avisos gravados na fase 0, troca do programa e volta à versão anterior se algo falhar.

## 14. Fases

Estimativas para uma pessoa desenvolvendo. Cada fase termina com testes passando e os documentos da [seção 18](#18-documentos-a-atualizar) em dia.

| Fase | Entrega | Dias | Pronto quando |
|---|---|---|---|
| **Já** (opcional) | Origem nos textos da loja e QR codes (31, 32, 34) | 1 | Cada botão público leva um código que identifica a origem |
| **0** Base e prova | Backup do banco, GOWA como serviço, número de testes, avisos reais gravados sem dados pessoais, limpeza do histórico interno | 2 a 3 | O serviço volta sozinho, o backup é restaurado num banco de teste e a limpeza não derruba a conexão |
| **1** Conectar e ler | Tabelas, motor, entrada, filas, conferência, assistente de conexão, tela de leitura, acesso, prazos de guarda | 6 a 7 | 200 mensagens de teste chegam sem perda nem repetição, com o site desligado por 5 minutos no meio |
| **2** Responder | Texto, foto, respostas prontas, notas, assumir e passar, limites, botão de emergência | 5 a 6 | Clique duplo, queda no meio e duas pessoas juntas nunca repetem mensagem |
| **3** Vender | Peça, condicional, pedido, pagamento, cupom, `BotaoConversa` em todas as telas, quadro e pós-venda | 4 a 6 | Uma venda completa acontece sem sair do painel |
| **4** Áudio e acabamento | Gravar áudio, vídeo, documento, reações, busca, som | 2 a 3 | O áudio toca como mensagem de voz no iPhone e no Android |
| **5** Gestão | Tempo de resposta, conversão, origem, saúde dos números, tutorial | 3 a 4 | Os números batem com uma contagem manual de um dia |
| **Essencial** | | **22 a 29** | |
| **6** Automações | Avisos da [seção 4.3](#43-avisar-a-cliente-na-hora-certa), fora do horário e aviso à equipe | 4 a 5 | Cada evento gera uma mensagem, e nenhuma sai para quem não escreveu antes |
| **7** IA | Transcrição, rascunho, resumo e busca por foto | 3 a 5, só após contratar o serviço | Em 50 conversas de teste, nenhuma sugestão inventa preço ou estoque |

**Piloto (2 semanas, a partir do fim da fase 3):** um número secundário e uma ou duas vendedoras. Nos primeiros 3 dias, só leitura no painel, com resposta pelo celular. Depois, resposta pelo painel. Retomadas, só na segunda semana.

| O piloto segue se | O piloto para se |
|---|---|
| Nenhuma mensagem perdida nem repetida | O WhatsApp restringir o número |
| A equipe preferir o painel ao celular | Uma conversa aparecer para quem não devia |
| A primeira resposta ficar mais rápida que nos 3 dias de leitura | A loja ou o caixa ficarem lentos por causa do módulo |

## 15. Testes

Nenhum teste automático toca no WhatsApp real: o ambiente usa o `MotorFalso`, e uma chamada externa não prevista faz o teste falhar.

| Tipo | O que cobre |
|---|---|
| Entrada | Resposta dada pelo celular, assinatura errada ou velha, aviso repetido, fora de ordem, confirmação antes da mensagem, tipo desconhecido, grupo |
| Contato | Com e sem nono dígito, LID, estrangeiro, duas fichas com o mesmo telefone, união de conversas |
| Acesso | Vendedora não lê, não baixa e não responde conversa de outra; perde o acesso ao sair do número |
| Envio | Clique duplo, tempo esgotado, mesma chave, ordem, limite na virada do dia, restrição, número desconectado |
| Automação | Desligada não envia; um evento, uma mensagem; pedido cancelado antes do envio; horário; quem não aceitou ofertas |
| Arquivos | Tipo falso, tamanho, link sem login, exclusão junto com a conversa |
| Contrato | Os avisos reais da fase 0, repetidos a cada troca de versão do GOWA |
| Ponta a ponta | Conectar, ler, assumir, enviar peça, criar pedido e voltar ao link, no computador e no celular |
| Carga | 10 pessoas com a tela aberta e 1.000 mensagens, sem deixar a loja lenta |

## 16. Antes de começar

Dois problemas do servidor, encontrados em 13/12/2026, foram **resolvidos em 14/12/2026**:

1. **Backup parado desde 30/11.** O script voltou (`deploy/backup-mysql.sh`), agora com as conversas e os arquivos enviados, e a restauração foi testada num banco à parte. Falta uma cópia fora do servidor.
2. **Planilhas de estoque baixáveis sem login.** Foram para a pasta privada, e o nginx só entrega foto e vídeo em `/arquivos/`.

Clientes reais também dependem da virada para produção ([19](19-lancamento.md)): o banco deste servidor é de teste.

## 17. Decisões da loja

| # | Pergunta | Recomendação | Trava |
|---|---|---|---|
| WA-01 | Aceita o risco de perder o número usado no GOWA? | **Respondida em 14/12/2026: aceito** | — |
| WA-02 | Qual número e qual aparelho? | **Respondida: o que ler o QR code** na página do número. Continua a recomendação de um chip da loja, sem conversas pessoais | — |
| WA-03 | Quem usa? | **Respondida: toda a equipe** (vendedora, gerente e gestora), menos clientes | — |
| WA-04 | Contato novo em número com várias pessoas? | Quem responder primeiro assume | Fase 1 |
| WA-05 | Por quanto tempo guardar? | 12 meses de mensagens e 6 de arquivos | Fase 1 |
| WA-06 | Assinar com o nome da vendedora? | Só em número usado por mais de uma pessoa | Fase 2 |
| WA-07 | Quem aprova o novo texto de privacidade? | A loja, de preferência com revisão jurídica | Piloto |
| WA-08 | Quais avisos podem sair sozinhos? | Só 11, 22 e 23, depois de 2 semanas com aprovação manual | Fase 6 |
| WA-09 | Contratar inteligência artificial? | Decidir depois do piloto, começando pela transcrição de áudio | Fase 7 |

## 18. Documentos a atualizar

| Documento | Mudança | Quando |
|---|---|---|
| [26](26-atendimento-e-vitrines.md) | "O sistema não controla o aparelho" deixa de valer nos números conectados; indicadores passam a medir a mensagem; caminhos `src/…` do sistema antigo | Fases 1 e 5 |
| [10](10-decisoes.md) | D-18 e D-26 ganham a exceção do conteúdo das conversas; D-29 ainda diz que o servidor não tem ffmpeg | Fase 1 |
| [02](02-requisitos.md), [04](04-banco-de-dados.md), [05](05-fluxos.md), [06](06-permissoes.md) | Requisitos, tabelas, fluxo da conversa e matriz de acesso | Cada fase |
| [07](07-ambiente-e-deploy.md), [15](15-operacao.md) | Serviço do GOWA, filas, backup, atualização e o que fazer se o número cair | Fase 0 |
| [12](12-guia-de-uso.md), [14](14-testes.md) | Guia da equipe e testes | Cada fase |
| Política de privacidade | Guarda de mensagens, fotos e áudios | Antes do piloto |

## 19. Fontes

- Código e documentos deste projeto, em 14/12/2026.
- [GOWA (go-whatsapp-web-multidevice)](https://github.com/aldinokemal/go-whatsapp-web-multidevice): código e documentação das versões 10.1.0 e 10.2.0.
- [Preços da plataforma do WhatsApp](https://developers.facebook.com/docs/whatsapp/pricing), da Meta.
- [Tarifas para o Brasil](https://wabaindex.com/learn/whatsapp-api-pricing-brazil), de terceiros.
- [Uso do mesmo número no aplicativo e na API](https://docs.360dialog.com/docs/hub/embedded-signup/whatsapp-coexistence), de um parceiro da Meta.
