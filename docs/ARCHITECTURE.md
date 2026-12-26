# Arquitetura do site, da loja e do painel

Este documento explica como o sistema funciona hoje e por que ele tem esta forma. Ele descreve o commit `8275c9e` (24/12/2026).

Para saber o que cada arquivo faz, veja [CODIGO-FONTE.md](CODIGO-FONTE.md). Para as regras de negócio e os motivos das decisões, veja [ai/domain.md](ai/domain.md) e [ai/decisions.md](ai/decisions.md).

## Visão geral

O projeto tem duas páginas e uma API, publicadas juntas na Vercel.

- **Site e loja** (`index.html`): página única em React 19 com o conteúdo da escola e a venda das fantasias.
- **Painel** (`admin/index.html`): página separada, em `/admin/`, usada pela diretoria.
- **API** (`api/`): 12 funções serverless em Node.js. O plano gratuito da Vercel aceita 12, então uma rota nova exige juntar rotas ou mudar de plano.

Os dados ficam no Upstash Redis. O pagamento passa pelo Asaas. A InfinitePay existe como adaptador alternativo.

```mermaid
flowchart LR
  subgraph Navegador
    Loja["Site e loja<br/>src/App.tsx"]
    Painel["Painel<br/>src/admin/AdminApp.tsx"]
  end
  Regras["shared/<br/>preços, cupons, filtros"]
  subgraph Vercel["API na Vercel"]
    Compra["checkout/* e catalog/stock"]
    Webhook["webhooks/payment"]
    Admin["admin/*"]
    Funil["analytics/*"]
  end
  Redis[("Upstash Redis")]
  Asaas["Asaas"]
  Loja --> Compra
  Loja --> Funil
  Painel --> Admin
  Regras -.-> Loja
  Regras -.-> Painel
  Regras -.-> Compra
  Compra --> Redis
  Compra --> Asaas
  Asaas --> Webhook
  Webhook --> Redis
  Admin --> Redis
  Admin --> Asaas
  Funil --> Redis
```

## Conceitos principais

- **O servidor decide o preço.** O navegador envia ala, tamanho e quantidade. `api/_lib/catalog.ts` recalcula o valor com `shared/costumeCatalog.ts`. O navegador usa o mesmo arquivo só para exibir.
- **Pedido** (`OrderRecord`): registro central, criado antes da cobrança. O protocolo tem o formato `NI2027-` mais 8 caracteres. O `orderId` tem o formato `order_<ms>_<protocolo>`, com `_ref_<código>` quando há indicação.
- **`statusToken`**: segredo de cada pedido. Sem ele, a API não informa o status. Vai no cabeçalho `x-order-token`, nunca na URL.
- **Retenção de estoque**: as unidades ficam presas por 30 minutos enquanto a pessoa paga. O pagamento transforma a retenção em baixa.
- **Avisos no pedido**: quando algo falha depois do pagamento, a falha é gravada no pedido e aparece em "Precisa de atenção". Ela não some em um log.
- **Falha fechada**: sem Redis em produção, a loja não vende. Sem `ADMIN_API_KEY`, o painel não abre. Sem `CRON_SECRET`, a rotina diária não roda.

## Como funciona

### Compra

```mermaid
sequenceDiagram
  participant C as Quem compra
  participant A as checkout/create
  participant R as Redis
  participant G as Asaas
  participant W as webhooks/payment
  C->>A: itens, dados, Idempotency-Key
  A->>R: trava a chave por 60 s
  A->>R: segura as unidades por 30 min
  A->>R: salva o pedido PENDING
  A->>G: cria a cobrança
  A->>R: salva o pedido com o id da cobrança
  A-->>C: Pix ou link do cartão, statusToken
  G->>W: aviso de pagamento
  W->>G: confere o status da cobrança
  W->>R: PAID e baixa no estoque
  loop a cada 5 s
    C->>A: checkout/status
  end
  A-->>C: PAID, mostra o comprovante
```

O pedido é salvo antes da cobrança para que nenhum pagamento chegue sem pedido correspondente. Se a cobrança falhar, a retenção é liberada e o pedido vira `CANCELLED`.

O pagamento pode ser descoberto por dois caminhos, o webhook e a consulta de status. Os dois chamam as mesmas funções (`updateOrderStatus` e `settlePaidOrderStock`), e repetir a chamada não dá baixa duas vezes.

Toda alteração de um pedido já salvo passa por `changeOrder`, em `api/_lib/orderStore.ts`. Um script Lua grava só se o registro não mudou desde a leitura; se mudou, a alteração é refeita sobre o registro novo. Assim, um pagamento e uma entrega ao mesmo tempo não apagam um ao outro.

Se o Redis falhar logo depois de criar a cobrança, a compra responde com o Pix ou link mesmo assim, e o webhook completa o pedido. Responder erro levaria a pessoa a gerar outra cobrança.

