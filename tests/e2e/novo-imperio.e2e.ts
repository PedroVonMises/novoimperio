import { test, expect } from '@playwright/test';

const COMPRAR = 'Comprar Fantasia 2027';

test('homepage carrega com identidade da escola, 7 seções exatas e CTAs principais', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('#hero-heading')).toHaveText(
    'O Império da Arte Desce o Morro.',
  );
  await expect(page.locator('main > section')).toHaveCount(7);
  await expect(page.getByRole('button', { name: COMPRAR }).first()).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Pedir visita pelo WhatsApp/ }).first(),
  ).toBeVisible();
});

test('checkout de ponta a ponta em demonstração: Pix gera voucher com protocolo NI2027-DEMO', async ({
  page,
}) => {
  await page.route('**/api/checkout/create', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        orderId: 'demo_NI2027-DEMO4201',
        protocol: 'NI2027-DEMO4201',
        provider: 'demo',
        method: 'PIX',
        amountBrl: 150,
        status: 'PENDING',
        pixPayload:
          '00020126580014BR.GOV.BCB.PIX0136asaas-novo-imperio-ni2027-demo42015204000053039865406150.005802BR5925ACSEGRES NOVO IMPERIO6007VITORIA62070503***6304DEMO',
        expiresInMinutes: 30,
      }),
    });
  });

  await page.goto('/');
  // Aguarda skeleton screen desaparecer (alveja apenas o div, não o style)
  await expect(page.locator('div#ni-skeleton-screen')).toBeHidden({ timeout: 10000 });
  // O CTA "Comprar Fantasia 2027" agora faz scroll para a seção Fantasias (#alas)
  await page.getByRole('button', { name: COMPRAR }).first().click();
  // Na seção Fantasias, clica no botão de compra de uma fantasia disponível (escopo #alas)
  const comprarFantasiaBtn = page.locator('#alas').getByRole('button', { name: 'Comprar Fantasia' }).first();
  await expect(comprarFantasiaBtn).toBeVisible();
  await comprarFantasiaBtn.scrollIntoViewIfNeeded();
  await comprarFantasiaBtn.click({ force: true });

  const modal = page.getByRole('dialog');
  await expect(modal.getByText(/1\. Escolha sua Fantasia e Tamanho/)).toBeVisible();
  await modal.getByRole('button', { name: /Avançar para Dados/ }).click();

  await expect(modal.getByText(/2\. Seus Dados para Retirada/)).toBeVisible();
  await modal.getByLabel(/seu nome completo/i).fill('Maria da Silva');
  await modal.getByLabel(/cpf \(apenas números\)/i).fill('11144477735');
  await modal.getByLabel(/whatsapp com ddd/i).fill('27999990000');
  await modal.getByRole('button', { name: /Avançar para Pagamento/ }).click();

  await expect(modal.getByText(/3\. Escolha Como Prefere Pagar/)).toBeVisible();
  await modal.getByRole('radio', { name: /Pix: Aprovação na hora/ }).click();
  await modal.getByRole('button', { name: /Gerar Pix/ }).click();

  await expect(modal.getByText(/NI2027-DEMO\d{4}/)).toBeVisible();
  await expect(modal.locator('.pix-qr-box')).toBeVisible(); // QR Code do protocolo (escaneável)
  await expect(modal.locator('.pix-qr-box > span > svg')).toBeVisible();
  await expect(modal.getByRole('button', { name: /Copiar Código Pix/ })).toBeVisible();
});

test('checkout cartão em demonstração: confirma pagamento e exibe comprovante', async ({
  page,
}) => {
  await page.route('**/api/checkout/create', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        orderId: 'demo_NI2027-DEMO7788',
        protocol: 'NI2027-DEMO7788',
        provider: 'demo',
        method: 'CREDIT_CARD',
        amountBrl: 150,
        status: 'PENDING',
        expiresInMinutes: 30,
      }),
    });
  });

  await page.goto('/');
  await expect(page.locator('div#ni-skeleton-screen')).toBeHidden({ timeout: 10000 });
  // O CTA "Comprar Fantasia 2027" agora faz scroll para a seção Fantasias (#alas)
  await page.getByRole('button', { name: COMPRAR }).first().click();
  // Na seção Fantasias, clica no botão de compra de uma fantasia disponível (escopo #alas)
  const comprarFantasiaBtn = page.locator('#alas').getByRole('button', { name: 'Comprar Fantasia' }).first();
  await expect(comprarFantasiaBtn).toBeVisible();
  await comprarFantasiaBtn.scrollIntoViewIfNeeded();
  await comprarFantasiaBtn.click({ force: true });

  const modal = page.getByRole('dialog');
  await modal.getByRole('button', { name: /Avançar para Dados/ }).click();
  await modal.getByLabel(/seu nome completo/i).fill('Maria da Silva');
  await modal.getByLabel(/cpf \(apenas números\)/i).fill('11144477735');
  await modal.getByLabel(/whatsapp com ddd/i).fill('27999990000');
  await modal.getByRole('button', { name: /Avançar para Pagamento/ }).click();

  await modal.getByRole('radio', { name: /Cartão de Crédito\/Débito \(1× a 3×\)/ }).click();
  await modal.getByRole('button', { name: /Gerar Pagamento/ }).click();
  await expect(modal.getByText(/Cobrança segura no Cartão de Crédito\/Débito/)).toBeVisible();
  await modal
    .getByRole('button', { name: /Confirmar Pagamento no Cartão \(Demonstração\)/ })
    .click();

  await expect(modal.getByText(/Pagamento Confirmado!/)).toBeVisible();
  await expect(modal.getByText(/NI2027-DEMO\d{4}/)).toBeVisible();
  await expect(modal.getByText('Apresente na quadra')).toBeVisible();
  await expect(modal.getByText(/Validar Protocolo/i)).toHaveCount(0);
});

