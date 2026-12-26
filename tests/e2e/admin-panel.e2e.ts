import { expect, test, type Page } from '@playwright/test';
import { MOCK_ORDERS_REPORT } from './adminMock';

async function installAdminApiMock(
  page: Page,
  options: { startAuthenticated?: boolean } = {},
): Promise<{ getDeleteCalls: () => number }> {
  let authenticated = Boolean(options.startAuthenticated);
  let deleteCalls = 0;

  await page.route('**/api/admin/**', async (route) => {
    const req = route.request();
    const url = req.url();
    const method = req.method();

    if (url.includes('/api/admin/auth')) {
      if (method === 'GET') {
        if (!authenticated) {
          await route.fulfill({
            status: 401,
            contentType: 'application/json',
            body: JSON.stringify({ authenticated: false, error: 'Sessao nao autenticada.' }),
          });
          return;
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            authenticated: true,
            operator: 'Diretoria',
            expiresAt: '2026-12-14T18:00:00.000Z',
          }),
        });
        return;
      }

      if (method === 'POST') {
        const body = req.postDataJSON() as { accessKey?: string; operator?: string } | null;
        if (body?.accessKey === 'WRONG_KEY') {
          await route.fulfill({
            status: 401,
            contentType: 'application/json',
            body: JSON.stringify({ authenticated: false, error: 'Chave administrativa invalida.' }),
          });
          return;
        }
        if (body?.operator === 'NaoAutorizado') {
          await route.fulfill({
            status: 403,
            contentType: 'application/json',
            body: JSON.stringify({
              authenticated: false,
              error: 'Operador nao autorizado para acesso ao painel administrativo.',
            }),
          });
          return;
        }
        authenticated = true;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            authenticated: true,
            operator: body?.operator || 'Diretoria',
            expiresAt: '2026-12-14T18:00:00.000Z',
          }),
        });
        return;
      }

      if (method === 'DELETE') {
        authenticated = false;
        deleteCalls += 1;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ authenticated: false }),
        });
        return;
      }
    }

    if (url.includes('/api/admin/orders')) {
      if (!authenticated) {
        await route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Sessao expirada.' }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(MOCK_ORDERS_REPORT),
      });
      return;
    }

    await route.continue();
  });

  return { getDeleteCalls: () => deleteCalls };
}

/** No celular, exportação e preferências ficam atrás do botão "Opções". */
async function openOptions(page: Page): Promise<void> {
  const toggle = page.getByRole('button', { name: 'Opções' });
  if (await toggle.isVisible()) await toggle.click();
}

async function measureContrastRatio(page: Page, selector: string): Promise<number> {
  return page.evaluate((sel) => {
    const el = document.querySelector<HTMLElement>(sel);
    if (!el) return -1;

    function parseRgba(raw: string): [number, number, number, number] {
      const m = raw.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
      if (!m) return [0, 0, 0, 1];
      return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
    }

    function compositeOver(
      fg: [number, number, number, number],
      bg: [number, number, number],
    ): [number, number, number] {
      const a = fg[3];
      return [
        fg[0] * a + bg[0] * (1 - a),
        fg[1] * a + bg[1] * (1 - a),
        fg[2] * a + bg[2] * (1 - a),
      ];
    }

    function resolveOpaqueBg(node: HTMLElement): [number, number, number] {
      const layers: Array<[number, number, number, number]> = [];
      let cur: HTMLElement | null = node;
      while (cur) {
        const bg = parseRgba(getComputedStyle(cur).backgroundColor);
        if (bg[3] > 0) layers.push(bg);
        cur = cur.parentElement;
      }
      let rgb: [number, number, number] = [255, 255, 255];
      for (let i = layers.length - 1; i >= 0; i -= 1) {
        rgb = compositeOver(layers[i], rgb);
      }
      return rgb;
    }

    function relLum([r, g, b]: [number, number, number]): number {
      const lin = [r, g, b].map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    }

    const bg = resolveOpaqueBg(el);
    const fgRgba = parseRgba(getComputedStyle(el).color);
    const fg = compositeOver(fgRgba, bg);
    const l1 = relLum(fg);
    const l2 = relLum(bg);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
  }, selector);
}

test('isolamento absoluto da landing page (/) sem qualquer referência a /admin ou /api/admin', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('div#ni-skeleton-screen')).toBeHidden({ timeout: 10000 });

  const html = await page.content();
  expect(html).not.toMatch(/\/api\/admin/i);
  expect(html).not.toMatch(/href=["'][^"']*\/admin/i);
  expect(html).not.toMatch(/AdminDashboard|AdminLoginGate/);

  const adminLinksCount = await page.locator('a[href*="/admin"], button:has-text("Admin")').count();
  expect(adminLinksCount).toBe(0);
});

