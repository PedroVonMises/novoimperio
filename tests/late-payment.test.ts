import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import cancelOrderHandler from '../api/admin/cancel-order.js';
import webhookPaymentHandler from '../api/webhooks/payment.js';
import { createAdminSession, resetAdminAuthStateForTests } from '../api/_lib/adminAuth.js';
import { buildAdminOrdersReport } from '../api/_lib/adminOrders.js';
import {
  checkStock,
  confirmReservation,
  reserveStock,
  resetInventoryStoreForTests,
  restockConfirmedReservation,
  setStockQuantity,
} from '../api/_lib/inventoryStore.js';
import { resetKpiStoreForTests } from '../api/_lib/kpiStore.js';
import { settlePaidOrderStock } from '../api/_lib/orderStock.js';
import {
  getOrderRecord,
  listAllOrderRecords,
  patchOrderRecord,
  resetOrderStoreForTests,
  saveOrderRecord,
  updateOrderStatus,
  type OrderRecord,
} from '../api/_lib/orderStore.js';
import { resolvePaymentDispute } from '../api/_lib/paymentDispute.js';
import { resetMemoryRateLimits } from '../api/_lib/rateLimit.js';
import { createFakeRedis, type FakeRedis } from './helpers/fakeRedis';

const START = Date.parse('2026-12-22T12:00:00.000Z');
const MINUTE = 60_000;
const WEBHOOK_TOKEN = 'webhook_token_de_teste';

function mockRes() {
  return {
    statusCode: 200,
    body: undefined as unknown,
    setHeader() {},
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
    },
  };
}

function order(id: string, overrides: Partial<OrderRecord> = {}): OrderRecord {
  const createdAt = new Date(Date.now()).toISOString();
  return {
    orderId: id,
    protocol: `NI2027-${id}`,
    statusToken: `token_${id}`,
    provider: 'asaas',
    providerChargeId: `pay_${id}`,
    method: 'PIX',
    status: 'PENDING',
    amountBrl: 200,
    items: [
      {
        alaId: 'olodum',
        code: 'ALA 04',
        title: 'Olodum',
        size: 'M',
        quantity: 1,
        unitPriceBrl: 200,
        subtotalBrl: 200,
      },
    ],
    description: '1x Olodum [M]',
    createdAt,
    updatedAt: createdAt,
    ...overrides,
  };
}

async function hold(quantity = 1): Promise<string> {
  const result = await reserveStock([{ alaId: 'olodum', size: 'M', quantity }]);
  expect(result.ok).toBe(true);
  return result.reservationId!;
}

function adminHeaders(): Record<string, string> {
  return {
    host: 'novoimperio.org',
    origin: 'https://novoimperio.org',
    'sec-fetch-site': 'same-origin',
    'x-forwarded-proto': 'https',
    cookie: `ni_admin_session=${createAdminSession('Diretoria').token}`,
  };
}

async function sendWebhook(
  orderId: string,
  event: string,
  status: string,
  payment: Record<string, unknown> = {},
) {
  const res = mockRes();
  await webhookPaymentHandler(
    {
      method: 'POST',
      headers: { 'asaas-access-token': WEBHOOK_TOKEN },
      body: {
        event,
        payment: { id: `pay_${orderId}`, externalReference: orderId, status, ...payment },
      },
    },
    res,
  );
  return res;
}

async function cancel(orderId: string) {
  const res = mockRes();
  await cancelOrderHandler({ method: 'POST', headers: adminHeaders(), body: { orderId } }, res);
  return res;
}

/** Simula o Asaas: por padrão exclui a cobrança; `charge` define o que a consulta devolve. */
function mockAsaas(options: { deleteOk?: boolean; charge?: Record<string, unknown> } = {}) {
  const deleted: string[] = [];
  const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
    const id = decodeURIComponent(String(url).split('/payments/')[1] ?? '');
    if (init?.method === 'DELETE') {
      if (options.deleteOk === false) return new Response('indisponível', { status: 500 });
      deleted.push(id);
      return new Response(JSON.stringify({ deleted: true, id }));
    }
    if (!options.charge) return new Response('indisponível', { status: 500 });
    return new Response(JSON.stringify({ id, ...options.charge }));
  });
  vi.stubGlobal('fetch', fetchMock);
  return { deleted, fetchMock, options };
}

