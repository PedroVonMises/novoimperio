import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import operationsHandler from '../api/admin/operations.js';
import { createAdminSession, resetAdminAuthStateForTests } from '../api/_lib/adminAuth.js';
import { listAudit } from '../api/_lib/auditLog.js';
import {
  adjustStockQuantity,
  checkStock,
  confirmReservation,
  reserveStock,
} from '../api/_lib/inventoryStore.js';
import type { KpiEvent } from '../api/_lib/kpiStore.js';
import {
  listOrderRecords,
  resetOrderStoreForTests,
  saveOrderRecord,
  type OrderRecord,
} from '../api/_lib/orderStore.js';
import { resetMemoryRateLimits } from '../api/_lib/rateLimit.js';
import { computeSalesFunnel, getSalesFunnel } from '../api/_lib/salesFunnel.js';
import { adjustStock, listStock } from '../api/_lib/stockOps.js';
import { createFakeRedis, type FakeRedis } from './helpers/fakeRedis';

const originalEnv = { ...process.env };
let redis: FakeRedis;

function order(id: string, quantity = 1): OrderRecord {
  return {
    orderId: id,
    protocol: `P-${id}`,
    statusToken: 't',
    provider: 'asaas',
    providerChargeId: `pay_${id}`,
    method: 'PIX',
    status: 'PAID',
    amountBrl: 200 * quantity,
    items: [
      {
        alaId: 'olodum',
        code: 'ALA',
        title: 'Olodum',
        size: 'M',
        quantity,
        unitPriceBrl: 200,
        subtotalBrl: 200 * quantity,
      },
    ],
    description: '',
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-01T12:00:00.000Z',
  };
}

async function olodumM(): Promise<{ available: number; held: number }> {
  const ala = (await listStock()).find((entry) => entry.alaId === 'olodum')!;
  return ala.sizes.find((entry) => entry.size === 'M')!;
}

beforeEach(() => {
  process.env = { ...originalEnv, NODE_ENV: 'test' };
  process.env.UPSTASH_REDIS_REST_URL = 'https://fake-redis.local';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'token';
  redis = createFakeRedis();
  vi.stubGlobal('fetch', redis.fetch);
  resetOrderStoreForTests();
});

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
});

describe('ajuste de estoque', () => {
  it('soma acima da cota do catálogo e o site passa a vender as novas unidades', async () => {
    // Cota de 10, toda vendida.
    const { reservationId } = await reserveStock([{ alaId: 'olodum', size: 'M', quantity: 10 }]);
    await confirmReservation(reservationId!);
    await saveOrderRecord({ ...order('A', 10), reservationId });
    expect(await olodumM()).toMatchObject({ available: 0 });

    const input = { alaId: 'olodum', size: 'M', delta: 5, reason: 'Chegaram do ateliê' };
    expect(await adjustStock(input, 'Ana')).toEqual({ ok: true });

    expect(await olodumM()).toMatchObject({ available: 5, held: 0 });
    expect((await checkStock('olodum', 'M', 1)).available).toBe(5);
    expect((await listAudit())[0]).toMatchObject({
      operator: 'Ana',
      action: 'STOCK_ADJUSTED',
      detail: expect.stringMatching(/Olodum, M: \+5\. Chegaram do ateliê$/),
    });
  });

  it('não retira o que está guardado para quem está pagando', async () => {
    await reserveStock([{ alaId: 'olodum', size: 'M', quantity: 4 }]);
    expect((await adjustStockQuantity('olodum', 'M', -7)).ok).toBe(false);
    expect(await adjustStockQuantity('olodum', 'M', -6)).toMatchObject({ ok: true, quantity: 4 });
    expect(await olodumM()).toEqual({ size: 'M', available: 0, held: 4 });
  });

  it.each([
    [{ alaId: 'olodum', size: 'M', delta: 0, reason: 'motivo' }, 400],
    [{ alaId: 'olodum', size: 'M', delta: 1.5, reason: 'motivo' }, 400],
    [{ alaId: 'olodum', size: 'M', delta: '5', reason: 'motivo' }, 400],
    [{ alaId: 'olodum', size: 'M', delta: 501, reason: 'motivo' }, 400],
    [{ alaId: 'olodum', size: 'M', delta: 5, reason: ' ' }, 400],
    [{ alaId: 'olodum', size: 'PP', delta: 5, reason: 'motivo' }, 409],
    [{ alaId: 'toString', size: 'M', delta: 5, reason: 'motivo' }, 409],
  ])('recusa %o', async (input, status) => {
    expect(await adjustStock(input, 'Ana')).toMatchObject({ ok: false, status });
    expect(await listAudit()).toEqual([]);
  });

  it('avisa a falha do Redis em vez de confirmar o ajuste', async () => {
    redis.failWhen(([name]) => name === 'EVAL');
    await expect(adjustStockQuantity('olodum', 'M', 5)).rejects.toThrow(/ajustar/);
  });
});

