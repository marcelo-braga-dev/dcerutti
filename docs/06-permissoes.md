# 06 · Permissões

## Princípios

1. **O servidor decide.** Esconder um botão não é proteção. Toda Server Action e toda página protegida verifica o papel no servidor.
2. **Negar por padrão.** Páginas do gestor chamam `exigirPapel(['gestor'])` na primeira linha, mesmo estando dentro do layout do painel.
3. **Custo é segredo.** Nenhum dado de custo ou margem sai do servidor para quem não é gestor, nem em JSON, nem em props de componente, nem em HTML. O teste `GerenteTest::test_nenhuma_tela_do_gerente_nem_do_vendedor_traz_custo_margem_ou_lucro` abre todas as telas GET do painel e do caixa como gerente e como vendedor e procura `custo`, `lucro`, `margem` e afins nas props. O cache do catálogo (`src/server/catalogo.ts`) nem carrega o custo.
4. **Vendedor vê só o que é dele**: seus clientes, seus pedidos, suas vendas, sua meta. Toda leitura de página passa por `src/server/consultas/`, que aplica esse escopo num lugar só.
5. **Gestor não tem carteira** (D-14): opera todos os clientes e pedidos, mas o vendedor de um cliente é sempre um vendedor ativo.
6. **Gerente é um vendedor que cuida do catálogo**: tem carteira, meta e rodízio como o vendedor (vê só o que é dele) e também edita produtos, preços, promoções, fotos e estoque, importa a planilha e gerencia cupons e campanhas (cupom direcionado: só escolhe e só vê clientes da própria carteira; as de outras carteiras que já estavam no cupom continuam ao salvar). **Não vê custo, margem nem lucro** (o servidor nem manda), não exclui produto e não entra em Resultados, Equipe, Configurações nem no editor da página inicial. No código, as perguntas são de permissão, não de papel: `User::atendeClientes()`, `podeEditarCatalogo()`, `podeGerirCupons()`, `podeVerCusto()` e `ehGestor()` (vê tudo); no front, `usuario.permissoes`.
7. **Função na equipe**: o gestor muda a função de qualquer pessoa da equipe (Pessoas da equipe → perfil), menos a própria. Quem vira gestor passa a carteira para outra pessoa (D-14); entre vendedor e gerente a carteira fica. Dar ou tirar acesso de gestor, desativar um gestor e trocar o e-mail ou a senha de outro gestor pedem a senha de quem está fazendo (5 tentativas por minuto). A pessoa recebe um aviso (painel e e-mail) com o que a nova função permite, e a troca fica no histórico do perfil e no Acompanhamento.
8. **Rastro do catálogo**: o Acompanhamento da equipe registra quem cadastrou ou editou produto, mudou preço (de → para), ajustou estoque, criou, alterou ou apagou cupom e importou a planilha. Quando quem não vê o custo (o gerente ou a planilha) deixa um preço abaixo do custo, os gestores recebem o aviso "Preço abaixo do custo" (`App\Services\AlertaDePreco`). O aviso nunca vai para quem mudou o preço, porque revelaria o custo.
9. **Edição simultânea de produto**: o formulário manda a versão que abriu (`versao`, a hora da última gravação). Se outra pessoa salvou antes, o servidor recusa e pede para recarregar, em vez de apagar o que a outra fez.
10. **Desconto acima do limite** (caixa, condicional e vitrine): o gerente e o gestor dão sem limite; no caixa, a vendedora pede a autorização de um deles, que digita a própria senha (`User::podeAutorizarDesconto()`, `usuario.permissoes.desconto`).
11. **Preços**: toda mudança de preço ou preço cheio vai para o histórico da peça (`historico_preco`: de → para, origem painel, planilha, promoção ou reajuste, e quem fez), visível na ficha do produto para quem edita o catálogo. Em Catálogo → Promoções e reajustes (gerente e gestor), a promoção põe o "por" X% abaixo do preço cheio das peças escolhidas, com início e fim; a agenda (`promocoes:agenda`, a cada minuto) liga e, no fim, volta cada peça ao preço de antes, menos as que tiveram o preço mudado no meio tempo. Uma peça fica em uma promoção por vez. O reajuste muda preço e preço cheio na hora. Preço abaixo do custo avisa o gestor (princípio 8). Tudo o que muda em preços, peças, estoque, marcas, promoções e cupons aparece em **Catálogo › Histórico de alterações** (`/painel/historico`, gerente e gestor); custo e configurações, só para o gestor.

## Matriz de acesso

