---
summary: Painel /admin/ da diretoria - login, endereço de cada tela, indicadores, filtros, atualização automática, cancelamento e exportação em PDF e CSV.
---

# Painel de pedidos

## Sub-features

- Página separada em `src/admin/AdminApp.tsx`; login por `api/admin/auth.ts` com cookie de sessão.
- Moldura e estado das telas: `src/admin/components/AdminDashboard.tsx`.
- Tela "Resumo", com indicadores e gráficos: `src/admin/views/SummaryView.tsx` e `src/admin/components/AdminSalesCharts.tsx`.
- Lista: `src/admin/components/AdminOrdersTable.tsx`, com filtros em `src/admin/components/AdminOrderFilters.tsx` e cada pedido em `src/admin/components/AdminOrderRow.tsx`; cancelados à parte em `src/admin/components/AdminCancelledOrders.tsx`.
- Busca, filtro e ordenação: regra única em `shared/orderFilters.ts`, usada pelo painel e pela API. Ignora acentos e exige todas as palavras.
- Menu em `src/admin/components/AdminNav.tsx`. Cada tela tem endereço, como `/admin/#retirada`, lido por `src/admin/hooks/useHashView.ts`.
- O período vale para "Pedidos" e "Resumo"; os dados vêm de `src/admin/hooks/useAdminReport.ts`.
- Relatório calculado em `api/_lib/adminOrders.ts`; cancelamento em `api/admin/cancel-order.ts`.
- Exportação: `src/admin/pdfReport.ts` e `src/admin/csvExport.ts`.

## How to get to it (user POV)

1. Abra `/admin/` e informe operador e chave de acesso.
2. O painel abre na lista de pedidos. Filtre, ou toque em "Detalhes" para abrir um pedido.
3. Em "Resumo" ficam os indicadores e gráficos. Clicar em um status abre a lista já filtrada.
4. "Exportar relatório" (PDF) e "Exportar CSV" baixam o que está filtrado. No celular ficam em "Opções", com o tema e a Leitura Ampliada.
5. Com a aba visível, os pedidos se atualizam a cada minuto.

## Driving it with Playwright

Exemplo completo, com dados simulados, em `tests/e2e/admin-panel.e2e.ts`. Simule `**/api/admin/**`.

```ts
await page.getByRole('link', { name: 'Resumo' }).click();
await page.locator('.admin-status-card').filter({ hasText: 'Pago' }).click();
await page.getByLabel('Forma de Pagamento').selectOption('CREDIT_CARD');
await page.getByRole('button', { name: /Limpar filtros/i }).first().click();
const download = page.waitForEvent('download');
await page.getByRole('button', { name: /Exportar relatório/ }).click();
await download;
```

## Gotchas

- Endereço desconhecido abre "Pedidos". "Pular para o conteúdo" também muda o endereço, mas não troca de tela.
- O número em "Precisa de atenção" conta todos os pedidos. Com um período escolhido, ele fica parado na última leitura completa.
- Pedido pago não é cancelado aqui (409); estorne antes no provedor.
- Se o Asaas falhar no cancelamento, o pedido fica cancelado com o aviso "Cobrança ainda aberta" e o botão "Tentar de novo". A InfinitePay não permite encerrar a cobrança pela API.
- Avisos por pedido ficam em `src/admin/components/AdminOrderAlerts.tsx`; o significado de cada um está em `docs/ai/domain.md`.
- Cancelados não entram em receita, gráficos nem na lista principal.
- "Em pagamento" na tabela de alas é `stockReserved`: unidades seguradas por até 30 minutos.
- Os dias são calculados no fuso de São Paulo, não em UTC.
- Abaixo de 768px a mesma tabela vira cartões por CSS (`admin-table--cards`); célula nova precisa de `data-label` e `role`.
- O CSV usa ponto e vírgula, que é o que o Excel em português separa em colunas.
- A página inicial não pode citar `/admin`; há teste para isso.
- CPFs começam ocultos na tela, no PDF e no CSV; soltar "Ocultar CPFs" mostra e exporta completos. Não cole capturas reais em notas ou PRs.
