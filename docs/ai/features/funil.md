---
summary: Funil de vendas do painel, com o número de visitas que chegou a cada etapa da compra em 7, 30 ou 90 dias.
---

# Funil de vendas

## Sub-features

- Cálculo em `api/_lib/salesFunnel.ts`, sobre os eventos de `api/_lib/kpiStore.ts`.
- Consulta `view=funnel&days=7` em `api/admin/operations.ts`.
- Tela em `src/admin/views/FunnelView.tsx`.

## How to get to it (user POV)

1. No painel, abra "Funil" e escolha o período.
2. Cada linha mostra quantas visitas chegaram à etapa e a proporção sobre quem abriu o site.

## Driving it with Playwright

Exemplo completo em `tests/e2e/admin-operations.e2e.ts`.

```ts
await page.getByRole('button', { name: 'Funil', exact: true }).click();
```

## Gotchas

- Conta visitas, não eventos nem pessoas. A mesma visita vale uma vez por etapa.
- O pagamento é ligado à visita pela cobrança do mesmo pedido.
- Uma etapa pode ter mais visitas que a anterior: quem pagou hoje pode ter aberto o site antes do período.
- `api/analytics/summary.ts` continua existindo para consulta por chave; o painel não a usa.