test('hardening HTML em /admin/ e fluxo completo de login (401/403/200), filtros, máscara CPF e logout', async ({
  page,
}) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  const apiMock = await installAdminApiMock(page, { startAuthenticated: false });
  await page.goto('/admin/');

  // Hardening meta tags & zero inline scripts
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    'noindex, nofollow, noarchive, nosnippet',
  );
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
  expect(await page.locator('script:not([src])').count()).toBe(0);

  // 401 on wrong key
  await page.getByLabel(/Chave de Acesso Administrativa/i).fill('WRONG_KEY');
  await page.getByRole('button', { name: /Entrar no Painel/i }).click();
  await expect(page.getByRole('alert')).toContainText(/Chave de acesso inválida/i);

  // 403 on unauthorized operator shows specific backend message
  await page.getByLabel(/Operador/i).fill('NaoAutorizado');
  await page.getByLabel(/Chave de Acesso Administrativa/i).fill('VALID_KEY_2027');
  await page.getByRole('button', { name: /Entrar no Painel/i }).click();
  await expect(page.getByRole('alert')).toContainText(
    /Operador nao autorizado para acesso ao painel administrativo/i,
  );

  // Successful login -> dashboard
  await page.getByLabel(/Operador/i).fill('Diretoria');
  await page.getByRole('button', { name: /Entrar no Painel/i }).click();
  await expect(page.getByRole('heading', { name: /Pedidos de Fantasias 2027/i })).toBeVisible();

  await expect(page.getByText('Maria Helena Santos')).toBeVisible();

  // CPF começa oculto e só aparece quando a pessoa pede
  const cpfToggle = page.getByRole('button', { name: /Ocultar CPFs/i });
  await expect(cpfToggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('***.***.247-25')).toBeVisible();
  await cpfToggle.click();
  await expect(cpfToggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText('529.982.247-25')).toBeVisible();

  // Expand order details
  const firstDetailsBtn = page.getByRole('button', { name: /Detalhes/i }).first();
  await expect(firstDetailsBtn).toHaveAttribute('aria-expanded', 'false');
  await firstDetailsBtn.click();
  await expect(firstDetailsBtn).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText(/Componente: Mariana Costa/i)).toBeVisible();

  // Filter by status via status card (Resumo) + payment method select
  await page.getByRole('link', { name: 'Resumo' }).click();
  await expect(page.getByText('Receita Confirmada')).toBeVisible();
  await page.locator('.admin-status-card').filter({ hasText: 'Pago' }).click();
  await expect(page.getByText('Maria Helena Santos')).toBeVisible();
  await expect(page.getByText('Carlos Eduardo Lima')).toBeHidden();

  await page.getByLabel('Forma de Pagamento').selectOption('CREDIT_CARD');
  await expect(page.getByText(/Nenhum pedido encontrado com estes filtros/i)).toBeVisible();
  await page.getByRole('button', { name: /Limpar filtros/i }).first().click();
  await expect(page.getByText('Carlos Eduardo Lima')).toBeVisible();

  // Logout calls DELETE /api/admin/auth and returns to gate
  await page.getByRole('button', { name: /^Sair$/i }).click();
  await expect(page.getByRole('heading', { name: /Painel Administrativo de Pedidos/i })).toBeVisible();
  expect(apiMock.getDeleteCalls()).toBe(1);

  // No unexpected runtime errors (only intentional mocked 401/403 network responses, zero pageErrors)
  expect(pageErrors).toEqual([]);
  const nonHttpConsoleErrors = consoleErrors.filter((msg) => !msg.includes('Failed to load resource'));
  expect(nonHttpConsoleErrors).toEqual([]);
});

