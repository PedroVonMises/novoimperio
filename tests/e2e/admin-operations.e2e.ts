import { expect, test, type Page } from '@playwright/test';
import * as QRCode from 'qrcode';
import { MOCK_ORDERS_REPORT } from './adminMock';

interface HistoryEntry {
  id: string;
  at: string;
  operator: string;
  action: string;
  protocol?: string;
  detail?: string;
}

const VISITS = [
  ['3', 'Ana Clara', '27977776666', '2026-12-27', '13h00'],
  ['2', 'Carlos Henrique', '27988887777', '2026-12-30', '18h00'],
  ['1', 'Maria das Graças Oliveira', '27999990000', '2026-12-30', '20h30'],
].map(([id, name, whatsapp, date, hour]) => ({
  id,
  name,
  whatsapp,
  date,
  hour,
  createdAt: '2026-12-26T18:00:00.000Z',
}));

type PanelView = 'Retirada' | 'Precisa de atenção' | 'Produção' | 'Estoque' | 'Funil' | 'Visitas';

async function openPanel(
  page: Page,
  view: PanelView = 'Retirada',
  firstOrder: Record<string, unknown> = {},
): Promise<void> {
  const report = structuredClone(MOCK_ORDERS_REPORT);
  Object.assign(report.orders[0], firstOrder);
  report.orders[0].stockIssue = 'SHORTAGE';
  const entries: HistoryEntry[] = [];
  const alas = [
    {
      alaId: 'olodum',
      code: 'ALA 14',
      title: 'Olodum',
      sizes: [
        { size: 'M', available: 3, held: 1 },
        { size: 'G', available: 0, held: 0 },
      ],
    },
  ];

  await page.route('**/api/admin/**', async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    if (pathname.endsWith('/auth')) {
      await route.fulfill({
        json: { authenticated: true, operator: 'Ana', expiresAt: '2027-01-01T00:00:00.000Z' },
      });
    } else if (pathname.endsWith('/orders')) {
      await route.fulfill({ json: report });
    } else if (request.method() === 'GET') {
      const visits = [200, 120, 60, 40, 30, 25, 20];
      const steps = [
        'page_view',
        'ala_detail_view',
        'checkout_opened',
        'step_2',
        'step_3',
        'charge_created',
        'paid',
      ].map((step, index) => ({ step, visits: visits[index] }));
      const month = new URL(request.url()).searchParams.get('month');
      const monthVisits = month === '2026-12' ? VISITS : [];
      await route.fulfill({ json: { entries, alas, steps, windowDays: 7, visits: monthVisits } });
    } else {
      const body = request.postDataJSON() as {
        action: string;
        orderId: string;
        size?: string;
        delta?: number;
      };
      if (body.action === 'adjust_stock') {
        alas[0].sizes.find((entry) => entry.size === body.size)!.available += body.delta!;
        await route.fulfill({ json: { alas } });
        return;
      }
      const order = report.orders.find((item) => item.orderId === body.orderId)!;
      if (body.action === 'resolve_stock') {
        delete order.stockIssue;
        await route.fulfill({ json: { order } });
        return;
      }
      const at = '2026-12-22T15:00:00.000Z';
      const deliver = body.action !== 'undo_delivery';
      order.deliveredAt = deliver ? at : undefined;
      order.deliveredBy = deliver ? 'Ana' : undefined;
      entries.unshift({
        id: String(entries.length),
        at,
        operator: 'Ana',
        action: deliver ? 'ORDER_DELIVERED' : 'DELIVERY_UNDONE',
        protocol: String(order.protocol),
      });
      await route.fulfill({ json: { order } });
    }
  });

  await page.goto('/admin/');
  await page.getByRole('link', { name: new RegExp(`^${view}`) }).click();
}

async function expectNoSideScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

