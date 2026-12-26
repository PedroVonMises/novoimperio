---
summary: Fila "Precisa de atenção" (estoque, cancelamentos incompletos, vencidos e pendentes) e lista de produção por ala e tamanho.
---

# Atenção e produção

## Sub-features

- Regra dos grupos em `src/admin/attention.ts`; tela em `src/admin/views/AttentionView.tsx`.
- Agrupamento da produção e CSV em `src/admin/production.ts`; tela em `src/admin/views/ProductionView.tsx`.
- Ações `retry_stock` e `resolve_stock` em `api/_lib/stockOps.ts` e `resolve_dispute` em `api/_lib/paymentDispute.ts`, chamadas por `api/admin/operations.ts`.

## How to get to it (user POV)

1. No painel, abra "Precisa de atenção". Cada grupo explica o que fazer, e "Chamar no WhatsApp" abre a conversa com a mensagem pronta.
2. Em "Pagos para conferir", use "Tentar baixa de novo" depois de repor o estoque, ou "Já resolvi" se tratou por fora.
3. Abra "Produção" para ver, imprimir ou baixar o CSV do que já foi pago.

## Driving it with Playwright

Exemplo completo em `tests/e2e/admin-operations.e2e.ts`.

```ts
await page.getByRole('button', { name: 'Precisa de atenção' }).click();
await page.getByRole('button', { name: 'Já resolvi' }).click();
```

## Gotchas

- "Pendentes" só mostra pedidos com mais de 30 minutos, prazo em que o estoque fica guardado.
- "Já resolvi" não muda o estoque nem devolve dinheiro. Em uma contestação, ele também libera a retirada.
- A produção conta só pedidos pagos, inclusive entregues. Sem nome de participante, mostra o de quem comprou.
- `src/styles/senior.css` esconde `main` na impressão; `src/styles/admin.css` desfaz isso no painel.
