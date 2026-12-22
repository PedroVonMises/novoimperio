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

async function openPanel(page: Page): Promise<void> {
  const report = structuredClone(MOCK_ORDERS_REPORT);
  const entries: HistoryEntry[] = [];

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
      await route.fulfill({ json: { entries } });
    } else {
      const body = request.postDataJSON() as { action: string; orderId: string };
      const order = report.orders.find((item) => item.orderId === body.orderId)!;
      const at = '2026-12-22T15:00:00.000Z';
      const deliver = body.action === 'deliver';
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
  await page.getByRole('button', { name: 'Retirada', exact: true }).click();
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

  await page.getByRole('button', { name: 'Histórico', exact: true }).click();
  await expect(page.getByRole('cell', { name: /Entregou o pedido NI-2027-A1B2/ })).toBeVisible();
  await expect(page.getByRole('cell', { name: /Desfez a entrega NI-2027-A1B2/ })).toBeVisible();
  const table = page.getByRole('region', { name: 'Tabela do histórico' });
  expect(await table.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expectNoSideScroll(page);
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

test('câmera negada orienta a digitar o protocolo', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new Error('negado'));
  });
  await openPanel(page);
  await page.getByRole('button', { name: 'Ler QR do comprovante' }).click();
  await expect(page.getByRole('alert')).toContainText('digite o protocolo');
});
