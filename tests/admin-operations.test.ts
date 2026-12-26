import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import authHandler from '../api/admin/auth.js';
import operationsHandler from '../api/admin/operations.js';
import { createAdminSession, resetAdminAuthStateForTests } from '../api/_lib/adminAuth.js';
import { listAudit, recordAudit, resetAuditLogForTests } from '../api/_lib/auditLog.js';
import {
  checkStock,
  confirmReservation,
  reserveStock,
  resetInventoryStoreForTests,
  setStockQuantity,
} from '../api/_lib/inventoryStore.js';
import { returnOrderStock, settlePaidOrderStock } from '../api/_lib/orderStock.js';
import {
  getOrderRecord,
  patchOrderRecord,
  resetOrderStoreForTests,
  saveOrderRecord,
  updateOrderStatus,
  type OrderRecord,
} from '../api/_lib/orderStore.js';
import { resetMemoryRateLimits } from '../api/_lib/rateLimit.js';
import { createFakeRedis } from './helpers/fakeRedis';

const ADMIN_KEY = 'ChaveAdministrativaDeTeste_2027!';
const ORIGIN = {
  host: 'novoimperio.org',
  origin: 'https://novoimperio.org',
  'sec-fetch-site': 'same-origin',
  'x-forwarded-proto': 'https',
};
const originalEnv = { ...process.env };

function mockRes() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    setHeader() {},
    getHeader() {
      return undefined;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
    },
  };
}

function order(overrides: Partial<OrderRecord> = {}): OrderRecord {
  return {
    orderId: 'ORD-1',
    protocol: 'NI2027-1',
    statusToken: 'segredo_do_pedido',
    provider: 'asaas',
    providerChargeId: 'pay_1',
    method: 'PIX',
    status: 'PAID',
    amountBrl: 400,
    items: [
      {
        alaId: 'olodum',
        code: 'ALA 04',
        title: 'Olodum',
        size: 'M',
        quantity: 2,
        unitPriceBrl: 200,
        subtotalBrl: 400,
      },
    ],
    buyer: { name: 'Pessoa Compradora', cpf: '52998224725' },
    description: '2x Olodum [M]',
    createdAt: '2026-12-20T12:00:00.000Z',
    updatedAt: '2026-12-20T12:00:00.000Z',
    ...overrides,
  };
}

async function call(
  body: Record<string, unknown> | null,
  options: { operator?: string; headers?: Record<string, string>; view?: string } = {},
) {
  const res = mockRes();
  const cookie = `ni_admin_session=${createAdminSession(options.operator ?? 'Ana').token}`;
  await operationsHandler(
    {
      method: body ? 'POST' : 'GET',
      headers: options.headers ?? { ...ORIGIN, cookie },
      body: body ?? undefined,
      query: options.view ? { view: options.view } : {},
    },
    res,
  );
  return res;
}

beforeEach(() => {
  process.env = { ...originalEnv };
  for (const name of [
    'UPSTASH_REDIS_REST_URL',
    'UPSTASH_REDIS_REST_TOKEN',
    'KV_REST_API_URL',
    'KV_REST_API_TOKEN',
    'VERCEL_ENV',
    'ADMIN_ALLOWED_OPERATORS',
  ]) {
    delete process.env[name];
  }
  process.env.NODE_ENV = 'test';
  process.env.ADMIN_API_KEY = ADMIN_KEY;
  resetAdminAuthStateForTests();
  resetAuditLogForTests();
  resetInventoryStoreForTests();
  resetOrderStoreForTests();
  resetMemoryRateLimits();
});

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
});