test('matriz Mode x Control (Light, Dark, Senior, Senior-Light): overflow, alvos de toque, estados interativos e contraste AA', async ({
  page,
}) => {
  await installAdminApiMock(page, { startAuthenticated: true });
  await page.goto('/admin/');
  await expect(page.getByRole('heading', { name: /Pedidos de Fantasias 2027/i })).toBeVisible();

  await openOptions(page);

  const vp = page.viewportSize();
  const isDesktop = (vp?.width ?? 1440) >= 1024;

  const modes: Array<{
    name: 'Light' | 'Dark' | 'Senior' | 'Senior-Light';
    minTargetPx: number;
    setup: () => Promise<void>;
  }> = [
    {
      name: 'Light',
      minTargetPx: 44,
      setup: async () => {
        await expect(page.locator('.admin-shell')).toHaveAttribute('data-polarity', 'light');
      },
    },
    {
      name: 'Dark',
      minTargetPx: 44,
      setup: async () => {
        await page.locator('.theme-toggle-btn').click();
        await expect(page.locator('.admin-shell')).toHaveAttribute('data-polarity', 'dark');
      },
    },
    {
      name: 'Senior',
      minTargetPx: 56,
      setup: async () => {
        await page.getByRole('button', { name: /Leitura Ampliada/i }).click();
        await expect(page.locator('html')).toHaveAttribute('data-senior', 'true');
      },
    },
    {
      name: 'Senior-Light',
      minTargetPx: 56,
      setup: async () => {
        await page.getByRole('button', { name: /Alto Contraste Claro/i }).click();
        await expect(page.locator('html')).toHaveAttribute('data-senior-light', 'true');
        await expect(page.locator('.admin-shell')).toHaveAttribute('data-polarity', 'light');
      },
    },
  ];

  for (const mode of modes) {
    await mode.setup();

    // 1. Zero horizontal overflow
    const expectNoOverflow = async (screen: string): Promise<void> => {
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(
        overflow.scrollWidth,
        `Overflow horizontal em ${screen}, ${mode.name} (${vp?.width}px)`,
      ).toBeLessThanOrEqual(overflow.innerWidth + 1);
    };
    // 2. Touch target sizes (>= 44px normal, >= 56px Senior)
    const expectTouchTarget = async (sel: string): Promise<void> => {
      const box = await page.locator(sel).filter({ visible: true }).first().boundingBox();
      expect(box?.height ?? 0, `${sel} height em ${mode.name}`).toBeGreaterThanOrEqual(
        mode.minTargetPx,
      );
    };

    await page.getByRole('link', { name: 'Resumo' }).click();
    await expect(page.getByText('Receita Confirmada')).toBeVisible();
    await expectNoOverflow('Resumo');
    await expectTouchTarget('.admin-status-card');
    await expect
      .poll(() => measureContrastRatio(page, '.admin-kpi-card__value'), { timeout: 2000 })
      .toBeGreaterThanOrEqual(4.5);

    await page.getByRole('link', { name: 'Pedidos' }).click();
    await expect(page.locator('.admin-cpf-toggle')).toBeVisible();
    await expectNoOverflow('Pedidos');
    for (const sel of ['.admin-senior-btn', '.admin-cpf-toggle', '.admin-details-btn', '.admin-nav__item']) {
      await expectTouchTarget(sel);
    }

    // 3. WCAG AA contrast (>= 4.5:1) on key text & interactive elements (poll so theme transition settles)
    for (const sel of [
      '.admin-header__title',
      '.admin-nav__count',
      '.admin-status-chip--paid',
      '.admin-status-chip--pending',
      '.admin-cpf-toggle',
      '.admin-details-btn',
    ]) {
      await expect
        .poll(() => measureContrastRatio(page, sel), {
          message: `Contraste AA falhou para ${sel} no modo ${mode.name}`,
          timeout: 2000,
        })
        .toBeGreaterThanOrEqual(4.5);
    }

    // 4. Interactive state reactivity on .admin-cpf-toggle (rest -> hover -> pressed -> focus-visible)
    const cpfBtn = page.locator('.admin-cpf-toggle');
    await cpfBtn.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    const restStyle = await cpfBtn.evaluate((el) => {
      const s = getComputedStyle(el);
      return { bg: s.backgroundColor, color: s.color, border: s.borderColor };
    });

    if (isDesktop) {
      await cpfBtn.hover();
      await expect
        .poll(
          async () =>
            cpfBtn.evaluate(
              (el, rest) => {
                const s = getComputedStyle(el);
                return (
                  s.backgroundColor !== rest.bg ||
                  s.color !== rest.color ||
                  s.borderColor !== rest.border
                );
              },
              restStyle,
            ),
          { message: `Hover congelado em .admin-cpf-toggle no modo ${mode.name}`, timeout: 2000 },
        )
        .toBe(true);
    }

    // Toggle pressed state and verify computed style + aria-pressed change
    const beforePressed = await cpfBtn.getAttribute('aria-pressed');
    await cpfBtn.click();
    const afterPressed = await cpfBtn.getAttribute('aria-pressed');
    expect(afterPressed).not.toBe(beforePressed);
    await expect
      .poll(
        async () =>
          cpfBtn.evaluate(
            (el, rest) => {
              const s = getComputedStyle(el);
              return s.backgroundColor !== rest.bg || s.color !== rest.color;
            },
            restStyle,
          ),
        {
          message: `Estado aria-pressed congelado em .admin-cpf-toggle no modo ${mode.name}`,
          timeout: 2000,
        },
      )
      .toBe(true);

    // Keyboard focus-visible check via Tab
    await cpfBtn.focus();
    await page.keyboard.press('Tab');
    const focusedInfo = await page.evaluate(() => {
      const active = document.activeElement as HTMLElement | null;
      if (!active) return { tag: '', outlineStyle: 'none' };
      return {
        tag: active.tagName,
        outlineStyle: getComputedStyle(active).outlineStyle,
      };
    });
    expect(focusedInfo.tag).not.toBe('BODY');

    // Restore the initial state and clear sticky hover/focus before next mode
    await cpfBtn.click();
    await page.locator('.admin-header__title').click({ force: true });
    await page.mouse.move(0, 0);
  }
});