| Recurso / ação | Visitante | Cliente | Vendedor | Gerente | Gestor |
|---|:-:|:-:|:-:|:-:|:-:|
| Entrar / criar conta / "Esqueci a senha" | ✅ | — | — | — | — |
| Ver catálogo e produtos | — ¹ | ✅ | ✅ | ✅ | ✅ |
| Montar sacola | — ¹ | ✅ | ✅ | ✅ | ✅ |
| Enviar pedido / condicional pela loja | — | ✅ | — | — | — |
| Ver os próprios pedidos (Minha conta) | — | ✅ | — | — | — |
| Cancelar o próprio pedido em aberto | — | ✅ | — | — | — |
| Corrigir os próprios dados; excluir a própria conta | — | ✅ | — | — | — |
| Ver pedidos | — | — | Seus | Seus | Todos |
| Confirmar / editar peças / cancelar pedido | — | — | Seus | Seus | Todos |
| Indicadores das conversas e Configurações → WhatsApp ([33](33-whatsapp.md)) | — | — | — | — | ✅ |
| Conversas do WhatsApp: ler e responder, só nos números a que está ligado ([33](33-whatsapp.md)) | — | — | Suas¹ | Suas¹ | Todas, dos números a que está ligado |
| Definir os supervisores de um número | — | — | — | — | ✅ |
| Conectar ou desconectar número | — | — | — | — | ✅ |
| Passar conversa para outra pessoa do mesmo número | — | — | Se supervisiona o número | Se supervisiona o número | ✅, nos números a que está ligado |
| Montar seleção, condicional ou venda na loja para cliente | — | — | Seus clientes | Seus clientes | Todos |
| Ver / cadastrar / editar clientes | — | — | Seus | Seus | Todos |
| Dar acesso à loja a cliente sem conta | — | — | Seus | Seus | Todos |
| Trocar e-mail ou redefinir senha de cliente que já tem acesso | — | — | — | — | Todos |
| Trocar vendedor de um cliente (os pedidos em aberto vão junto) | — | — | — | — | ✅ |
| Registrar / excluir venda manual | — | — | Seus clientes | Seus clientes | Todos |
| Ver vendas do mês | — | — | As suas | As suas | Todas |
| Ver meta e vendido no mês | — | — | A sua | A sua | Todas |
| Link de convite | — | — | ✅ | ✅ | — ³ |
| Cadastrar / editar / desativar a equipe, mudar a função (vendedor, gerente, gestor) e metas | — | — | — | — | ✅ |
| Cadastrar números de WhatsApp da loja e ligar pessoas a eles (D-31) | — | — | — | — | ✅ |
| Atendimentos: ver e alterar os próprios | — | — | ✅ | ✅ | ✅ |
| Atendimentos: ver todos, Visão da equipe, passar para outra pessoa, apagar contato sem ficha (D-30) | — | — | — | — | ✅ |
| Enviar peça: link, texto, fotos e vídeos | — | — | ✅ | ✅ | ✅ |
| Acrescentar fotos e vídeos a uma peça | — | — | ✅ | ✅ | ✅ |
| Remover fotos e vídeos, usar endereços externos | — | — | — | ✅ | ✅ |
| Abrir o link assinado da peça e pedir atendimento por ele (sem login) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Vitrines: criar e alterar as próprias, ver o resultado | — | — | ✅ | ✅ | ✅ |
| Vitrines: ver e alterar todas, escolher quem atende | — | — | — | — | ✅ |
| Abrir vitrines publicadas e pedir atendimento por elas (sem login) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Pós-venda e situação de pagamento e entrega: da própria carteira | — | — | ✅ | ✅ | ✅ |
| Pós-venda e situação: de todas as carteiras | — | — | — | — | ✅ |
| Aceitar ou deixar de receber ofertas (a própria cliente, em Minha conta) | — | ✅ | — | — | — |
| Respostas prontas: as próprias | — | — | ✅ | ✅ | ✅ |
| Respostas prontas: as da loja | — | — | — | — | ✅ |
| Ver estoque disponível | — | ✅ ² | ✅ | ✅ | ✅ |
| Editar produtos, preços, fotos, vídeos, estoque | — | — | — | ✅ ⁵ | ✅ |
| Ver custos, margem, lucro | — | — | — | — | ✅ |
| Resultados | — | — | — | — | ✅ |
| Configurações da loja | — | — | — | — | ✅ |
| Login com Google: credenciais, ligar, cadastro e acesso da equipe | — | — | — | — | ✅ |
| Entrar pelo Google (conta de mesmo e-mail é ligada depois de entrar uma vez com a senha) | — | ✅ | Se o gestor liberar | Se o gestor liberar | Se o gestor liberar |
| Identidade visual (cores, logos, favicon; D-25) | — | — | — | — | ✅ |
| Sugestões para você: montar, enviar, acompanhar e cancelar ([23](23-selecoes.md)) | — | Responder pelo link | Suas | Suas | Todas |
| Notificações: as próprias, com preferências; busca geral (com o escopo de cada um) | — | — | ✅ | ✅ (com peça esgotada, como o gestor) | ✅ |
| Acompanhamento da equipe: presença, tempo de uso e histórico de ações ([24](24-acompanhamento-da-equipe.md)) | — | — | — | — | ✅ |
| Ligar os cupons; criar, editar, desativar e apagar cupom ([Cupons](20-cupons.md)) | — | — | — | Criar, editar, desativar e apagar | ✅ |
| Ver os cupons disponíveis e divulgar (com os cupons ligados; sem números de uso) | — | — | ✅ | ✅ | ✅ |
| Caixa da loja: registrar venda, cadastro rápido de cliente, vendas do dia ([22](22-caixa.md)) | — | — | Suas (desconto até o limite das Configurações; acima, pede a senha do gestor ou do gerente) | Suas (aplica cupom mesmo sem a liberação; desconto sem limite e autoriza o da vendedora com a senha) | Todas (escolhe o "vendido por"; desconto sem limite e autoriza o da vendedora) |
| Guardar favoritos, "Comprar de novo" dos próprios pedidos | — | ✅ | — | — | — |
| Ver interesse e histórico de navegação das clientes ([21](21-historico-do-cliente.md)) | — | — | Seus clientes | Seus clientes | Todos |
| Ligar o registro de navegação e o aviso de sacola parada | — | — | — | — | ✅ |