test('entrega, desfaz e consulta o histórico', async ({ page }) => {
  await openPanel(page);
  await page.getByLabel('Protocolo, nome ou CPF').fill('maria helena');

  await page.getByRole('button', { name: 'Marcar como entregue' }).click();
  await expect(page.getByText(/Entregue em .* por Ana/)).toBeVisible();
  await expect(page.getByText('1 de 1 pedidos pagos já entregues.')).toBeVisible();
  await expectNoSideScroll(page);

  await page.getByRole('button', { name: 'Desfazer entrega' }).click();
  await expect(page.getByRole('button', { name: 'Marcar como entregue' })).toBeVisible();

  await page.getByRole('link', { name: 'Histórico' }).click();
  await expect(page.getByRole('cell', { name: /Entregou o pedido NI-2027-A1B2/ })).toBeVisible();
  await expect(page.getByRole('cell', { name: /Desfez a entrega NI-2027-A1B2/ })).toBeVisible();
  const table = page.getByRole('region', { name: 'Tabela do histórico' });
  expect(await table.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expectNoSideScroll(page);
});

test('compra contestada: aparece na fila de atenção e a retirada pede confirmação', async ({ page }) => {
  await openPanel(page, 'Precisa de atenção', {
    paymentDispute: { kind: 'CHARGEBACK_REQUESTED', since: '2026-12-26T12:00:00.000Z' },
  });
  const group = page.getByRole('region', { name: 'Contestação ou estorno parcial' });
  await expect(group.getByText('Compra contestada no cartão')).toBeVisible();
  await expectNoSideScroll(page);

  await page.getByRole('link', { name: 'Retirada' }).click();
  await page.getByLabel('Protocolo, nome ou CPF').fill('maria helena');
  await page.getByRole('button', { name: 'Marcar como entregue' }).click();
  await expect(page.getByText(/Entregue em/)).toHaveCount(0);
  await expectNoSideScroll(page);

  await page.getByRole('button', { name: 'Não entregar agora' }).click();
  await page.getByRole('button', { name: 'Marcar como entregue' }).click();
  await page.getByRole('button', { name: 'Entregar mesmo assim' }).click();
  await expect(page.getByText(/Entregue em .* por Ana/)).toBeVisible();
});

test('pedido sem pagamento confirmado não pode ser entregue', async ({ page }) => {
  await openPanel(page);
  await page.getByLabel('Protocolo, nome ou CPF').fill('NI-2027-C3D4');
  await expect(page.getByText(/Não entregar/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Marcar como entregue' })).toHaveCount(0);
});

test('lê o QR do comprovante pela câmera e desliga a câmera', async ({ page }) => {
  const { modules } = QRCode.create('NI-2027-A1B2', {});
  await page.addInitScript(
    ({ size, cells }) => {
      navigator.mediaDevices.getUserMedia = async () => {
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 480;
        const context = canvas.getContext('2d')!;
        const scale = 10;
        const draw = (): void => {
          context.fillStyle = '#fff';
          context.fillRect(0, 0, 640, 480);
          context.fillStyle = '#000';
          cells.forEach((dark, index) => {
            if (!dark) return;
            context.fillRect(
              150 + (index % size) * scale,
              90 + Math.floor(index / size) * scale,
              scale,
              scale,
            );
          });
        };
        draw();
        setInterval(draw, 50);
        const stream = canvas.captureStream(20);
        (window as unknown as { cameraTrack: MediaStreamTrack }).cameraTrack =
          stream.getVideoTracks()[0];
        return stream;
      };
    },
    { size: modules.size, cells: Array.from(modules.data) },
  );

  await openPanel(page);
  await page.getByRole('button', { name: 'Ler QR do comprovante' }).click();
  await expect(page.getByLabel('Protocolo, nome ou CPF')).toHaveValue('NI-2027-A1B2');
  await expect(page.getByRole('heading', { name: 'Maria Helena Santos' })).toBeVisible();
  const cameraState = await page.evaluate(
    () => (window as unknown as { cameraTrack: MediaStreamTrack }).cameraTrack.readyState,
  );
  expect(cameraState).toBe('ended');
});

test('fila de atenção: resolve o estoque e chama quem não pagou', async ({ page }) => {
  await openPanel(page, 'Precisa de atenção');
  const stock = page.getByRole('region', { name: 'Pagos para conferir' });
  await expect(stock.getByText('Pago sem estoque')).toBeVisible();

  const pending = page.getByRole('region', { name: 'Pendentes há mais de 30 minutos' });
  const link = pending.getByRole('link', { name: 'Chamar no WhatsApp' });
  await expect(link).toHaveAttribute('href', /^https:\/\/wa\.me\/5527991112222\?text=Ol/);
  await expectNoSideScroll(page);

  await stock.getByRole('button', { name: 'Já resolvi' }).click();
  await expect(stock).toHaveCount(0);
});

test('lista de produção aparece na tela, na impressão e no CSV', async ({ page }) => {
  await openPanel(page, 'Produção');
  const heading = page.getByRole('heading', { name: /ALA 03 Migrantes da Esperança: 2/ });
  await expect(heading).toBeVisible();
  await expect(page.getByText('Mariana Costa')).toBeVisible();
  await expect(page.getByText('Carlos Eduardo')).toHaveCount(0);
  await expectNoSideScroll(page);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Baixar CSV' }).click();
  expect((await download).suggestedFilename()).toMatch(/^novo-imperio-producao-.*\.csv$/);

  await page.emulateMedia({ media: 'print' });
  await expect(heading).toBeVisible();
  await expect(page.getByRole('button', { name: 'Imprimir' })).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Seções do painel' })).toBeHidden();
});

test('ajusta o estoque com motivo obrigatório', async ({ page }) => {
  await openPanel(page, 'Estoque');
  await page.getByLabel('Tamanho', { exact: true }).selectOption('G');
  await page.getByLabel('Somar ou retirar').fill('5');
  await page.getByRole('button', { name: 'Ajustar estoque' }).click();
  await expect(page.getByRole('alert')).toContainText('motivo');

  await page.getByLabel('Motivo').fill('Chegaram do ateliê');
  await page.getByRole('button', { name: 'Ajustar estoque' }).click();
  await expect(page.getByText('Estoque de Olodum, tamanho G, ajustado em +5.')).toBeVisible();
  await expect(page.getByRole('row', { name: 'G 5 0' })).toBeVisible();
  await expectNoSideScroll(page);
});

test('funil mostra cada etapa e a proporção de visitas', async ({ page }) => {
  await openPanel(page, 'Funil');
  await expect(page.getByRole('listitem').filter({ hasText: 'Abriu o site' })).toContainText('200');
  await expect(page.getByRole('listitem').filter({ hasText: 'Pagou' })).toContainText('20 · 10%');
  await expectNoSideScroll(page);
});

test('câmera negada orienta a digitar o protocolo', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error('negado'));
  });
  await openPanel(page);
  await page.getByRole('button', { name: 'Ler QR do comprovante' }).click();
  await expect(page.getByRole('alert')).toContainText('digite o protocolo');
});

test('visitas: calendário do mês abre a lista do dia, com WhatsApp', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T18:00:00.000Z'));
  await openPanel(page, 'Visitas');
  await expect(page.getByRole('heading', { name: 'Dezembro de 2026' })).toBeVisible();
  await expect(page.getByText('3 visitas pedidas neste mês')).toBeVisible();
  await expectNoSideScroll(page);

  const day = page.getByRole('button', { name: '30 de dezembro: 2 visitas' });
  await day.click();
  const dialog = page.getByRole('dialog', { name: 'Quarta-feira, 30 de dezembro' });
  await expect(dialog.getByRole('listitem')).toHaveText([/18h00.*Carlos/, /20h30.*Maria/]);
  await expect(dialog.getByRole('link', { name: 'Chamar Maria no WhatsApp' })).toHaveAttribute(
    'href',
    /^https:\/\/wa\.me\/5527999990000\?text=/,
  );
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(day).toBeFocused();

  await page.getByRole('button', { name: 'Próximo mês' }).click();
  await expect(page.getByRole('heading', { name: 'Janeiro de 2027' })).toBeVisible();
  await expect(page.getByText('Nenhuma visita pedida neste mês')).toBeVisible();
});