describe('leitura de pedidos pelo índice', () => {
  const scans = (): number => redis.commands.filter((name) => name === 'SCAN').length;

  it('inclui pedidos antigos uma vez e depois não varre mais', async () => {
    redis.kv.set('ni:order:ANTIGO', JSON.stringify(order('ANTIGO')));
    await saveOrderRecord(order('NOVO'));

    const first = await listOrderRecords();
    expect(first.orders.map((entry) => entry.orderId).sort()).toEqual(['ANTIGO', 'NOVO']);
    expect(first.complete).toBe(true);
    const scansAfterFirst = scans();

    const second = await listOrderRecords();
    expect(second.orders).toHaveLength(2);
    expect(scans()).toBe(scansAfterFirst);
  });

  it('continua a varredura de onde parou quando há chaves demais', async () => {
    for (let i = 0; i < 6000; i += 1) redis.kv.set(`outra:${i}`, '1');
    redis.kv.set('ni:order:NO-FIM', JSON.stringify(order('NO-FIM')));

    expect(await listOrderRecords()).toMatchObject({ orders: [], complete: false });
    const second = await listOrderRecords();
    expect(second.orders.map((entry) => entry.orderId)).toEqual(['NO-FIM']);
    expect(second.complete).toBe(true);
  });

  it('refaz a varredura se não conseguiu gravar no índice', async () => {
    redis.kv.set('ni:order:ANTIGO', JSON.stringify(order('ANTIGO')));
    redis.failWhen(([name]) => name === 'ZADD');
    expect((await listOrderRecords()).orders).toHaveLength(1);

    redis.failWhen(null);
    expect((await listOrderRecords()).orders).toHaveLength(1);
    expect((await listOrderRecords()).orders).toHaveLength(1);
    expect(redis.zsets.get('ni:orders:index')?.has('ANTIGO')).toBe(true);
  });
});

describe('funil de vendas', () => {
  const now = new Date('2026-12-22T12:00:00.000Z');
  const event = (type: KpiEvent['type'], extra: Partial<KpiEvent> = {}): KpiEvent => ({
    type,
    timestamp: '2026-12-22T10:00:00.000Z',
    ...extra,
  });

  it('conta cada visita uma vez por etapa e liga o pagamento à visita', () => {
    const funnel = computeSalesFunnel(
      [
        event('page_view', { sessionId: 'a' }),
        event('page_view', { sessionId: 'a' }),
        event('page_view', { sessionId: 'b' }),
        event('page_view', { sessionId: 'c', timestamp: '2026-12-01T10:00:00.000Z' }),
        event('charge_created', { sessionId: 'a', orderId: '1' }),
        event('charge_created', { sessionId: 'a', orderId: '2' }),
        event('paid', { orderId: '1' }),
        event('paid', { orderId: '2' }),
        event('paid', { orderId: 'sem-cobranca' }),
      ],
      now,
      7,
    );
    const visits = Object.fromEntries(funnel.steps.map((entry) => [entry.step, entry.visits]));
    expect(visits).toMatchObject({ page_view: 2, charge_created: 1, paid: 2, step_2: 0 });
  });

  it('falha do Redis não vira "nenhuma visita"', async () => {
    redis.failWhen(([name]) => name === 'SMEMBERS');
    await expect(getSalesFunnel(7)).rejects.toThrow(/visitas/);
  });
});

describe('GET /api/admin/operations', () => {
  it('exige sessão e limita o período do funil', async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    process.env.ADMIN_API_KEY = 'ChaveAdministrativaDeTeste_2027!';
    resetAdminAuthStateForTests();
    resetMemoryRateLimits();
    const get = async (query: Record<string, string>, cookie?: string) => {
      const result = { status: 200, body: undefined as unknown };
      const res = {
        setHeader() {},
        status(code: number) {
          result.status = code;
          return res;
        },
        json(payload: unknown) {
          result.body = payload;
        },
      };
      await operationsHandler({ method: 'GET', headers: cookie ? { cookie } : {}, query }, res);
      return result;
    };
    const cookie = `ni_admin_session=${createAdminSession('Ana').token}`;

    expect((await get({ view: 'stock' })).status).toBe(401);
    expect((await get({ view: 'stock' }, cookie)).status).toBe(200);
    expect((await get({ view: 'outra' }, cookie)).status).toBe(400);
    expect((await get({ view: 'funnel', days: '9999' }, cookie)).body).toMatchObject({
      windowDays: 90,
    });
  });
});