describe('POST /api/admin/operations: retirada', () => {
  it('entrega uma vez só e informa quem entregou', async () => {
    await saveOrderRecord(order());

    const first = await call({ action: 'deliver', orderId: 'ORD-1' });
    expect(first.statusCode).toBe(200);
    expect(first.body).toMatchObject({ order: { deliveredBy: 'Ana' } });
    expect(JSON.stringify(first.body)).not.toContain('segredo_do_pedido');

    const second = await call({ action: 'deliver', orderId: 'ORD-1' }, { operator: 'Beto' });
    expect(second.statusCode).toBe(409);
    expect(second.body).toMatchObject({ error: expect.stringContaining('Ana') });

    expect((await call({ action: 'undo_delivery', orderId: 'ORD-1' })).statusCode).toBe(200);
    expect((await getOrderRecord('ORD-1'))?.deliveredAt).toBeUndefined();
  });

  it('pagamento contestado só é entregue com confirmação, e isso fica no histórico', async () => {
    await saveOrderRecord(
      order({ paymentDispute: { kind: 'CHARGEBACK_REQUESTED', since: '2026-12-26T12:00:00.000Z' } }),
    );
    const refused = await call({ action: 'deliver', orderId: 'ORD-1' });
    expect(refused.statusCode).toBe(409);
    expect((await getOrderRecord('ORD-1'))?.deliveredAt).toBeUndefined();

    expect((await call({ action: 'deliver_disputed', orderId: 'ORD-1' })).statusCode).toBe(200);
    expect((await listAudit())[0].detail).toContain('contestado');
  });

  it('resolver a contestação libera a entrega e tira o aviso do painel', async () => {
    await saveOrderRecord(
      order({ paymentDispute: { kind: 'PARTIAL_REFUND', since: '2026-12-26T12:00:00.000Z' } }),
    );
    const resolved = await call({ action: 'resolve_dispute', orderId: 'ORD-1' });
    expect((resolved.body as { order: object }).order).not.toHaveProperty('paymentDispute');
    expect((await call({ action: 'deliver', orderId: 'ORD-1' })).statusCode).toBe(200);
  });

  it('dois aparelhos ao mesmo tempo: só um entrega', async () => {
    await saveOrderRecord(order());
    const codes = await Promise.all(
      ['Ana', 'Beto'].map((operator) => call({ action: 'deliver', orderId: 'ORD-1' }, { operator })),
    );
    expect(codes.map((res) => res.statusCode).sort()).toEqual([200, 409]);
  });

  it.each(['PENDING', 'OVERDUE', 'CANCELLED'] as const)('não entrega pedido %s', async (status) => {
    await saveOrderRecord(order({ status }));
    expect((await call({ action: 'deliver', orderId: 'ORD-1' })).statusCode).toBe(409);
  });

  it('recusa sessão ausente, outra origem, ação e pedido desconhecidos', async () => {
    await saveOrderRecord(order());
    const deliver = { action: 'deliver', orderId: 'ORD-1' };
    expect((await call(deliver, { headers: ORIGIN })).statusCode).toBe(401);
    const cookie = `ni_admin_session=${createAdminSession('Ana').token}`;
    const foreign = { ...ORIGIN, origin: 'https://outro.site', 'sec-fetch-site': 'cross-site', cookie };
    expect((await call(deliver, { headers: foreign })).statusCode).toBe(403);
    expect((await call({ action: 'apagar', orderId: 'ORD-1' })).statusCode).toBe(400);
    expect((await call({ action: 'deliver' })).statusCode).toBe(400);
    expect((await call({ action: 'deliver', orderId: 'X' })).statusCode).toBe(404);
    expect((await getOrderRecord('ORD-1'))?.deliveredAt).toBeUndefined();
  });

  it('estorno de pedido entregue não devolve a fantasia ao estoque', async () => {
    await setStockQuantity('olodum', 'M', 2);
    const { reservationId } = await reserveStock([{ alaId: 'olodum', size: 'M', quantity: 2 }]);
    await confirmReservation(reservationId!);
    await saveOrderRecord(order({ reservationId }));
    await call({ action: 'deliver', orderId: 'ORD-1' });

    await returnOrderStock((await getOrderRecord('ORD-1'))!);
    expect((await checkStock('olodum', 'M', 1)).available).toBe(0);

    await patchOrderRecord('ORD-1', { status: 'CANCELLED' });
    await call({ action: 'undo_delivery', orderId: 'ORD-1' });
    expect((await checkStock('olodum', 'M', 1)).available).toBe(2);
  });
});

