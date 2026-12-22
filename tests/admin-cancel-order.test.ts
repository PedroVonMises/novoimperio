import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import cancelOrderHandler from '../api/admin/cancel-order.js';
import adminOrdersHandler from '../api/admin/orders.js';
import {
  createAdminSession,
  encryptCpfForStorage,
  resetAdminAuthStateForTests,
} from '../api/_lib/adminAuth.js';
import type { AdminOrdersResponseDto } from '../api/_lib/adminOrders.js';
import type { ServerlessRes } from '../api/_lib/http.js';
import {
  confirmReservation,
  getAllStock,
  initializeInventoryFromCatalog,
  reserveStock,
  resetInventoryStoreForTests,
} from '../api/_lib/inventoryStore.js';
import { resetKpiStoreForTests } from '../api/_lib/kpiStore.js';
import {
  getOrderRecord,
  resetOrderStoreForTests,
  saveOrderRecord,
  type OrderRecord,
} from '../api/_lib/orderStore.js';
import { resetMemoryRateLimits } from '../api/_lib/rateLimit.js';

interface MockResponse extends ServerlessRes {
  statusCode: number;
  headers: Record<string, string | string[]>;
  body: unknown;
}

function createMockRes(): MockResponse {
  const res: MockResponse = {
    statusCode: 200,
    headers: {},
    body: undefined,
    setHeader(name: string, value: string | string[]) {
      this.headers[name.toLowerCase()] = value;
    },
    getHeader(name: string) {
      return this.headers[name.toLowerCase()];
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
    },
  };
  return res;
}

const ADMIN_KEY = 'NovoImperioAdminKey_2027_StrongSecret!';

const SAME_ORIGIN_HEADERS = {
  host: 'novoimperio.org',
  origin: 'https://novoimperio.org',
  referer: 'https://novoimperio.org/admin/',
  'sec-fetch-site': 'same-origin',
  'x-forwarded-proto': 'https',
};

const VALID_PII_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

function makeOrder(overrides: Partial<OrderRecord> & { orderId: string; protocol: string }): OrderRecord {
  const now = overrides.createdAt ?? '2026-12-15T15:00:00.000Z';
  return {
    orderId: overrides.orderId,
    protocol: overrides.protocol,
    statusToken: overrides.statusToken ?? `secret_status_token_${overrides.orderId}`,
    provider: overrides.provider ?? 'quadra',
    providerChargeId: overrides.providerChargeId ?? `charge_${overrides.orderId}`,
    method: overrides.method ?? 'CASH',
    status: overrides.status ?? 'PENDING',
    amountBrl: overrides.amountBrl ?? 200,
    subtotalBrl: overrides.subtotalBrl ?? overrides.amountBrl ?? 200,
    discountBrl: overrides.discountBrl ?? 0,
    items: overrides.items ?? [
      {
        alaId: 'migrantes-da-esperanca',
        code: 'ALA 03',
        title: 'Migrantes da Esperança',
        size: 'G',
        quantity: 1,
        unitPriceBrl: 200,
        subtotalBrl: 200,
      },
    ],
    buyer: overrides.buyer ?? {
      name: 'Maria Helena',
      cpf: encryptCpfForStorage('52998224725'),
      whatsapp: '27998887766',
    },
    description: overrides.description ?? '1x ALA 03 Migrantes da Esperança [G]',
    reservationId: overrides.reservationId,
    paidAt: overrides.paidAt,
    createdAt: now,
    updatedAt: overrides.updatedAt ?? now,
  };
}

function sessionHeaders(token: string): Record<string, string> {
  return { ...SAME_ORIGIN_HEADERS, cookie: `ni_admin_session=${token}` };
}

