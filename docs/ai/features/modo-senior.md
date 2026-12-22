---
summary: Modo de leitura ampliada - fonte maior, alvos de toque de 56px, sem animação, contraste claro opcional e testes por largura.
---

# Modo Sênior

## Sub-features

- Estado em `src/hooks/useSeniorMode.ts`, guardado no navegador (`ni_senior_mode` e `ni_senior_light`).
- Marca `data-senior` e `data-senior-light` no `<html>`; estilos em `src/styles/senior.css`.
- Barra "Controles de leitura ampliada" com opção de contraste claro.

## How to get to it (user POV)

1. No topo do site, toque em "Ativar Modo Leitura Ampliada".
2. Texto e botões crescem e as animações param.
3. A escolha continua valendo na próxima visita.

## Driving it with Playwright

```ts
await page.getByRole('button', { name: /Ativar Modo Leitura Ampliada/ }).click();
await expect(page.locator('html')).toHaveAttribute('data-senior', 'true');
```

Para já abrir no modo: `page.addInitScript(() => localStorage.setItem('ni_senior_mode', 'true'))`. Veja `tests/e2e/a11y-check.e2e.ts` e `tests/e2e/responsive.e2e.ts`.

## Gotchas

- Abaixo de 390px o botão do topo mostra só o ícone. Esconder também o ícone deixa um botão vazio; há teste para isso.
- `overflow-x: clip` esconde cortes: teste com o arquivo de responsividade, não com `scrollWidth`.
- Confira sempre claro, escuro, sênior e sênior claro: cada combinação tem cores próprias.
- Rosa `#FF69B4` é só para cancelar, voltar e fechar; azul é para avançar.