const originalEnv = { ...process.env };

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
  process.env.PAYMENT_PROVIDER = 'asaas';
  process.env.ASAAS_API_KEY = 'chave_de_teste';
  process.env.ASAAS_WEBHOOK_TOKEN = WEBHOOK_TOKEN;
  process.env.ADMIN_API_KEY = 'ChaveAdministrativaDeTeste_2027!';
  resetAdminAuthStateForTests();
  resetOrderStoreForTests();
  resetInventoryStoreForTests();
  resetKpiStoreForTests();
  resetMemoryRateLimits();
  vi.useFakeTimers({ toFake: ['Date'], now: START });
});

afterEach(() => {
  process.env = { ...originalEnv };
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

for (const mode of ['local', 'redis'] as const) {
  describe(`pagamento depois dos 30 minutos (${mode})`, () => {
    let redis: FakeRedis;

    beforeEach(async () => {
      if (mode === 'redis') {
        redis = createFakeRedis();
        process.env.UPSTASH_REDIS_REST_URL = 'https://fake-redis.local';
        process.env.UPSTASH_REDIS_REST_TOKEN = 'token';
        vi.stubGlobal('fetch', redis.fetch);
      }
      await setStockQuantity('olodum', 'M', 1);
    });

    it('não baixa a mesma unidade duas vezes', async () => {
      const late = await hold();
      vi.setSystemTime(START + 31 * MINUTE);
      const second = await hold();

      expect(await confirmReservation(late)).toMatchObject({ ok: false, shortage: true });
      expect((await confirmReservation(second)).ok).toBe(true);
      expect((await checkStock('olodum', 'M', 1)).available).toBe(0);
    });

    it('aceita o pagamento tardio quando ainda há unidade livre', async () => {
      await setStockQuantity('olodum', 'M', 2);
      const late = await hold();
      vi.setSystemTime(START + 31 * MINUTE);
      await hold();

      expect((await confirmReservation(late)).ok).toBe(true);
      expect((await confirmReservation(late)).ok).toBe(true);
      expect((await checkStock('olodum', 'M', 1)).available).toBe(0);
      expect((await restockConfirmedReservation(late)).ok).toBe(true);
      expect((await checkStock('olodum', 'M', 1)).available).toBe(1);
    });

    it('marca o pedido pago sem estoque e limpa a marca quando a unidade aparece', async () => {
      const late = order('TARDE', { reservationId: await hold(), status: 'PAID' });
      await saveOrderRecord(late);
      vi.setSystemTime(START + 31 * MINUTE);
      await hold();

      await settlePaidOrderStock(late);
      expect((await getOrderRecord('TARDE'))?.stockIssue).toBe('SHORTAGE');

      await setStockQuantity('olodum', 'M', 2);
      await settlePaidOrderStock(late);
      expect((await getOrderRecord('TARDE'))?.stockIssue).toBeUndefined();
    });

    it('pagamento e outra gravação ao mesmo tempo: nenhuma das duas se perde', async () => {
      for (let round = 0; round < 20; round += 1) {
        const id = `DISPUTA-${round}`;
        await saveOrderRecord(order(id));
        await Promise.all([
          updateOrderStatus({ orderId: id }, 'PAID', '2026-12-22'),
          patchOrderRecord(id, { stockIssue: 'SHORTAGE' }),
        ]);
        expect(await getOrderRecord(id), id).toMatchObject({
          status: 'PAID',
          paidAt: '2026-12-22',
          stockIssue: 'SHORTAGE',
        });
      }
    });
  });
}

describe('contestação e estorno parcial', () => {
  const paid = () => saveOrderRecord(order('X', { status: 'PAID', method: 'CREDIT_CARD' }));
  const dispute = async () => (await getOrderRecord('X'))?.paymentDispute;

  it.each([
    ['PAYMENT_CHARGEBACK_REQUESTED', 'CHARGEBACK_REQUESTED'],
    ['PAYMENT_CHARGEBACK_DISPUTE', 'CHARGEBACK_DISPUTE'],
  ])('%s marca o pedido, que continua pago', async (event, kind) => {
    await paid();
    expect((await sendWebhook('X', event, kind)).statusCode).toBe(200);
    expect(await getOrderRecord('X')).toMatchObject({ status: 'PAID', paymentDispute: { kind } });
  });

  it('estorno parcial guarda o valor devolvido, sem contar devolução cancelada', async () => {
    await paid();
    await sendWebhook('X', 'PAYMENT_PARTIALLY_REFUNDED', 'RECEIVED', {
      refunds: [
        { value: 50, status: 'DONE' },
        { value: 30, status: 'CANCELLED' },
      ],
    });
    expect(await getOrderRecord('X')).toMatchObject({
      status: 'PAID',
      paymentDispute: { kind: 'PARTIAL_REFUND', refundedBrl: 50 },
    });
  });

  it('aviso repetido não muda a marca nem reabre um caso já resolvido', async () => {
    await paid();
    await sendWebhook('X', 'PAYMENT_CHARGEBACK_REQUESTED', 'CHARGEBACK_REQUESTED');
    const first = await dispute();
    vi.setSystemTime(START + MINUTE);
    await sendWebhook('X', 'PAYMENT_CHARGEBACK_REQUESTED', 'CHARGEBACK_REQUESTED');
    expect(await dispute()).toEqual(first);

    await resolvePaymentDispute('X', 'Ana');
    await sendWebhook('X', 'PAYMENT_CHARGEBACK_REQUESTED', 'CHARGEBACK_REQUESTED');
    expect((await dispute())?.resolvedAt).toBeTruthy();
  });

  it('disputa vencida pela escola tira a marca', async () => {
    await paid();
    await sendWebhook('X', 'PAYMENT_CHARGEBACK_DISPUTE', 'CHARGEBACK_DISPUTE');
    await sendWebhook('X', 'PAYMENT_AWAITING_CHARGEBACK_REVERSAL', 'AWAITING_CHARGEBACK_REVERSAL');
    expect(await dispute()).toBeUndefined();
  });

  it('aviso de pagamento só tira a marca se o Asaas confirmar aquela cobrança', async () => {
    await paid();
    const asaas = mockAsaas({ charge: { status: 'CHARGEBACK_REQUESTED' } });
    await sendWebhook('X', 'PAYMENT_CHARGEBACK_REQUESTED', 'CHARGEBACK_REQUESTED');

    await sendWebhook('X', 'PAYMENT_RECEIVED', 'RECEIVED');
    expect(await dispute()).toBeDefined();

    asaas.options.charge = { status: 'CONFIRMED' };
    await sendWebhook('X', 'PAYMENT_RECEIVED', 'RECEIVED', { id: 'outra_parcela' });
    expect(await dispute()).toBeDefined();

    await sendWebhook('X', 'PAYMENT_CONFIRMED', 'CONFIRMED');
    expect(await dispute()).toBeUndefined();
    expect((await getOrderRecord('X'))?.status).toBe('PAID');
  });

  it('disputa perdida: o estorno cancela o pedido e tira a marca', async () => {
    await paid();
    await sendWebhook('X', 'PAYMENT_CHARGEBACK_REQUESTED', 'CHARGEBACK_REQUESTED');
    await sendWebhook('X', 'PAYMENT_REFUNDED', 'REFUNDED');
    expect((await getOrderRecord('X'))?.status).toBe('CANCELLED');
    expect(await dispute()).toBeUndefined();
  });
});

describe('cobranças que não podem mais ser atendidas', () => {
  it('encerra a cobrança vencida quando a última unidade é paga por outra pessoa', async () => {
    await setStockQuantity('olodum', 'M', 1);
    await saveOrderRecord(order('ANTIGO', { reservationId: await hold() }));
    vi.setSystemTime(START + 31 * MINUTE);
    await saveOrderRecord(order('NOVO', { reservationId: await hold() }));
    const asaas = mockAsaas();

    expect((await sendWebhook('NOVO', 'PAYMENT_RECEIVED', 'RECEIVED')).statusCode).toBe(200);

    expect(asaas.deleted).toEqual(['pay_ANTIGO']);
    expect(await getOrderRecord('ANTIGO')).toMatchObject({
      status: 'CANCELLED',
      cancelReason: 'SOLD_OUT',
    });
    expect(await getOrderRecord('NOVO')).toMatchObject({ status: 'PAID' });
  });

  it('mantém a cobrança se o Asaas recusar o encerramento ou se ainda houver unidade', async () => {
    await setStockQuantity('olodum', 'M', 2);
    await saveOrderRecord(order('A', { reservationId: await hold() }));
    vi.setSystemTime(START + 31 * MINUTE);
    await saveOrderRecord(order('B', { reservationId: await hold() }));
    await saveOrderRecord(order('C', { reservationId: await hold() }));
    const asaas = mockAsaas({ deleteOk: false });

    await sendWebhook('B', 'PAYMENT_RECEIVED', 'RECEIVED');
    expect(asaas.fetchMock).not.toHaveBeenCalled();

    await sendWebhook('C', 'PAYMENT_RECEIVED', 'RECEIVED');
    expect(asaas.fetchMock).toHaveBeenCalled();
    expect((await getOrderRecord('A'))?.status).toBe('PENDING');
  });
});

describe('pedido cancelado', () => {
  it('ignora aviso de vencido ou pendente', async () => {
    await saveOrderRecord(order('X', { status: 'CANCELLED' }));
    mockAsaas();

    await sendWebhook('X', 'PAYMENT_OVERDUE', 'OVERDUE');
    expect((await getOrderRecord('X'))?.status).toBe('CANCELLED');
    await updateOrderStatus({ orderId: 'X' }, 'PENDING');
    expect((await getOrderRecord('X'))?.status).toBe('CANCELLED');
  });

  it('só volta a pago se o provedor confirmar, e volta a segurar a unidade', async () => {
    await setStockQuantity('olodum', 'M', 1);
    await saveOrderRecord(order('X', { reservationId: await hold() }));
    const asaas = mockAsaas();
    expect((await cancel('X')).statusCode).toBe(200);
    expect((await checkStock('olodum', 'M', 1)).available).toBe(1);

    asaas.options.charge = { status: 'REFUNDED' };
    await sendWebhook('X', 'PAYMENT_RECEIVED', 'RECEIVED');
    expect((await getOrderRecord('X'))?.status).toBe('CANCELLED');

    asaas.options.charge = { status: 'RECEIVED' };
    await sendWebhook('X', 'PAYMENT_RECEIVED', 'RECEIVED');
    const reopened = await getOrderRecord('X');
    expect(reopened).toMatchObject({ status: 'PAID', paidAfterCancel: true });
    expect(reopened?.stockIssue).toBeUndefined();
    expect((await checkStock('olodum', 'M', 1)).available).toBe(0);
  });

  it('pede reenvio do aviso quando não consegue consultar o provedor', async () => {
    await saveOrderRecord(order('X', { status: 'CANCELLED' }));
    mockAsaas();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await sendWebhook('X', 'PAYMENT_RECEIVED', 'RECEIVED')).statusCode).toBe(500);
    expect((await getOrderRecord('X'))?.status).toBe('CANCELLED');
  });
});

