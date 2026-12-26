---
summary: Compra de fantasia em quatro etapas com Pix ou cartão, cupom, consulta de pagamento e comprovante com QR.
---

# Comprar fantasia

## Sub-features

- Quatro etapas em `src/components/flows/CostumeCheckoutModal.tsx`: fantasia e tamanho, dados, pagamento, cobrança.
- Estado e chamadas à API em `src/hooks/useCostumeCheckout.ts`; criação em `api/checkout/create.ts`; consulta em `api/checkout/status.ts`.
- Pagamento em `src/components/flows/checkout/CheckoutStepPayment.tsx` (Pix ou cartão em até 3 vezes, com cupom) e `src/components/flows/checkout/CheckoutStepCharge.tsx`.
- Comprovante com QR em `src/components/flows/WithdrawalVoucher.tsx`.
- Pedido salvo no aparelho em `src/utils/referral.ts` (`localStorage`, até 07/02/2027) e reaberto pelo rodapé em `src/components/ui/SavedOrders.tsx` ou por `?pedido=`.
- Confirmação pelo webhook `api/webhooks/payment.ts` ou pela consulta a cada 5 segundos, ao voltar para a aba e pelo botão de verificar.

## How to get to it (user POV)

1. Na home, "Comprar Fantasia 2027" rola até a seção Fantasias.
2. "Comprar Fantasia" em uma ala abre a janela de compra.
3. Preencha nome, CPF e WhatsApp, escolha Pix ou cartão e gere a cobrança.
4. Depois do pagamento, a janela mostra o protocolo e o comprovante de retirada.
5. Para reabrir, toque em "Meu comprovante" no fim da página, no mesmo aparelho e navegador. Antes do pagamento, o botão se chama "Meu pedido".

## Driving it with Playwright

Exemplo completo em `tests/e2e/novo-imperio.e2e.ts`. Simule `**/api/checkout/create`, porque o preview não executa a API.

```ts
await expect(page.locator('div#ni-skeleton-screen')).toBeHidden({ timeout: 10000 });
await page.locator('#alas').getByRole('button', { name: 'Comprar Fantasia' }).first().click();
const modal = page.getByRole('dialog');
await modal.getByRole('button', { name: /Avançar para Dados/ }).click();
await modal.getByLabel(/seu nome completo/i).fill('Maria da Silva');
await modal.getByLabel(/cpf \(apenas números\)/i).fill('11144477735');
await modal.getByLabel(/whatsapp com ddd/i).fill('27999990000');
await modal.getByRole('button', { name: /Avançar para Pagamento/ }).click();
await modal.getByRole('radio', { name: /Pix: Aprovação na hora/ }).click();
await modal.getByRole('button', { name: /Gerar Pix/ }).click();
```

Cartão: radio `/Cartão de Crédito\/Débito \(1× a 3×\)/` e botão `/Gerar Pagamento/`.

## Gotchas

- O botão principal da home só rola a página; quem abre a compra é o botão dentro de `#alas`.
- Fechar com dados preenchidos pede confirmação: "Sim, Cancelar e Sair".
- O registro salvo guarda ala, tamanho e preço como foram cobrados. Não recalcule pelo catálogo e não inclua CPF nem e-mail.
- Pedido estornado sai do aparelho na próxima consulta. Falha na consulta mantém o comprovante pago aberto.
- O confete só sai com o pagamento confirmado, nunca ao gerar a cobrança.
- Se o navegador negar a cópia do Pix, a tela mostra o código selecionado para copiar à mão. "Código Copiado" só aparece quando a cópia deu certo.
- O site não envia e-mail. O endereço informado vai só para o gateway de pagamento.
- O token de consulta vai no cabeçalho `x-order-token`; na URL a API responde 401.
- A API é testada no Vitest (`tests/checkout-and-webhooks.test.ts`), não no Playwright.
