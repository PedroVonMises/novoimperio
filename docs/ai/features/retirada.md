---
summary: Retirada das fantasias no painel - busca, leitura do QR do comprovante, marcar e desfazer entrega, e histórico de ações.
---

# Retirada e histórico

## Sub-features

- Tela em `src/admin/views/PickupView.tsx`; câmera em `src/admin/components/QrScanner.tsx`, com `jsqr` baixado só ao abrir.
- Regra em `api/_lib/delivery.ts`, chamada por `api/admin/operations.ts`.
- Histórico em `src/admin/views/HistoryView.tsx`, gravado por `api/_lib/auditLog.ts`: login, cancelamento, entrega e entrega desfeita.

## How to get to it (user POV)

1. No painel, abra "Retirada".
2. Digite protocolo, nome ou CPF, ou toque em "Ler QR do comprovante".
3. Confira nome, final do CPF e itens; toque em "Marcar como entregue".
4. Errou? "Desfazer entrega". Tudo aparece em "Histórico".

## Driving it with Playwright

Exemplo completo, inclusive com câmera falsa, em `tests/e2e/admin-operations.e2e.ts`.

```ts
await page.getByRole('button', { name: 'Retirada' }).click();
await page.getByLabel('Protocolo, nome ou CPF').fill('NI-2027-A1B2');
await page.getByRole('button', { name: 'Marcar como entregue' }).click();
```

## Gotchas

- O QR do comprovante contém só o protocolo.
- A câmera exige HTTPS e `Permissions-Policy: camera=(self)`, liberado apenas para `/admin` em `vercel.json`.
- Pedido já entregue responde 409 com o nome de quem entregou, para dois aparelhos não entregarem duas vezes.
- A entrega vale para o pedido inteiro.
- Com contestação ou estorno parcial em aberto, `deliver` responde 409. A tela pede confirmação e envia `deliver_disputed`, e o histórico registra isso.