### Estados do pedido

`PENDING`, `PAID`, `OVERDUE` e `CANCELLED`. `PAID` e `CANCELLED` ignoram avisos atrasados de pendente ou vencido. Um cancelado só volta a `PAID` quando o provedor confirma o pagamento. A tabela completa está em [ai/domain.md](ai/domain.md).

### Estoque

`api/_lib/inventoryStore.ts` guarda um registro por ala e tamanho e um por retenção. As mudanças são scripts Lua executados no Redis, então duas compras da última unidade não passam juntas. A quantidade exibida vem de `api/_lib/stockSnapshot.ts`, que cruza as cotas com os pedidos. A loja e o painel usam esse mesmo cálculo.

As rotas não mexem no estoque direto. Elas usam `settlePaidOrderStock` e `returnOrderStock`, em `api/_lib/orderStock.ts`, que registram a falha no pedido.

### Site

`src/App.tsx` monta sete seções e controla os modais. A ordem é Abertura, Alas, Enredo, História, Quadra, Perguntas frequentes e Notícias. Os modais são carregados sob demanda.

O checkout tem quatro etapas em `src/components/flows/checkout/`. O estado inteiro fica em `src/hooks/useCostumeCheckout.ts`. O pedido fica salvo no `localStorage` do aparelho, com os itens e preços como foram cobrados e sem CPF nem e-mail, até 07/02/2027. Ele reabre por `?pedido=<protocolo>` ou por "Meu comprovante" no rodapé. Sem registro no aparelho, `?pedido=` mostra um aviso com o WhatsApp.

### Painel

`src/admin/AdminApp.tsx` verifica a sessão e mostra o login ou `src/admin/components/AdminDashboard.tsx`. As nove telas são Pedidos, Precisa de atenção, Produção, Retirada, Resumo, Estoque, Visitas, Funil e Histórico. Cada uma tem endereço, como `/admin/#retirada`, então recarregar e voltar funcionam.

Pedidos, Atenção, Produção, Retirada e Resumo usam a lista de `GET /api/admin/orders`, renovada a cada 60 segundos. As outras quatro telas consultam `GET /api/admin/operations`. As ações passam por `POST /api/admin/operations` ou `POST /api/admin/cancel-order` e ficam no histórico.

### Visita à Quadra

O formulário da seção Quadra abre o WhatsApp da escola com o pedido pronto e envia os mesmos dados para `POST /api/quadra-visit`. Esse endereço é um rewrite do `vercel.json` para `api/analytics/event.ts`, porque as 12 funções do plano gratuito já estão em uso. As regras ficam em `shared/quadraVisit.ts` e valem no formulário e no servidor. A tela Visitas lê um mês por vez com `operations?view=visits&month=AAAA-MM`.

### Funil e indicadores

O navegador envia eventos sem dados pessoais para `POST /api/analytics/event`. A rota descarta campos como nome, CPF e telefone. Uma rotina diária às 06h00 UTC consolida os números. A tela Funil lê o resumo por `operations?view=funnel`.

## Rotas da API

| Rota | Método | Acesso | Limite por IP | Função |
|---|---|---|---|---|
| `/api/checkout/create` | POST | Público, com `Idempotency-Key` | 15 em 5 min | Cria pedido e cobrança |
| `/api/checkout/status` | GET | `x-order-token` | 60 por min | Consulta e atualiza o status |
| `/api/checkout/magic-access` | POST | Token do link mágico | 20 em 5 min | Libera a Ala Amigos (pausada) |
| `/api/catalog/stock` | GET | Público | 120 por min | Quantidade disponível |
| `/api/webhooks/payment` | POST | `asaas-access-token` | 120 por min | Recebe avisos do provedor |
| `/api/admin/auth` | GET, POST, DELETE | Chave e nome | 5 falhas em 15 min | Sessão do painel |
| `/api/admin/orders` | GET | Sessão | 60 por min | Pedidos e indicadores |
| `/api/admin/cancel-order` | POST | Sessão e mesma origem | 30 por min | Cancela pedido não pago |
| `/api/admin/operations` | GET, POST | Sessão e mesma origem | 60 por min | Retirada, estoque, visitas, funil e histórico |
| `/api/analytics/event` | POST | Público | 120 por min | Eventos do funil |
| `/api/quadra-visit` | POST | Público | 10 em 10 min | Pedido de visita, atendido por `analytics/event` |
| `/api/analytics/summary` | GET | `ADMIN_API_KEY` | 30 por min | Resumo de indicadores, sem tela |
| `/api/analytics/cron-snapshot` | GET, POST | `CRON_SECRET` | 10 por min | Consolidação diária |

## Chaves no Redis

