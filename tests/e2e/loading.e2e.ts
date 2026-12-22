import { expect, test } from '@playwright/test';

for (const [path, ready] of [
  ['/', '#hero-heading'],
  ['/admin/', '#admin-login-title'],
] as const) {
  test(`skeleton aparece antes do JavaScript e some depois em ${path}`, async ({ page }) => {
    await page.route('**/api/**', (route) => route.fulfill({ status: 401, json: { error: 'x' } }));
    await page.route('**/assets/*.js', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });

    await page.goto(path, { waitUntil: 'commit' });
    await expect(page.locator('div#ni-skeleton-screen')).toBeVisible({ timeout: 1400 });
    await expect(page.locator(ready)).toBeVisible();
    await expect(page.locator('div#ni-skeleton-screen')).toHaveCount(0);
  });
}

test('modal lento mostra skeleton enquanto o código carrega', async ({ page }) => {
  await page.route('**/assets/CostumeCheckoutModal-*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.goto('/');
  await page.locator('#alas').getByRole('button', { name: 'Comprar Fantasia' }).first().click();
  await expect(page.getByRole('status', { name: 'Abrindo' })).toBeVisible({ timeout: 1400 });
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('status', { name: 'Abrindo' })).toHaveCount(0);
});