describe('cancelamento incompleto no painel', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'info').mockImplementation(() => {});
  });

  it('registra a falha do Asaas e permite tentar de novo', async () => {
    await saveOrderRecord(order('X'));
    const asaas = mockAsaas({ deleteOk: false });

    expect((await cancel('X')).body).toMatchObject({ status: 'CANCELLED', chargeOutcome: 'failed' });
    expect((await getOrderRecord('X'))?.chargeCancelPending).toBe(true);

    asaas.options.deleteOk = true;
    expect((await cancel('X')).body).toMatchObject({ chargeOutcome: 'cancelled' });
    expect((await getOrderRecord('X'))?.chargeCancelPending).toBeUndefined();
    expect(asaas.deleted).toEqual(['pay_X']);

    expect((await cancel('X')).body).toMatchObject({ alreadyCancelled: true });
    expect(asaas.deleted).toHaveLength(1);
  });

  it('compra parcelada: encerra o parcelamento inteiro, não só a primeira parcela', async () => {
    await saveOrderRecord(order('X', { method: 'CREDIT_CARD' }));
    const asaas = mockAsaas({ charge: { status: 'PENDING', installment: 'parc_1' } });
    expect((await cancel('X')).body).toMatchObject({ chargeOutcome: 'cancelled' });
    const deletes = asaas.fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE');
    expect(deletes.map(([url]) => new URL(String(url)).pathname)).toEqual([
      expect.stringMatching(/\/installments\/parc_1$/),
    ]);
  });

  it('cartão à vista: exclui a própria cobrança', async () => {
    await saveOrderRecord(order('X', { method: 'CREDIT_CARD' }));
    const asaas = mockAsaas({ charge: { status: 'PENDING', installment: null } });
    expect((await cancel('X')).body).toMatchObject({ chargeOutcome: 'cancelled' });
    expect(asaas.deleted).toEqual(['pay_X']);
  });

  it('considera encerrada a cobrança que o Asaas já tinha excluído', async () => {
    await saveOrderRecord(order('X'));
    mockAsaas({ deleteOk: false, charge: { status: 'PENDING', deleted: true } });
    expect((await cancel('X')).body).toMatchObject({ chargeOutcome: 'cancelled' });
  });

  it('não cancela quando a cobrança acabou de ser paga', async () => {
    await saveOrderRecord(order('X'));
    mockAsaas({ deleteOk: false, charge: { status: 'RECEIVED' } });
    expect((await cancel('X')).statusCode).toBe(409);
    expect((await getOrderRecord('X'))?.status).toBe('PENDING');
  });

  it('avisa que a InfinitePay não permite encerrar a cobrança', async () => {
    await saveOrderRecord(order('X', { provider: 'infinitepay' }));
    expect((await cancel('X')).body).toMatchObject({ chargeOutcome: 'unsupported' });
    expect((await getOrderRecord('X'))?.chargeCancelPending).toBeUndefined();
  });
});

describe('leitura incompleta dos pedidos', () => {
  let redis: FakeRedis;

  beforeEach(async () => {
    redis = createFakeRedis();
    process.env.UPSTASH_REDIS_REST_URL = 'https://fake-redis.local';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token';
    vi.stubGlobal('fetch', redis.fetch);
    for (let i = 0; i < 3; i += 1) await saveOrderRecord(order(`P${i}`));
  });

  for (const op of ['ZREVRANGE', 'MGET']) {
    it(`falha em ${op} vira erro, não lista vazia`, async () => {
      redis.failWhen(([name]) => name === op);
      await expect(listAllOrderRecords()).rejects.toThrow(/pedidos/i);
    });
  }

  it('avisa no relatório quando a lista foi cortada ou tem registro ilegível', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await buildAdminOrdersReport()).toMatchObject({ dataComplete: true, summary: { totalOrders: 3 } });

    redis.kv.set('ni:order:P0', '{corrompido');
    expect(await buildAdminOrdersReport()).toMatchObject({
      dataComplete: false,
      summary: { totalOrders: 2 },
    });
  });
});