| Chave | Prazo | Conteúdo |
|---|---|---|
| `ni:order:<orderId>` | 180 dias | Pedido completo |
| `ni:order_charge:<id da cobrança>` | 180 dias | Aponta para o `orderId` |
| `ni:orders:index` | 180 dias, renovado a cada pedido | Lista ordenada por data |
| `ni:orders:index:backfill` | 180 dias | Marca que os pedidos antigos já foram indexados |
| `ni:idem:<chave>` | 24 horas | Resposta de uma compra já criada |
| `ni:idem:lock:<chave>` | 60 segundos | Trava contra clique duplo |
| `ni:inventory:<ala>:<tamanho>` | 1 ano | Quantidade e retenções |
| `ni:inventory:res:<id>` | 1 ano (a retenção vale 30 min) | Retenção de um pedido |
| `ni:inventory:res_exp` | 1 ano | Controle das retenções vencidas |
| `ni:kpi:events:<dia>` | 100 dias | Eventos do funil |
| `ni:kpi:active_days` | 100 dias | Dias com eventos |
| `ni:kpi:paid:<orderId>` | 120 dias | Impede contar um pagamento duas vezes |
| `ni:kpi:charge:<orderId>` | 120 dias | Dados da cobrança para o funil |
| `ni:kpi:snapshots` | Últimos 52 | Consolidações diárias |
| `ni:quadra:visits:<AAAA-MM>` | 90 dias após o fim do mês da visita | Pedidos de visita, com nome e WhatsApp |
| `ni:admin:audit` | 1 ano, últimas 1000 | Ações do painel |
| `ni:admin:auth_fail:<ip>` | 15 minutos | Falhas de login |
| `ni:admin:revoked:<id>` | Até a sessão expirar | Sessões encerradas |
| `ni:rl:<limite>:<ip>:<janela>` | Uma janela | Limite de requisições |

Sem Redis, o ambiente local usa memória e arquivos temporários. Em produção isso é bloqueado, a menos que `ALLOW_EPHEMERAL_ORDER_STORE` seja `true`.

## Segurança

- **Sessão do painel**: cookie `HttpOnly` assinado, válido por 2 horas. Cinco falhas em 15 minutos bloqueiam o IP.
- **CPF**: cifrado com AES-256-GCM só quando `ORDER_PII_ENCRYPTION_KEY` existe. Sem a chave, é gravado sem cifra.
- **Cabeçalhos** (`vercel.json`): `nosniff`, `X-Frame-Options: DENY` e política de referência em todas as páginas. A política de conteúdo (CSP) vale para `/admin` e `/api/admin`, não para o site público. A câmera é liberada só em `/admin`, para ler o QR da retirada.
- **Cache**: `/assets/` é imutável por um ano. Trocar uma imagem exige um nome novo.

## Contrato visual

| Papel | Valor | Uso |
|---|---|---|
| Base | `#121212` e `#F3F2F7` | Fundo e texto |
| Azul | `#1769B2` e `#3196CE` | Confirmar e avançar |
| Rosa | `#FF69B4` | Só cancelar, voltar e fechar |
| Compra | `intent="purchase"` em `src/components/ui/ActionButton.tsx` | Botão de comprar fantasia |

As fontes são Archivo nos títulos, Plus Jakarta Sans no texto e JetBrains Mono em códigos e valores. O Modo Sênior aumenta a escala para 120%, usa alvos de toque de pelo menos 56 px e desliga animações. O fundo claro de alto contraste e o tema escuro não ficam ativos juntos.

## Verificação

O CI roda typecheck, `check:ai-docs`, Vitest, build e Playwright em 1440, 768 e 390 px. `npm run check:prod` bloqueia a publicação com dados provisórios. A lista de comandos está em [AGENTS.md](../AGENTS.md).

Medidas locais de 26/12/2026:

| Medida | Resultado | Comando |
|---|---|---|
| Testes Vitest | 294 em 32 arquivos | `npm test` |
| Testes de navegador | 105 | `npx playwright test` |
| Primeiro conteúdo (FCP), mediana de 3 | 1.056 ms | `npm run perf` |
| Maior conteúdo (LCP), mediana de 3 | 2.644 ms | `npm run perf` |

As duas últimas simulam um celular lento (CPU 4x mais lenta, cerca de 1,6 Mbps). Não medem o site em produção.

## Cuidados

- `Idempotency-Key` muda sempre que o carrinho, os dados ou o pagamento mudam. A mesma chave com dados diferentes recebe 409.
- `api/` importa com extensão `.js` mesmo em TypeScript, porque roda como ESM no Node.
- `lib/redis.ts` cria o cliente oficial do Upstash, e `api/_lib/redis.ts` expõe os comandos que o resto da API usa.
- `tests/helpers/fakeRedis.ts` executa os scripts Lua reais. Um comando novo do Redis precisa ser incluído ali.
- Cancelar um pedido `PAID` responde 409. O estorno é feito primeiro no Asaas.
