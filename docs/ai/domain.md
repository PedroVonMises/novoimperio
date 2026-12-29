---
summary: Vocabulário e regras do Novo Império - alas, pedido, estados de pagamento, retenção de estoque, cupons e link mágico.
---

# Domínio

## Ala

Grupo do desfile cuja fantasia é vendida. Preço, tamanhos e cota ficam só em `shared/costumeCatalog.ts`, usado pelo site e pela API; textos e imagens ficam em `src/data/alas.ts`.

- 11 alas numeradas a R$ 200, tamanhos M, G, GG e EXG.
- `amigos-do-imperio` a R$ 180, também em PP e P, fora da vitrine. A venda por link mágico está pausada desde 23/12/2026 (veja `decisions.md`).
- `funk` (Ala 16) tem cota zero e aparece como esgotada.
- Máximo de 10 fantasias por pedido (`MAX_COSTUMES_PER_ORDER`).
- Pedidos feitos entre `24/12/2026 23:59` e `25/12/2026 23:59:59` (`-03:00`) valem R$ 100 por unidade, por uma promoção de Natal já encerrada e removida do código.
- **Promoção de Réveillon (`29/12/2026 00:00` até `31/12/2026 23:59:59`, `-03:00`):** as 7 alas numeradas **04, 06, 07, 10, 12, 13 e 18** valem **R$ 100** cada (50% OFF) e aparecem no topo da vitrine `#alas` por padrão. As demais alas numeradas (03, 14, 15, 16) mantêm R$ 200 e `amigos-do-imperio` mantém R$ 180 (pausada). Cupons (`OBRIGADO25` e `DESCONTO25`) não acumulam sobre itens promocionais (em carrinho misto, aplicam-se apenas às alas de R$ 200). A partir de `01/01/2027 00:00:00` (`-03:00`), tudo volta automaticamente ao preço regular.

O servidor recalcula o preço; valor enviado pelo navegador nunca é usado.

## Pedido

Criado por `api/checkout/create.ts` e guardado por `api/_lib/orderStore.ts` no Redis por 180 dias. Tem `orderId`, `protocol` (código `NI2027-...` mostrado a quem compra) e `statusToken` (segredo para consultar o status, enviado só no cabeçalho `x-order-token`). O CPF só é cifrado se `ORDER_PII_ENCRYPTION_KEY` existir; sem ela, é salvo sem cifra.

Formas de pagamento: `PIX` e `CREDIT_CARD` (até 3 parcelas). Qualquer outra recebe 400.

Todo pedido já criado é alterado por `changeOrder`, em `api/_lib/orderStore.ts`: grava só se o registro não mudou desde a leitura e tenta de novo se mudou. Não use `saveOrderRecord` para alterar um pedido existente.

Se o Redis falhar depois de a cobrança ser criada, a compra responde com o Pix ou link normalmente e o webhook completa o pedido, porque a cobrança leva o `orderId`.

## Estados do pedido

| Estado | Significado | Quem define |
|---|---|---|
| `PENDING` | Cobrança criada, sem pagamento | Criação do pedido |
| `PAID` | Pagamento confirmado | Webhook ou consulta de status ao provedor |
| `OVERDUE` | Cobrança vencida | Webhook ou consulta de status |
| `CANCELLED` | Cancelado, excluído ou estornado | Webhook, consulta de status ou painel |

`PAID` e `CANCELLED` ignoram avisos de vencido ou pendente que cheguem depois. Um cancelado só volta a `PAID` se a consulta ao Asaas confirmar o pagamento.

O painel não cancela pedido `PAID`: responde 409, e o estorno é feito antes no provedor.

## Datas e receita no painel

O Asaas informa só o dia do pagamento (`2026-12-22`), sem hora. Tela, PDF e CSV mostram esse dia sem converter fuso, por `formatDateTime` em `src/admin/format.ts`.

- **Vendas por dia:** pedido `PAID` conta no dia do pagamento; os demais contam no dia do pedido.
- **Período de apuração:** filtra pedidos e cartões de resumo pela data do pedido, e o gráfico diário pela data da regra acima. Os totais podem diferir quando o pagamento cai fora do período do pedido.
- **Ticket médio:** só pedidos `PAID`.
- **Parcelas:** `installments` existe só em pedidos no cartão. Pedidos antigos não têm o campo e aparecem como "Cartão".