describe('POST /api/admin/operations: estoque de pedido pago', () => {
  async function paidWithoutStock(): Promise<OrderRecord> {
    await setStockQuantity('olodum', 'M', 2);
    const { reservationId } = await reserveStock([{ alaId: 'olodum', size: 'M', quantity: 2 }]);
    await setStockQuantity('olodum', 'M', 0);
    await saveOrderRecord(order({ reservationId }));
    await settlePaidOrderStock((await getOrderRecord('ORD-1'))!);
    const saved = (await getOrderRecord('ORD-1'))!;
    expect(saved.stockIssue).toBe('SHORTAGE');
    return saved;
  }

  it('repete a baixa depois de repor as unidades', async () => {
    await paidWithoutStock();
    expect((await call({ action: 'retry_stock', orderId: 'ORD-1' })).statusCode).toBe(409);

    await setStockQuantity('olodum', 'M', 3);
    expect((await call({ action: 'retry_stock', orderId: 'ORD-1' })).statusCode).toBe(200);
    expect((await getOrderRecord('ORD-1'))?.stockIssue).toBeUndefined();
    expect((await checkStock('olodum', 'M', 1)).available).toBe(1);
    expect((await listAudit()).map((entry) => entry.action)).toEqual(['STOCK_SETTLED']);
  });

  it('pedido resolvido não volta a ser marcado por um novo aviso de pagamento', async () => {
    await paidWithoutStock();
    await patchOrderRecord('ORD-1', { paidAfterCancel: true });
    expect((await call({ action: 'resolve_stock', orderId: 'ORD-1' })).statusCode).toBe(200);

    await settlePaidOrderStock((await getOrderRecord('ORD-1'))!);
    const resolved = await getOrderRecord('ORD-1');
    expect(resolved?.stockIssue).toBeUndefined();
    expect(resolved?.paidAfterCancel).toBeUndefined();

    // Estornado e pago de novo é outra história: volta a valer a conferência.
    await updateOrderStatus({ orderId: 'ORD-1' }, 'CANCELLED');
    expect((await getOrderRecord('ORD-1'))?.stockResolvedAt).toBeUndefined();
  });
});

describe('histórico', () => {
  it('registra login e entrega, do mais recente ao mais antigo, sem dados de quem comprou', async () => {
    await saveOrderRecord(order());
    await authHandler(
      { method: 'POST', headers: ORIGIN, body: { accessKey: ADMIN_KEY, operator: 'Ana' } },
      mockRes(),
    );
    await call({ action: 'deliver', orderId: 'ORD-1' });

    const res = await call(null, { view: 'history' });
    const { entries } = res.body as { entries: Array<Record<string, unknown>> };
    expect(entries.map((entry) => entry.action)).toEqual(['ORDER_DELIVERED', 'LOGIN']);
    expect(entries[0]).toMatchObject({ operator: 'Ana', protocol: 'NI2027-1', detail: '2 fantasias' });
    expect(JSON.stringify(entries)).not.toMatch(/Compradora|52998224725/);
  });

  it('no Redis, guarda no máximo 1000 ações e acusa falha de leitura', async () => {
    const redis = createFakeRedis();
    process.env.UPSTASH_REDIS_REST_URL = 'https://fake-redis.local';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token';
    vi.stubGlobal('fetch', redis.fetch);
    redis.lists.set('ni:admin:audit', Array.from({ length: 1000 }, () => '{}'));

    await recordAudit({ operator: 'Ana', action: 'LOGIN' });
    expect(redis.lists.get('ni:admin:audit')).toHaveLength(1000);
    expect((await listAudit(1))[0]).toMatchObject({ operator: 'Ana', action: 'LOGIN' });

    redis.failWhen(([name]) => name === 'LRANGE');
    await expect(listAudit()).rejects.toThrow(/histórico/);
  });
});
