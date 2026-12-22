---
summary: Quantidade disponível por ala e tamanho, calculada da cota, do estoque e dos pedidos pagos, com retenção de 30 minutos.
---

# Estoque ao vivo

## Sub-features

- Endpoint público `api/catalog/stock.ts`, sem dados pessoais.
- Cálculo único em `api/_lib/stockSnapshot.ts`, usado pelo site e pelo painel.
- Retenção, confirmação e devolução em `api/_lib/inventoryStore.ts`.
- Ajuste no painel em `src/admin/views/StockView.tsx`, com `adjust_stock` em `api/_lib/stockOps.ts`.
- No site, `src/hooks/useLiveCatalogStock.ts` atualiza ao abrir e ao voltar para a janela, no máximo a cada 30 segundos.

## How to get to it (user POV)

1. Na seção Fantasias, uma ala sem unidades mostra "ESGOTADO" e o botão de compra fica desabilitado.
2. Na compra, só é possível escolher o que está disponível.
3. No painel, a tabela por ala mostra disponível e em pagamento.
4. Em "Estoque", escolha ala e tamanho, informe quantas unidades somar ou retirar e o motivo. O ajuste aparece no Histórico.

## Driving it with Playwright

Simule o endpoint para controlar a quantidade:

```ts
await page.route('**/api/catalog/stock', (route) =>
  route.fulfill({
    json: {
      updatedAt: '2026-12-22T00:00:00.000Z',
      alas: { olodum: { availableBySize: { M: 0, G: 0, GG: 0, EXG: 0 }, totalAvailable: 0, soldOut: true } },
    },
  }),
);
```

As regras são testadas em `tests/catalog-stock-sync.test.ts`.

## Gotchas

- Se o endpoint falhar, o site usa em silêncio a cota fixa do catálogo. Quem barra venda sem estoque é a API.
- O restante é o menor valor entre o estoque salvo e a cota (mais os ajustes) menos os pedidos pagos. Por isso o ajuste é uma soma, guardada em `adjusted`, e altera os dois lados. Não edite a chave no Redis à mão.
- O ajuste não deixa o estoque abaixo do que está em pagamento.
- Somar unidades em uma ala esgotada, como a Ala 16, abre a venda dela no site.
- `reserved` em `InventoryItem` é retenção temporária, sem relação com forma de pagamento.
- Retenção vencida não garante a unidade: ver "pagamento depois dos 30 minutos" em `docs/ai/decisions.md`.
- Retenções vencidas são limpas na próxima operação de estoque, não por uma tarefa agendada.
