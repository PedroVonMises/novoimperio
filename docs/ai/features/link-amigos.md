---
summary: Venda da Ala Amigos do Império (R$ 180) por link exclusivo — atualmente pausada (sem Pix nem cartão no site).
---

# Link da Ala Amigos do Império

## Sub-features

- Estado atual (**pausado** em `shared/costumeCatalog.ts` com `isActive: false`): todos os links mágicos criados em 15/12 são bloqueados no frontend (`src/App.tsx`, `src/hooks/useCostumeCheckout.ts`) e no backend (`api/checkout/magic-access.ts` e `api/checkout/create.ts`), impedindo novas compras em Pix e cartão.
- Pedidos já feitos antes da pausa continuam abrindo normalmente pelo comprovante (`?pedido=`).
- Leitura de `?acesso=` em `src/App.tsx`, que remove o token da barra de endereço e exibe aviso de pausa.
- Validação em `api/checkout/magic-access.ts` e de novo em `api/checkout/create.ts`, com `api/_lib/magicLink.ts`.

## How to get to it (user POV)

1. Quem abre um endereço com `?acesso=<token>` ou `/amigos-do-imperio` vê a janela de aviso informando que os links exclusivos estão pausados e direcionando para o WhatsApp oficial.
2. Novas compras dessa ala pelo site (Pix ou cartão) não são permitidas enquanto `isActive: false`.

## Driving it with Playwright

Abra a home com qualquer `?acesso=` e confirme o aviso de pausa sem abrir o checkout:

```ts
await page.goto('/?acesso=token-de-teste');
await expect(page.getByRole('heading', { name: /Link exclusivo indisponível/i })).toBeVisible();
```

A cobertura atual está no Vitest: `tests/magicLinkFlow.test.tsx`, `tests/checkoutModal.test.tsx` e `tests/checkout-and-webhooks.test.ts`.

## Gotchas

- A ala não aparece na vitrine; com `isActive: false`, tanto `magic-access` quanto `checkout/create` respondem `403` mesmo com token válido.
- Cupons não valem para essa ala.
- Para reativar no futuro, volte `isActive: true` em `shared/costumeCatalog.ts` e confira `AMIGOS_MAGIC_LINK_TOKEN` na Vercel.
- Não importe `api/_lib/magicLink.ts` no site: o token iria para o navegador.