test('armadilha de foco do modal: foco fica preso no diálogo e Escape fecha', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('div#ni-skeleton-screen')).toBeHidden({ timeout: 10000 });
  // O CTA "Comprar Fantasia 2027" agora faz scroll para a seção Fantasias (#alas)
  await page.getByRole('button', { name: COMPRAR }).first().click();
  // Na seção Fantasias, clica no botão de compra de uma fantasia disponível (escopo #alas)
  const comprarFantasiaBtn = page.locator('#alas').getByRole('button', { name: 'Comprar Fantasia' }).first();
  await expect(comprarFantasiaBtn).toBeVisible();
  await comprarFantasiaBtn.scrollIntoViewIfNeeded();
  await comprarFantasiaBtn.click({ force: true });

  const modal = page.getByRole('dialog');
  await expect(modal).toBeVisible();

  const focusedInModal = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    return Boolean(active && active.closest('[role="dialog"]'));
  });
  expect(focusedInModal).toBe(true);

  // Navega com Tab dentro do modal; o foco nunca deve escapar para fora do diálogo.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const stillInModal = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    return Boolean(active && active.closest('[role="dialog"]'));
  });
  expect(stillInModal).toBe(true);

  // Escape fecha o modal e devolve o foco à página.
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
});

test('lightbox da galeria: abre, navega com as setas e fecha', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Ampliar Arte Oficial 2027/ }).first().click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: /Fechar galeria/ })).toBeVisible();

  // Seta direita (item único: dá laço no mesmo item; não deve quebrar).
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByRole('button', { name: /Fechar galeria/ })).toBeVisible();

  await page.getByRole('button', { name: /Fechar galeria/ }).click();
  await expect(dialog).toBeHidden();
});

test('modo sênior: ativa fonte ampliada, dataset no html e barra de conforto', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveAttribute('data-senior');

  await page.getByRole('button', { name: /Ativar Modo Leitura Ampliada/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-senior', 'true');
  await expect(page.getByText(/Texto Maior: Ligado/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Desativar Modo Leitura Ampliada/ })).toBeVisible();

  await page.getByRole('button', { name: /Desativar Modo Leitura Ampliada/ }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-senior');
});

test('visita à Quadra: o rodapé leva ao formulário, que abre o WhatsApp e registra o pedido', async ({
  page,
  context,
}) => {
  await context.route('https://wa.me/**', (route) => route.fulfill({ body: 'WhatsApp' }));
  let saved: Record<string, unknown> | undefined;
  await page.route('**/api/quadra-visit', async (route) => {
    saved = (route.request().postDataJSON() as { visit: Record<string, unknown> }).visit;
    await route.fulfill({ status: 201, json: { ok: true } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: /Agendar Visita à Quadra/ }).click();
  const form = page.locator('#agendar-visita');
  await expect(form.getByRole('heading')).toBeInViewport();

  await form.getByLabel(/seu nome completo/i).fill('Maria das Graças');
  await form.getByLabel(/whatsapp com ddd/i).fill('27999990000');
  const popup = context.waitForEvent('page');
  await form.getByRole('button', { name: /Pedir visita pelo WhatsApp/ }).click();
  const whatsapp = await popup;
  await whatsapp.waitForURL(/^https:\/\/wa\.me\/5527997030982\?text=/);
  expect(new URL(whatsapp.url()).searchParams.get('text')).toContain('Maria das Graças');

  await expect(page.locator('#quadra').getByRole('status')).toContainText(
    'Envie a mensagem no WhatsApp para confirmar',
  );
  expect(saved).toMatchObject({ name: 'Maria das Graças', whatsapp: '27999990000' });
});