## Retenção de estoque

`reservationId` é a retenção temporária das unidades durante o pagamento. Não é forma de pagamento. Vive em `api/_lib/inventoryStore.ts`:

1. `reserveStock`: segura as unidades por 30 minutos.
2. `confirmReservation`: pagamento confirmado, as unidades saem do estoque.
3. `releaseReservation`: cobrança cancelada antes do pagamento, as unidades voltam.
4. `restockConfirmedReservation`: devolve unidades de uma retenção já confirmada (estorno).

As rotas não chamam essas funções direto: usam `settlePaidOrderStock` e `returnOrderStock`, em `api/_lib/orderStock.ts`, que registram falhas no pedido.

## Avisos gravados no pedido

| Campo | Significado |
|---|---|
| `stockIssue: SHORTAGE` | Pago depois dos 30 minutos e sem unidade livre |
| `stockIssue: UNCONFIRMED` | Pago, mas a baixa no estoque falhou |
| `paidAfterCancel` | Pagamento confirmado depois do cancelamento |
| `chargeCancelPending` | Cancelado aqui, mas a cobrança do Asaas ainda pode ser paga |
| `stockReturnPending` | Cancelado, mas as unidades não voltaram ao estoque |
| `cancelReason: SOLD_OUT` | Cobrança encerrada porque outra pessoa pagou a última unidade |
| `paymentDispute` | Compra contestada no cartão ou estorno parcial. O pedido continua `PAID` |

## Contestação e estorno parcial

Regra em `api/_lib/paymentDispute.ts`, alimentada pelo webhook do Asaas:

| Evento | Efeito em `paymentDispute` |
|---|---|
| `PAYMENT_CHARGEBACK_REQUESTED` | Grava `CHARGEBACK_REQUESTED` |
| `PAYMENT_CHARGEBACK_DISPUTE` | Grava `CHARGEBACK_DISPUTE` (documentos enviados, em análise) |
| `PAYMENT_PARTIALLY_REFUNDED` | Grava `PARTIAL_REFUND` e o valor, se o aviso trouxer |
| `PAYMENT_AWAITING_CHARGEBACK_REVERSAL` | Remove: a escola venceu |
| `PAYMENT_CONFIRMED` ou `PAYMENT_RECEIVED` | Remove só se o Asaas confirmar que aquela cobrança está paga |
| `PAYMENT_REFUNDED` | Cancela o pedido, como qualquer estorno total |

Enquanto a marca está aberta, o pedido aparece em "Precisa de atenção" e a retirada pede confirmação. "Já resolvi" grava `resolvedAt`, e o mesmo aviso repetido não reabre o caso. A regra segue a documentação do Asaas e ainda não foi vista com uma contestação real.

## Retirada

`deliveredAt` e `deliveredBy` marcam o pedido inteiro como entregue; não há entrega parcial. Só pedido `PAID` pode ser entregue. Se um pedido entregue for estornado, as unidades não voltam ao estoque, porque a fantasia já saiu.

## Pedido pago sem estoque

`stockIssue` aparece em "Precisa de atenção". "Tentar baixa de novo" repete a baixa; "Já resolvi" grava `stockResolvedAt`, o sistema não mexe mais no estoque daquele pedido e ele deixa de ocupar uma unidade da cota.

## Cupom

Definidos em `shared/costumeCatalog.ts` e válidos só para alas numeradas:

- `OBRIGADO25`: R$ 25 fixos por pedido.
- `DESCONTO25`: 25% do pedido.

## Link mágico

Endereço com `?acesso=<token>` que abre a compra da Ala Amigos do Império quando ela está ativa. Hoje está pausada. O token esperado vem de `AMIGOS_MAGIC_LINK_TOKEN` e é validado em `api/_lib/magicLink.ts`. Não escreva o token em notas ou memórias.

## Provedores

`asaas` (principal) e `infinitepay` (alternativo), escolhidos por `PAYMENT_PROVIDER`; adaptadores em `api/_lib/gateways/asaas.ts` e `api/_lib/gateways/infinitepay.ts`. O evento `RECEIVED_IN_CASH` do Asaas significa baixa manual feita no próprio Asaas e conta como `PAID`.
