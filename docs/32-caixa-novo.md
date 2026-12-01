# 32 · Caixa novo (PDV da loja física)

Análise e plano de 30/11/2026 · situação: **implementado em 30/11/2026** (servidor de teste) · substitui a tela do [22 · Caixa](22-caixa.md) (as regras de preço, desconto, cupom e confirmação continuam as mesmas).

O caixa é onde a loja recebe dinheiro: precisa ser rápido no balcão, impossível de errar a conta, fácil de conferir no fim do dia e seguro contra desvio. A versão de outubro (doc 22) resolveu a venda; esta resolve **o caixa como um todo**.

## 1. Análise da versão atual

**O que já é bom e fica:** catálogo inteiro no navegador (busca e filtros na hora), código da etiqueta + Enter, card por modelo com a grade de tamanhos, desconto por peça e geral com limite da vendedora, cupom, várias formas no mesmo pagamento, troco, comprovante no WhatsApp e na térmica de 80 mm, venda guardada no navegador, e **o servidor confere tudo de novo** (preço, limite, parcelas, soma).

**Problemas encontrados:**

| # | Problema | Risco |
|---|---|---|
| A1 | Sem chave de idempotência: rede caindo na hora de confirmar + clicar de novo pode **gravar a venda duas vezes** | dinheiro/estoque |
| A2 | Sem **turno de caixa**: não há fundo de troco, sangria, suprimento nem conferência da gaveta; diferença no dinheiro passa despercebida | segurança |
| A3 | Confirmação e pagamentos em **transações separadas**: falha entre as duas deixa venda confirmada sem pagamento | integridade |
| A4 | Desconto acima do limite **trava a vendedora** (o gestor precisa entrar com a conta dele) e não fica registrado quem autorizou | operação, auditoria |
| A5 | Uma venda por vez: não dá para **deixar em espera** e atender outra cliente | operação |
| A6 | Leitor de código só funciona com o cursor na busca | velocidade |
| A7 | Cobrar só com campos de texto: sem teclado numérico, sem **QR do Pix**, sem atalhos por forma | velocidade |
| A8 | Cliente sem nenhuma informação (quantas compras, quanto gasta, tamanhos) | venda consultiva |
| A9 | "Vendas do dia" é uma lista; o fechamento é só texto, sem conferência nem histórico por turno | gestão |
| A10 | Visual denso, sem feedback sonoro, sem atalhos visíveis, sem tela de ajuda | experiência |

## 2. O que muda

### 2.1 Turno do caixa (abertura, movimentos e fechamento)
- **Abrir o caixa** com o **fundo de troco** (sugestão: o que ficou na gaveta no último fechamento). Um turno aberto por vez, para a loja (a gaveta é uma só). Sem turno aberto, o caixa não registra venda.
- **Sangria** (tirar dinheiro, ex.: depósito) e **suprimento** (pôr troco), com motivo; sangria não passa do que há na gaveta.
- **Fechar o caixa** com **contagem às cegas**: conta-se o dinheiro (com calculadora de cédulas e moedas) sem ver o esperado; o sistema mostra a **diferença** depois. A vendedora não vê o esperado antes de contar; o gestor vê.
- Relatório do turno (vendas por forma, troco, sangrias, suprimentos, esperado × contado), para WhatsApp ou impressão de 80 mm.
- Cada venda grava em qual turno entrou.

### 2.2 Segurança e robustez
- **Idempotência:** cada cobrança leva uma chave; repetir a mesma chave devolve a mesma venda, nunca grava outra.
- **Tudo numa transação:** confirmar, gravar pagamentos e ligar ao turno, ou nada.
- **Autorização do gestor no próprio caixa:** acima do limite, a vendedora chama o gestor, que escolhe o nome e digita a senha ali mesmo; o servidor devolve uma autorização assinada, de uso único, válida por 10 min, só para aquela vendedora e até aquele desconto. Fica no histórico da equipe ("desconto autorizado por …"). Tentativas limitadas.
- Turno, sangria, fechamento e autorização ficam no **acompanhamento da equipe**.

### 2.3 Venda mais rápida
- **Leitor de código em qualquer lugar da tela** (detecta a digitação rápida + Enter do leitor), com **bipe** de confirmação e de erro.
- **Vendas em espera** (até 5): guardar a venda atual e atender outra cliente; retomar com um toque.
- **Atalhos** visíveis e tela de ajuda (`?`): F2 busca · F3 cliente · F4 cobrar · F6 desconto · F7 espera · F9 turno · Esc.
- Na tela inicial, as **mais vendidas** e os **filtros rápidos**.

### 2.4 Cobrar novo
- Formas grandes com tecla (1 Pix · 2 Débito · 3 Crédito · 4 Dinheiro), **teclado numérico** na tela, parcelas em botões com o valor de cada uma, **cédulas rápidas** e troco gigante.
- **QR Code do Pix** com o valor (Pix copia e cola, padrão do Banco Central), quando a chave Pix está em Configurações.
- Dividir em até 4 formas; Enter confirma quando bate.

### 2.5 Cliente
- Ao escolher a cliente: compras, total gasto, ticket médio, última compra e **tamanhos que mais leva**.

### 2.6 Vendas do dia
- Painel do dia: total, vendas, peças, ticket, gráfico por hora, por forma e por vendedora; **turnos do dia** com a conferência; busca e filtro por forma e vendedora na lista.

## 3. Como fica por dentro

**Banco** (migration `2026_11_30_000000_turno_do_caixa`):
- `caixa_turno`: aberto/fechado, quem e quando abriu e fechou, fundo, dinheiro contado, esperado, diferença, resumo (JSON do fechamento) e observação.
- `caixa_movimento`: sangria ou suprimento, valor, motivo, quem e quando.
- `pedido.caixaTurnoId`: o turno da venda do balcão.
- `atividade_equipe.tipo` ganha `caixa_aberto`, `caixa_fechado`, `caixa_movimento`, `desconto_autorizado`.

**Servidor:** `App\Services\TurnoCaixa` (abrir, movimentar, fechar, resumo), `App\Support\AutorizacaoDesconto` (assina e confere), `App\Services\Caixa::registrarVenda` (turno, idempotência, autorização, transação única), `App\Queries\Caixa` (resumo da cliente, turnos do dia).

**Rotas novas:** `POST /caixa/turno` (abrir) · `POST /caixa/turno/movimento` · `POST /caixa/turno/fechar` · `POST /caixa/autorizacao` · `GET /caixa/clientes/{id}`.

**Tela** (`resources/js/Pages/Caixa`, componentes em `resources/js/Components/caixa`): `Index` orquestra; `useVenda` (estado, espera e navegador), `useLeitorCodigo`, `Topo`, `Catalogo`, `Ticket`, `Cobrar`, `Concluida`, `Turno` (abrir, movimento, fechar), `Autorizacao`, `Atalhos`; `lib/pix.ts` (BR Code com CRC16).

**Configurações:** chave Pix e cidade do recebedor (Caixa).

## 4. Testes

`tests/Feature/CaixaTurnoTest.php` (6 testes) e `tests/Feature/CaixaTest.php` (6, agora com o turno aberto): 12 testes, 178 verificações. A suíte inteira continua verde (211).

- Feature: turno (abrir, um por vez, sangria acima da gaveta, fechamento com diferença, esperado escondido da vendedora), venda exige turno, idempotência (mesma chave = mesma venda), autorização (senha errada, limite de tentativas, outra vendedora, expirada, desconto maior que o autorizado, uso único), resumo da cliente (escopo), vendas do dia com turnos.
- Os testes antigos do caixa continuam, com o turno aberto.
