---
summary: Painel /admin/ da diretoria - login, indicadores, filtros, cancelamento de pedido e exportação em PDF e CSV.
---

# Painel de pedidos

## Sub-features

- Página separada em `src/admin/AdminApp.tsx`; login por `api/admin/auth.ts` com cookie de sessão.
- Indicadores e gráficos: `src/admin/components/AdminDashboard.tsx` e `src/admin/components/AdminSalesCharts.tsx`.
- Lista e filtros: `src/admin/components/AdminOrdersTable.tsx`; cancelados à parte em `src/admin/components/AdminCancelledOrders.tsx`.
- Relatório calculado em `api/_lib/adminOrders.ts`; cancelamento em `api/admin/cancel-order.ts`.
- Exportação: `src/admin/pdfReport.ts` e `src/admin/csvExport.ts`.

## How to get to it (user POV)

1. Abra `/admin/` e informe operador e chave de acesso.
2. Escolha o período; os indicadores e a lista acompanham.
3. Clique em um status para filtrar, ou em "Detalhes" para abrir um pedido.
4. "Exportar relatório" baixa o PDF do que está filtrado.

## Driving it with Playwright

Exemplo completo, com dados simulados, em `tests/e2e/admin-panel.e2e.ts`. Simule `**/api/admin/**`.

```ts
await page.locator('.admin-status-card').filter({ hasText: 'Pago' }).click();
await page.getByLabel('Forma de Pagamento').selectOption('CREDIT_CARD');
await page.getByRole('button', { name: /Limpar filtros/i }).first().click();
const download = page.waitForEvent('download');
await page.getByRole('button', { name: /Exportar relatório/ }).click();
await download;
```

## Gotchas

- Pedido pago não é cancelado aqui (409); estorne antes no provedor.
- Se o Asaas falhar no cancelamento, o pedido fica cancelado com o aviso "Cobrança ainda aberta" e o botão "Tentar de novo". A InfinitePay não permite encerrar a cobrança pela API.
- Avisos por pedido ficam em `src/admin/components/AdminOrderAlerts.tsx`; o significado de cada um está em `docs/ai/domain.md`.
- Cancelados não entram em receita, gráficos nem na lista principal.
- "Em pagamento" na tabela de alas é `stockReserved`: unidades seguradas por até 30 minutos.
- Os dias são calculados no fuso de São Paulo, não em UTC.
- A página inicial não pode citar `/admin`; há teste para isso.
- CPFs aparecem completos até clicar em "Ocultar CPFs". Não cole capturas reais em notas ou PRs.