¹ Quem é **supervisor** de um número vê e responde todas as conversas dele, inclusive as sem responsável. O papel vale por número.

¹ Por enquanto o catálogo é **privado**: o visitante só vê as telas de entrar e de cadastro. Com "Catálogo público" ligado em Configurações, o visitante passa a ver catálogo e sacola, mas continua precisando entrar para enviar pedido ([D-09](10-decisoes.md)).
² Na página do produto, depois de escolher o tamanho ("3 em estoque").
³ O gestor não atende clientes (D-14), por isso não tem link de convite.
⁵ O gerente não vê nem grava o custo (o que já estiver cadastrado fica) e não exclui o produto: só desativa.
⁴ Link público do pedido (`/p/PED-….<assinatura>`, D-20): quem tem o link vê as peças, os valores e a situação daquele pedido, sem login, para a prévia no WhatsApp funcionar. Sem nome, telefone, CEP, vendedor ou custo; a assinatura impede chegar a outros pedidos trocando o número.

## Implementação

```ts
// src/server/permissoes.ts (resumo)
export const usuarioAtual = cache(async () => {
  // sessão do Better Auth → usuário lido do banco (papel e "ativo" sempre atualizados)
});

export async function exigirPapel(papeis: Papel[]) {
  const u = await usuarioAtual();
  if (!u) redirect('/entrar');                                    // sem sessão
  if (!papeis.includes(u.papel)) redirect(u.papel === 'cliente' ? '/' : '/painel');  // papel errado
  return u;
}

export const EQUIPE: Papel[] = ['vendedor', 'gestor'];

export function escopoVendedor(u) { return u.papel === 'gestor' ? {} : { vendedorId: u.id }; }
export function podeAcessar(u, registro) { return u.papel === 'gestor' || registro.vendedorId === u.id; }
```

Uso típico:

```ts
const u = await exigirPapel(EQUIPE);
const pedidos = await db.pedido.findMany({ where: { status, ...escopoVendedor(u) } });

const cliente = await db.cliente.findUnique({ where: { id } });
if (!cliente || !podeAcessar(u, cliente)) notFound();
```

Camadas de proteção:

| Camada | Arquivo | O que faz |
|---|---|---|
| Proxy | `src/proxy.ts` | Checagem rápida: sem cookie de sessão em `/painel` ou `/minha-conta` → `/entrar?volta=…` |
| Layout da loja | `src/app/(loja)/layout.tsx` | Sem usuário e catálogo privado → `/entrar`; cliente sem aceite da política → `/privacidade` |
| Consultas | `src/server/consultas/*.ts` | Recebem o usuário e aplicam o escopo; as de gestor chamam `exigirGestor`. Uma regra do ESLint impede páginas de importar `@/server/db` |
| Layout do painel | `src/app/(painel)/painel/layout.tsx` | `exigirPapel(EQUIPE)` |
| Páginas | cada `page.tsx` | `exigirPapel(...)` + `escopoVendedor` / `podeAcessar` |
| Server Actions | `src/server/acoes/*.ts` | `exigirPapel(...)` na primeira linha, **fora** do `try` |
| Rotas de API | `src/app/api/upload/route.ts`, `src/app/api/upload/video/route.ts` | Checam o gestor e respondem 403. `/api/saude` é pública e só diz se o banco responde |
| Limites | `src/server/limite.ts`, `deploy/nginx.conf` | Tentativas de login, cadastro e redefinição por e-mail e por IP; Nginx com 20 req/min por IP nas rotas de conta |
| Login | `src/server/auth.ts` | O hook `session.create.before` impede a sessão de usuário inativo; o cadastro público do Better Auth é desligado (contas só pelas nossas actions) |

## Checklist para cada nova tela ou ação

- [ ] Começa com `exigirPapel(...)`, fora de qualquer `try`?
- [ ] Consultas usam `escopoVendedor()` quando o vendedor tem acesso?
- [ ] O `select`/`include` do Prisma traz só o necessário, sem `custo` por acidente?
- [ ] Ao receber um ID do navegador, confere com `podeAcessar()`?
- [ ] Leitura nova de página? Fica em `src/server/consultas/`, não na página.
- [ ] Existe teste do acesso negado? Na integração (`tests/integracao/consultas-relatorios.test.ts` e `acoes-*.test.ts`) e, para telas, em `tests/e2e/fluxos.spec.ts` e `gestao.spec.ts`.
