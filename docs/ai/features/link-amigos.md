---
summary: Venda da Ala Amigos do Império (R$ 180) por link exclusivo com token validado no servidor.
---

# Link da Ala Amigos do Império

## Sub-features

- Leitura de `?acesso=` em `src/App.tsx`, que remove o token da barra de endereço.
- Validação em `api/checkout/magic-access.ts` e de novo em `api/checkout/create.ts`, com `api/_lib/magicLink.ts`.
- Janela de compra direta nessa ala, com tamanhos de PP a EXG.

## How to get to it (user POV)

1. A pessoa recebe da equipe um endereço com `?acesso=<token>`.
2. A home abre com a janela de compra já na Ala Amigos do Império.
3. Token errado ou renovado mostra um aviso para pedir o link oficial.

## Driving it with Playwright

Simule a validação e abra a home com qualquer valor de teste:

```ts
await page.route('**/api/checkout/magic-access', (route) =>
  route.fulfill({ json: { ok: true, alaId: 'amigos-do-imperio' } }),
);
await page.goto('/?acesso=token-de-teste');
await expect(page.getByRole('dialog')).toBeVisible();
```

A cobertura atual está no Vitest: `tests/magicLinkFlow.test.tsx` e `tests/checkoutModal.test.tsx`.

## Gotchas

- A ala não aparece na vitrine; sem token, a compra dela é recusada pela API.
- Cupons não valem para essa ala.
- Existe um token padrão no código do servidor para quando `AMIGOS_MAGIC_LINK_TOKEN` não está configurado. Em produção, configure a variável.
- Não importe `api/_lib/magicLink.ts` no site: o token iria para o navegador.