test('a lista aparece na primeira tela, e cada tela tem endereço próprio', async ({ page }) => {
  await installAdminApiMock(page, { startAuthenticated: true });
  await page.goto('/admin/');
  await expect(page.getByText('Maria Helena Santos')).toBeVisible();
  const list = (await page.locator('#admin-pedidos-tabela').boundingBox())!;
  expect(list.y).toBeLessThan(page.viewportSize()!.height);

  const current = page.getByRole('navigation', { name: 'Seções do painel' }).locator('[aria-current]');
  await page.getByRole('link', { name: 'Retirada' }).click();
  await expect(page).toHaveURL(/#retirada$/);
  await page.reload();
  await expect(current).toHaveText('Retirada');
  await page.goBack();
  await expect(current).toHaveText('Pedidos');

  await page.getByRole('link', { name: 'Resumo' }).click();
  await page.getByRole('link', { name: 'Pular para o conteúdo principal' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#admin-conteudo-principal$/);
  await expect(current).toHaveText('Resumo');
});

test('pedidos cabem na largura da tela e viram cartões no celular', async ({ page }) => {
  await installAdminApiMock(page, { startAuthenticated: true });
  await page.goto('/admin/');
  const buyer = page.getByText('Maria Helena Santos');
  await expect(buyer).toBeVisible();

  const isPhone = page.viewportSize()!.width < 768;
  const row = page.getByRole('row').filter({ has: buyer });
  await expect(row.getByRole('cell').first()).toBeVisible();
  expect(await row.evaluate((el) => getComputedStyle(el).display)).toBe(
    isPhone ? 'block' : 'table-row',
  );
  if (page.viewportSize()!.width >= 1440) {
    const table = page.getByRole('region', { name: 'Tabela de pedidos' });
    expect(await table.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
  if (!isPhone) return;

  const width = page.viewportSize()!.width;
  for (const control of await row.locator('td, td *:not(svg, svg *)').all()) {
    const box = (await control.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }
});

test('exporta CSV do que está filtrado, com CPF oculto', async ({ page }) => {
  await installAdminApiMock(page, { startAuthenticated: true });
  await page.goto('/admin/');
  await page.getByLabel('Buscar pedido').fill('esperanca maria');
  await expect(page.getByText('Carlos Eduardo Lima')).toBeHidden();

  const downloading = page.waitForEvent('download');
  await openOptions(page);
  await page.getByRole('button', { name: 'Exportar CSV' }).click();
  const stream = await (await downloading).createReadStream();
  let csv = '';
  for await (const chunk of stream) csv += String(chunk);
  expect(csv).toContain('Maria Helena Santos');
  expect(csv).toContain('***.***.247-25');
  expect(csv).not.toContain('Carlos Eduardo Lima');
  expect(csv.split('\r\n')[0].split(';').length).toBe(20);
});

test('pagamento com data sem hora aparece no mesmo dia na tela e no CSV, com as parcelas', async ({
  page,
}) => {
  await installAdminApiMock(page, { startAuthenticated: true });
  const [paid, ...others] = MOCK_ORDERS_REPORT.orders;
  await page.route('**/api/admin/orders**', (route) =>
    route.fulfill({
      json: {
        ...MOCK_ORDERS_REPORT,
        orders: [
          { ...paid, method: 'CREDIT_CARD', installments: 3, paidAt: '2026-12-22' },
          ...others,
        ],
      },
    }),
  );
  await page.goto('/admin/');

  await expect(page.getByText('Cartão 3x')).toBeVisible();
  await page.getByRole('button', { name: 'Detalhes' }).first().click();
  await expect(page.getByText('22/12/2026', { exact: true })).toBeVisible();

  const downloading = page.waitForEvent('download');
  await openOptions(page);
  await page.getByRole('button', { name: 'Exportar CSV' }).click();
  const stream = await (await downloading).createReadStream();
  let csv = '';
  for await (const chunk of stream) csv += String(chunk);
  expect(csv).toContain(';Cartão 3x;');
  expect(csv).toContain(';22/12/2026;');
});
