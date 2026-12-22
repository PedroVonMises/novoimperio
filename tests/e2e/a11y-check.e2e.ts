import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';

test('senior mode a11y tokens', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('div#ni-skeleton-screen')).toBeHidden({ timeout: 10000 });
  const toggle = page.getByRole('button', { name: /Ativar Modo Leitura Ampliada/ });
  await expect(toggle).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-senior');

  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-senior', 'true');
  await expect(page.getByRole('region', { name: /Controles de leitura ampliada/ })).toBeVisible();

  // O CTA "Comprar Fantasia 2027" agora faz scroll para a seção Fantasias (#alas);
  // o checkout é aberto pelo botão de compra de uma fantasia dentro de #alas.
  await page.getByRole('button', { name: 'Comprar Fantasia 2027' }).first().click();
  const comprarFantasiaBtn = page.locator('#alas').getByRole('button', { name: 'Comprar Fantasia' }).first();
  await expect(comprarFantasiaBtn).toBeVisible();
  await comprarFantasiaBtn.scrollIntoViewIfNeeded();
  await comprarFantasiaBtn.click({ force: true });
  const modal = page.getByRole('dialog');
  await modal.getByRole('button', { name: /Avançar para Dados/ }).click();
  await modal.getByLabel(/nome completo/i).fill('Maria da Silva');
  await modal.getByLabel(/cpf/i).fill('11144477735');
  await modal.getByLabel(/whatsapp/i).fill('27999990000');
  await modal.getByRole('button', { name: /Avançar para Pagamento/ }).click();
  const confirm = modal.getByRole('button', { name: /Gerar Pix/ });
  const box = await confirm.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(56);
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(56);

  // Fecha o modal de checkout de forma limpa via discard guard antes de interagir com o header.
  await modal.getByRole('button', { name: /Fechar janela de compra/ }).click();
  await expect(modal.getByRole('alert')).toContainText(/Deseja realmente cancelar e sair/);
  await modal.getByRole('button', { name: /Sim, Cancelar e Sair/ }).click();
  await expect(modal).toBeHidden();

  await page.getByRole('button', { name: /Desativar Modo Leitura Ampliada/ }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-senior');
});

test('focus trap mantém foco no diálogo e Escape fecha (a11y)', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('div#ni-skeleton-screen')).toBeHidden({ timeout: 10000 });
  // O CTA "Comprar Fantasia 2027" agora faz scroll para a seção Fantasias (#alas);
  // o checkout é aberto pelo botão de compra de uma fantasia dentro de #alas.
  await page.getByRole('button', { name: 'Comprar Fantasia 2027' }).first().click();
  const comprarFantasiaBtn = page.locator('#alas').getByRole('button', { name: 'Comprar Fantasia' }).first();
  await expect(comprarFantasiaBtn).toBeVisible();
  await comprarFantasiaBtn.scrollIntoViewIfNeeded();
  await comprarFantasiaBtn.click({ force: true });
  const modal = page.getByRole('dialog');
  await expect(modal).toBeVisible();

  let inside = await page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    return Boolean(a && a.closest('[role="dialog"]'));
  });
  expect(inside).toBe(true);

  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  inside = await page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    return Boolean(a && a.closest('[role="dialog"]'));
  });
  expect(inside).toBe(true);

  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
});

for (const theme of ['light', 'dark']) {
  test(`sem violações graves de acessibilidade (${theme})`, async ({ page }) => {
    await page.addInitScript((value) => localStorage.setItem('ni_theme_mode', value), theme);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('#hero-heading')).toBeVisible();

    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze();
    const serious = violations
      .filter(({ impact }) => impact === 'serious' || impact === 'critical')
      .flatMap(({ id, nodes }) => nodes.map((node) => `${id}: ${node.target} ${node.any[0]?.message ?? ''}`));
    expect(serious).toEqual([]);
  });
}