describe('admin cancel-order endpoint and analytics exclusion', () => {
  const originalEnv = { ...process.env };

  beforeEach(async () => {
    process.env = { ...originalEnv };
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    delete process.env.VERCEL_ENV;
    process.env.NODE_ENV = 'test';
    process.env.ADMIN_API_KEY = ADMIN_KEY;
    process.env.ORDER_PII_ENCRYPTION_KEY = VALID_PII_KEY;

    resetAdminAuthStateForTests();
    resetOrderStoreForTests();
    resetKpiStoreForTests();
    resetMemoryRateLimits();
    resetInventoryStoreForTests();
    await initializeInventoryFromCatalog();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('cancels an unpaid order, excludes it from every analytical aggregate and lists it separately', async () => {
    await saveOrderRecord(
      makeOrder({
        orderId: 'ORD-PAID',
        protocol: 'NI-2027-PAID',
        provider: 'asaas',
        method: 'PIX',
        status: 'PAID',
        amountBrl: 200,
        paidAt: '2026-12-15T15:05:00.000Z',
        createdAt: '2026-12-15T15:00:00.000Z',
      }),
    );
    await saveOrderRecord(
      makeOrder({
        orderId: 'ORD-PEND',
        protocol: 'NI-2027-PEND',
        provider: 'quadra',
        method: 'CASH',
        status: 'PENDING',
        amountBrl: 150,
        createdAt: '2026-12-15T16:00:00.000Z',
      }),
    );
    await saveOrderRecord(
      makeOrder({
        orderId: 'ORD-ALREADY',
        protocol: 'NI-2027-CANC',
        provider: 'quadra',
        method: 'CASH',
        status: 'CANCELLED',
        amountBrl: 100,
        createdAt: '2026-12-15T17:00:00.000Z',
      }),
    );

    const { token } = createAdminSession('Diretoria');
    const res = createMockRes();
    await cancelOrderHandler(
      {
        method: 'POST',
        headers: sessionHeaders(token),
        body: { orderId: 'ORD-PEND' },
      },
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      orderId: 'ORD-PEND',
      protocol: 'NI-2027-PEND',
      status: 'CANCELLED',
      alreadyCancelled: false,
    });

    const persisted = await getOrderRecord('ORD-PEND');
    expect(persisted?.status).toBe('CANCELLED');

    const reportRes = createMockRes();
    await adminOrdersHandler(
      {
        method: 'GET',
        headers: sessionHeaders(token),
      },
      reportRes,
    );
    expect(reportRes.statusCode).toBe(200);
    const report = reportRes.body as AdminOrdersResponseDto;

    // Active list keeps only the paid order; cancelled transactions live in their own list.
    expect(report.orders.map((order) => order.orderId)).toEqual(['ORD-PAID']);
    expect(report.cancelledOrders.map((order) => order.orderId).sort()).toEqual([
      'ORD-ALREADY',
      'ORD-PEND',
    ]);

    // Summary: cancelled orders are counted separately and never enter revenue/active KPIs.
    expect(report.summary.totalOrders).toBe(3);
    expect(report.summary.filteredOrders).toBe(1);
    expect(report.summary.cancelledFilteredOrders).toBe(2);
    expect(report.summary.activeOrders).toBe(1);
    expect(report.summary.paidOrders).toBe(1);
    expect(report.summary.pendingOrders).toBe(0);
    expect(report.summary.cancelledOrders).toBe(2);
    expect(report.summary.cancelledAmountBrl).toBe(250);
    expect(report.summary.confirmedRevenueBrl).toBe(200);
    expect(report.summary.pendingRevenueBrl).toBe(0);
    expect(report.summary.totalCostumesActive).toBe(1);
    expect(report.summary.averageTicketBrl).toBe(200);
    expect(report.summary.conversionPaidRate).toBe(100);

    // byStatus includes CANCELLED so "Por Status do Pedido" reflects all statuses,
    // while active vs cancelled lists and financial KPIs remain strictly separated.
    expect(report.byStatus.map((item) => item.status)).toEqual([
      'PAID',
      'RESERVED',
      'PENDING',
      'OVERDUE',
      'CANCELLED',
    ]);
    const paidBucket = report.byStatus.find((item) => item.status === 'PAID');
    expect(paidBucket?.orderCount).toBe(1);
    expect(paidBucket?.sharePercent).toBe(33.3);
    const cancelledBucket = report.byStatus.find((item) => item.status === 'CANCELLED');
    expect(cancelledBucket?.orderCount).toBe(2);
    expect(cancelledBucket?.costumeCount).toBe(2);
    expect(cancelledBucket?.amountBrl).toBe(250);
    expect(cancelledBucket?.sharePercent).toBe(66.7);

    // Payment-method breakdown ignores cancelled transactions entirely.
    const methodTotalOrders = report.byPaymentMethod.reduce((sum, item) => sum + item.orderCount, 0);
    expect(methodTotalOrders).toBe(1);
    const pixBucket = report.byPaymentMethod.find((item) => item.method === 'PIX');
    expect(pixBucket?.orderCount).toBe(1);
    expect(pixBucket?.totalRevenueBrl).toBe(200);

    // Daily sales ignore cancelled transactions.
    expect(report.dailySales).toHaveLength(1);
    expect(report.dailySales[0]?.orderCount).toBe(1);
    expect(report.dailySales[0]?.pendingRevenueBrl).toBe(0);
    expect(report.dailySales[0]?.confirmedRevenueBrl).toBe(200);

    // Stock/ala aggregates ignore cancelled transactions too.
    const ala = report.byAla.find((item) => item.alaId === 'migrantes-da-esperanca');
    expect(ala?.pendingUnits).toBe(0);
    expect(ala?.paidUnits).toBe(1);
  });

  it('rejects cancelling a PAID order with 409 and keeps it PAID', async () => {
    await saveOrderRecord(
      makeOrder({
        orderId: 'ORD-PAID-2',
        protocol: 'NI-2027-PAID2',
        provider: 'asaas',
        method: 'PIX',
        status: 'PAID',
        amountBrl: 380,
        paidAt: '2026-12-15T15:05:00.000Z',
      }),
    );

    const { token } = createAdminSession('Diretoria');
    const res = createMockRes();
    await cancelOrderHandler(
      { method: 'POST', headers: sessionHeaders(token), body: { orderId: 'ORD-PAID-2' } },
      res,
    );

    expect(res.statusCode).toBe(409);
    expect((res.body as { error: string }).error).toMatch(/pagamento confirmado/i);
    expect((await getOrderRecord('ORD-PAID-2'))?.status).toBe('PAID');
  });

  it('is idempotent for an already cancelled order', async () => {
    await saveOrderRecord(
      makeOrder({
        orderId: 'ORD-CANC-2',
        protocol: 'NI-2027-CANC2',
        status: 'CANCELLED',
        amountBrl: 100,
      }),
    );

    const { token } = createAdminSession('Diretoria');
    const res = createMockRes();
    await cancelOrderHandler(
      { method: 'POST', headers: sessionHeaders(token), body: { orderId: 'ORD-CANC-2' } },
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ orderId: 'ORD-CANC-2', status: 'CANCELLED', alreadyCancelled: true });
  });

  it('releases the inventory reservation so the costume returns to available stock', async () => {
    const reservation = await reserveStock([{ alaId: 'migrantes-da-esperanca', size: 'G', quantity: 2 }]);
    expect(reservation.ok).toBe(true);
    expect(reservation.reservationId).toBeTruthy();

    const reservedAfterReserve = (await getAllStock()).find(
      (item) => item.alaId === 'migrantes-da-esperanca' && item.size === 'G',
    );
    expect(reservedAfterReserve?.reserved).toBeGreaterThanOrEqual(2);

    await saveOrderRecord(
      makeOrder({
        orderId: 'ORD-RES',
        protocol: 'NI-2027-RES',
        provider: 'quadra',
        method: 'CASH',
        status: 'RESERVED',
        amountBrl: 400,
        reservationId: reservation.reservationId,
        items: [
          {
            alaId: 'migrantes-da-esperanca',
            code: 'ALA 03',
            title: 'Migrantes da Esperança',
            size: 'G',
            quantity: 2,
            unitPriceBrl: 200,
            subtotalBrl: 400,
          },
        ],
      }),
    );

    const { token } = createAdminSession('Diretoria');
    const res = createMockRes();
    await cancelOrderHandler(
      { method: 'POST', headers: sessionHeaders(token), body: { orderId: 'ORD-RES' } },
      res,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ status: 'CANCELLED', reservationReleased: true });

    const stockAfterCancel = (await getAllStock()).find(
      (item) => item.alaId === 'migrantes-da-esperanca' && item.size === 'G',
    );
    expect(stockAfterCancel?.reserved).toBe(0);
  });

  it('restocks a confirmed reservation when the order is cancelled', async () => {
    const findG = async () =>
      (await getAllStock()).find(
        (item) => item.alaId === 'migrantes-da-esperanca' && item.size === 'G',
      );
    const before = (await findG())!.quantity;
    const reservation = await reserveStock([
      { alaId: 'migrantes-da-esperanca', size: 'G', quantity: 2 },
    ]);
    await confirmReservation(reservation.reservationId!);
    expect((await findG())!.quantity).toBe(before - 2);

    await saveOrderRecord(
      makeOrder({
        orderId: 'ORD-CONF',
        protocol: 'NI-2027-CONF',
        status: 'PENDING',
        reservationId: reservation.reservationId,
      }),
    );

    const { token } = createAdminSession('Diretoria');
    const res = createMockRes();
    await cancelOrderHandler(
      { method: 'POST', headers: sessionHeaders(token), body: { orderId: 'ORD-CONF' } },
      res,
    );

    expect(res.body).toMatchObject({ status: 'CANCELLED', reservationReleased: true });
    expect((await findG())!.quantity).toBe(before);
  });

  it('enforces method, session, CSRF same-origin and input validation', async () => {
    const { token } = createAdminSession('Diretoria');

    const getRes = createMockRes();
    await cancelOrderHandler({ method: 'GET', headers: sessionHeaders(token) }, getRes);
    expect(getRes.statusCode).toBe(405);

    const noSession = createMockRes();
    await cancelOrderHandler(
      { method: 'POST', headers: SAME_ORIGIN_HEADERS, body: { orderId: 'X' } },
      noSession,
    );
    expect(noSession.statusCode).toBe(401);

    const crossSite = createMockRes();
    await cancelOrderHandler(
      {
        method: 'POST',
        headers: {
          ...sessionHeaders(token),
          'sec-fetch-site': 'cross-site',
          origin: 'https://evil.example',
        },
        body: { orderId: 'X' },
      },
      crossSite,
    );
    expect(crossSite.statusCode).toBe(403);

    const missingId = createMockRes();
    await cancelOrderHandler(
      { method: 'POST', headers: sessionHeaders(token), body: { orderId: '' } },
      missingId,
    );
    expect(missingId.statusCode).toBe(400);

    const notFound = createMockRes();
    await cancelOrderHandler(
      { method: 'POST', headers: sessionHeaders(token), body: { orderId: 'NOPE' } },
      notFound,
    );
    expect(notFound.statusCode).toBe(404);
  });
});
