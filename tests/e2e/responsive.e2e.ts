import { expect, test } from '@playwright/test';

const WIDTHS = [320, 360, 390, 600, 768, 900, 1024, 1200, 1440];

// `overflow-x: clip` na página esconde cortes de uma checagem por scrollWidth,
// então cada controle é medido contra as bordas da tela.
for (const senior of [false, true]) {
  test(`nenhum controle cortado de 320 a 1440px (sênior: ${senior})`, async ({ page }) => {
    if (senior) {
      await page.addInitScript(() => localStorage.setItem('ni_senior_mode', 'true'));
    }
    await page.goto('/');
    await expect(page.locator('#hero-heading')).toBeVisible();

    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 844 });
      const cut = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('a, button, input, select, h1, h2, h3')]
          .filter((el) => el.checkVisibility() && !el.closest('.skip-link, .festive-marquee'))
          .map((el) => ({ el, rect: el.getBoundingClientRect() }))
          .filter(
            ({ rect }) => rect.width > 0 && (rect.right > innerWidth + 1 || rect.left < -1),
          )
          .map(({ el, rect }) => `${el.className || el.tagName} ${Math.round(rect.right)}`),
      );
      expect.soft(cut, `${width}px`).toEqual([]);

      const blank = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.site-header button')]
          .filter((el) => el.checkVisibility())
          .filter((el) => ![...el.querySelectorAll('svg, span')].some((c) => c.checkVisibility() && c.getBoundingClientRect().width > 0) && !el.innerText.trim())
          .map((el) => el.className),
      );
      expect.soft(blank, `botão sem ícone nem texto em ${width}px`).toEqual([]);

      // Todo ícone do cabeçalho é quadrado: largura menor que a altura é ícone espremido.
      const squeezed = await page.evaluate(() =>
        [...document.querySelectorAll('.site-header button > svg')]
          .filter((icon) => icon.checkVisibility())
          .map((icon) => ({ icon, rect: icon.getBoundingClientRect() }))
          .filter(({ rect }) => rect.height - rect.width > 1)
          .map(({ icon, rect }) => `${icon.parentElement?.className} ${rect.width}`),
      );
      expect.soft(squeezed, `ícone espremido em ${width}px`).toEqual([]);
    }
  });
}
