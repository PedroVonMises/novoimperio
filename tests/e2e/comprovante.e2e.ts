import { test, expect, type Page } from '@playwright/test';

const PROTOCOLO = 'NI2027-E2E100';

async function simularApi(page: Page): Promise<void> {
  await page.route('**/api/checkout/create', (route) =>
    route.fulfill({
      json: {
        orderId: 'order_e2e_100',
        protocol: PROTOCOLO,
        statusToken: 'tok_e2e',
        provider: 'asaas',
        method: 'PIX',
        amountBrl: 100,
        subtotalBrl: 100,
        status: 'PENDING',
        pixPayload: '000201PIXE2E',
        expiresInMinutes: 30,
      },
    }),
  );
  await page.route('**/api/checkout/status**', (route) =>
    route.fulfill({
      json: {
        status: 'PAID',
        paidAt: '2026-12-25T15:00:00.000Z',
        provider: 'asaas',
        method: 'PIX',
        amountBrl: 100,
      },
    }),
  );
}

test('comprovante pago reabre em outra aba com o preço cobrado e pode ser removido', async ({
  page,
  context,
}, testInfo) => {
  await page.clock.setFixedTime(new Date('2026-12-25T12:00:00-03:00'));
  await simularApi(page);
  await page.goto('/');
  await expect(page.locator('div#ni-skeleton-screen')).toBeHidden();
  await page.locator('#alas').getByRole('button', { name: 'Comprar Fantasia' }).first().click();

  const compra = page.getByRole('dialog');
  await compra.getByRole('button', { name: /Avançar para Dados/ }).click();
  await compra.getByLabel(/seu nome completo/i).fill('Maria da Silva');
  await compra.getByLabel(/cpf \(apenas números\)/i).fill('11144477735');
  await compra.getByLabel(/whatsapp com ddd/i).fill('27999990000');
  await compra.getByRole('button', { name: /Avançar para Pagamento/ }).click();
  await compra.getByRole('button', { name: /Gerar Pix/ }).click();
  await compra.getByRole('button', { name: /Verificar pagamento agora/ }).click();
  await expect(compra.getByText(/Pagamento Confirmado!/)).toBeVisible();
  await expect(compra.getByText(/fica guardado neste aparelho/)).toBeVisible();
  await compra.getByRole('button', { name: /Concluir e Voltar ao Site/ }).click();

  // O pedido guardado passa a ter um preço diferente do catálogo atual (R$ 200)
  const alterados = await page.evaluate((protocolo) => {
    let total = 0;
    for (const chave of Object.keys(localStorage)) {
      const valor = localStorage.getItem(chave) ?? '';
      if (!valor.includes(protocolo) || !valor.includes('"unitPriceBrl":200')) continue;
      localStorage.setItem(chave, valor.replaceAll('"unitPriceBrl":200', '"unitPriceBrl":100'));
      total += 1;
    }
    return total;
  }, PROTOCOLO);
  expect(alterados).toBe(1);
  await page.close();

  // Outro dia, outra aba
  const volta = await context.newPage();
  await volta.clock.setFixedTime(new Date('2027-01-10T12:00:00-03:00'));
  await simularApi(volta);
  await volta.goto(`/?pedido=${PROTOCOLO}`);
  const comprovante = volta.getByRole('dialog');
  await expect(comprovante.getByText(/Pagamento Confirmado!/)).toBeVisible();
  await expect(comprovante.locator('.withdrawal-voucher__item-price')).toHaveText(/R\$\s*100,00/);
  await expect(comprovante.locator('.withdrawal-voucher__meta')).toContainText(/R\$\s*100,00/);
  await volta.screenshot({ path: testInfo.outputPath('comprovante.png') });
  await comprovante.getByRole('button', { name: /Concluir e Voltar ao Site/ }).click();

  const rodape = volta.getByRole('contentinfo');
  const meuComprovante = rodape.getByRole('button', { name: /Meu comprovante/ });
  await meuComprovante.scrollIntoViewIfNeeded();
  await volta.screenshot({ path: testInfo.outputPath('rodape.png') });
  await meuComprovante.click();
  await expect(volta.getByRole('dialog').getByText(PROTOCOLO, { exact: true })).toBeVisible();
  await volta.getByRole('dialog').getByRole('button', { name: /Concluir e Voltar ao Site/ }).click();

  await rodape.getByRole('button', { name: /Remover deste aparelho/ }).click();
  await volta.screenshot({ path: testInfo.outputPath('remover.png') });
  await rodape.getByRole('button', { name: /Sim, remover/ }).click();
  await expect(meuComprovante).toHaveCount(0);

  await volta.goto(`/?pedido=${PROTOCOLO}`);
  await expect(
    volta.getByRole('heading', { name: /Pedido não encontrado neste aparelho/ }),
  ).toBeVisible();
  await volta.screenshot({ path: testInfo.outputPath('nao-encontrado.png') });
});

test('cópia bloqueada pelo navegador deixa o código Pix selecionado', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error('negado'));
  });
  await simularApi(page);
  await page.route('**/api/checkout/status**', (route) =>
    route.fulfill({ json: { status: 'PENDING' } }),
  );
  await page.goto('/');
  await expect(page.locator('div#ni-skeleton-screen')).toBeHidden();
  await page.locator('#alas').getByRole('button', { name: 'Comprar Fantasia' }).first().click();

  const compra = page.getByRole('dialog');
  await compra.getByRole('button', { name: /Avançar para Dados/ }).click();
  await compra.getByLabel(/seu nome completo/i).fill('Maria da Silva');
  await compra.getByLabel(/cpf \(apenas números\)/i).fill('11144477735');
  await compra.getByLabel(/whatsapp com ddd/i).fill('27999990000');
  await compra.getByRole('button', { name: /Avançar para Pagamento/ }).click();
  await compra.getByRole('button', { name: /Gerar Pix/ }).click();
  await compra.getByRole('button', { name: /Copiar Código Pix/ }).click();

  const codigo = compra.getByRole('textbox', { name: 'Código Pix' });
  await expect(codigo).toBeInViewport();
  await expect(codigo).toBeFocused();
  expect(
    await codigo.evaluate((el: HTMLTextAreaElement) =>
      el.value.slice(el.selectionStart, el.selectionEnd),
    ),
  ).toBe('000201PIXE2E');
  await expect(compra.getByText(/Código Copiado/)).toHaveCount(0);
});
