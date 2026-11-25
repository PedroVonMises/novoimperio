import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import checkoutCreateHandler from '../api/checkout/create.js';
import checkoutStatusHandler from '../api/checkout/status.js';
import webhookPaymentHandler, { mapWebhookStatus } from '../api/webhooks/payment.js';
import { getOrderRecord, resetOrderStoreForTests } from '../api/_lib/orderStore.js';
import { readWindowKpiData, resetKpiStoreForTests } from '../api/_lib/kpiStore.js';
import { resetMemoryRateLimits } from '../api/_lib/rateLimit.js';

function createMockRes() {
  const res = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    setHeader(name: string, value: string) {
      this.headers[name.toLowerCase()] = value;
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

const VALID_BUYER = {
  name: 'Maria das Gracas',
  cpf: '52998224725',
  whatsapp: '27998887766',
};

describe('checkout create, status, and webhook security', () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    delete process.env.VERCEL_ENV;
    process.env.NODE_ENV = 'test';
    process.env.PAYMENT_PROVIDER = 'asaas';
    process.env.ASAAS_API_KEY = 'test_asaas_key';
    process.env.ASAAS_WEBHOOK_TOKEN = 'secret_webhook_token_123';
    resetOrderStoreForTests();
    resetKpiStoreForTests();
    resetMemoryRateLimits();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('rejects invalid CPF before calling the gateway', async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const res = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: {
          alaId: 'grafite-do-morro',
          size: 'M',
          buyer: { ...VALID_BUYER, cpf: '11111111111' },
        },
      },
      res,
    );

    expect(res.statusCode).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('masks upstream Asaas error details instead of leaking them to the client', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    globalThis.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 400,
      text: async () => '{"errors":[{"description":"Internal Asaas secret account error"}]}',
    }) as unknown as typeof fetch;

    const res = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: {
          alaId: 'grafite-do-morro',
          size: 'M',
          buyer: VALID_BUYER,
        },
      },
      res,
    );

    expect(res.statusCode).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('Internal Asaas secret account error');
  });

  it('fails closed (503) in production when durable Redis storage is not configured', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    process.env.VERCEL_ENV = 'production';

    globalThis.fetch = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes('/customers?')) return { ok: true, json: async () => ({ data: [{ id: 'cus_1' }] }) };
      if (u.includes('/pixQrCode')) return { ok: true, json: async () => ({ payload: 'pix', encodedImage: 'abc' }) };
      return { ok: true, json: async () => ({ id: 'pay_1', status: 'PENDING' }) };
    }) as unknown as typeof fetch;

    const res = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: { alaId: 'grafite-do-morro', size: 'M', buyer: VALID_BUYER },
      },
      res,
    );

    expect(res.statusCode).toBe(503);
  });

  it('creates order once with Idempotency-Key and protects status with statusToken', async () => {
    let paymentCreateCalls = 0;
    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/customers?')) {
        return { ok: true, json: async () => ({ data: [{ id: 'cus_1' }] }) };
      }
      if (u.endsWith('/payments') && init?.method === 'POST') {
        paymentCreateCalls += 1;
        return { ok: true, json: async () => ({ id: `pay_${paymentCreateCalls}`, status: 'PENDING' }) };
      }
      if (u.includes('/pixQrCode')) {
        return { ok: true, json: async () => ({ payload: '000201PIX', encodedImage: 'BASE64QR' }) };
      }
      if (u.includes('/payments/pay_1')) {
        return { ok: true, json: async () => ({ id: 'pay_1', status: 'RECEIVED', paymentDate: '2026-11-25' }) };
      }
      throw new Error(`Unexpected fetch: ${u}`);
    }) as unknown as typeof fetch;

    const createReq = {
      method: 'POST',
      headers: { 'idempotency-key': 'idem-test-1' },
      body: {
        items: [{ alaId: 'grafite-do-morro', size: 'G', quantity: 2 }],
        paymentMethod: 'PIX',
        sessionId: 'sess_abc',
        buyer: VALID_BUYER,
      },
    };

    const res1 = createMockRes();
    await checkoutCreateHandler(createReq, res1);
    expect(res1.statusCode).toBe(200);
    const body1 = res1.body as { orderId: string; statusToken: string; pixQrCodeBase64: string };
    expect(body1.statusToken).toBeTruthy();
    expect(body1.pixQrCodeBase64).toBe('BASE64QR');

    // Replay same Idempotency-Key -> same response, no second charge!
    const res2 = createMockRes();
    await checkoutCreateHandler(createReq, res2);
    expect(res2.statusCode).toBe(200);
    expect((res2.body as { orderId: string }).orderId).toBe(body1.orderId);
    expect(paymentCreateCalls).toBe(1);

    // Status without token -> 401
    const noTokenRes = createMockRes();
    await checkoutStatusHandler({ method: 'GET', query: { orderId: body1.orderId } }, noTokenRes);
    expect(noTokenRes.statusCode).toBe(401);

    // Status with unknown order -> 404 (must NOT probe Asaas!)
    const fetchCallsBeforeUnknown = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.length;
    const unknownRes = createMockRes();
    await checkoutStatusHandler(
      { method: 'GET', query: { orderId: 'pay_arbitrary_other_account', token: 'anything' } },
      unknownRes,
    );
    expect(unknownRes.statusCode).toBe(404);
    expect((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.length).toBe(
      fetchCallsBeforeUnknown,
    );

    // Status with wrong token -> 401
    const wrongTokenRes = createMockRes();
    await checkoutStatusHandler(
      { method: 'GET', query: { orderId: body1.orderId }, headers: { 'x-order-token': 'wrong' } },
      wrongTokenRes,
    );
    expect(wrongTokenRes.statusCode).toBe(401);

    // Status with valid token -> 200 PAID + emits authoritative paid KPI
    const okRes = createMockRes();
    await checkoutStatusHandler(
      {
        method: 'GET',
        query: { orderId: body1.orderId },
        headers: { 'x-order-token': body1.statusToken },
      },
      okRes,
    );
    expect(okRes.statusCode).toBe(200);
    expect((okRes.body as { status: string }).status).toBe('PAID');

    const kpiData = await readWindowKpiData(7);
    expect(kpiData.events.filter((e) => e.type === 'paid')).toHaveLength(1);
  });

  it('rejects forged InfinitePay webhooks unless payment_check confirms paid=true', async () => {
    process.env.PAYMENT_PROVIDER = 'infinitepay';
    process.env.INFINITEPAY_HANDLE = 'novoimperio';
    process.env.INFINITEPAY_WEBHOOK_TOKEN = 'inf_secret_999';

    // Map check: mere order_nsu presence must NOT map to PAID
    expect(mapWebhookStatus('infinitepay', { order_nsu: 'order_123' })).toBe('PENDING');

    let paymentCheckPaid = false;
    globalThis.fetch = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes('/checkout/links')) {
        return { ok: true, json: async () => ({ url: 'https://pay.inf/1', slug: 'slug_1' }) };
      }
      if (u.includes('/checkout/payment_check')) {
        return { ok: true, json: async () => ({ paid: paymentCheckPaid }) };
      }
      throw new Error(`Unexpected fetch: ${u}`);
    }) as unknown as typeof fetch;

    const createRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: { alaId: 'baianas-guardias', size: 'P', buyer: VALID_BUYER },
      },
      createRes,
    );
    expect(createRes.statusCode).toBe(200);
    const { orderId } = createRes.body as { orderId: string };

    // 1) Wrong webhook token -> 401
    const badTokenRes = createMockRes();
    await webhookPaymentHandler(
      {
        method: 'POST',
        headers: {},
        query: { token: 'wrong' },
        body: { order_nsu: orderId, status: 'PAID', paid_amount: 12000 },
      },
      badTokenRes,
    );
    expect(badTokenRes.statusCode).toBe(401);

    // 2) Right token, but payment_check says paid: false -> order remains PENDING
    const unverifiedRes = createMockRes();
    await webhookPaymentHandler(
      {
        method: 'POST',
        headers: {},
        query: { token: 'inf_secret_999' },
        body: { order_nsu: orderId, status: 'PAID', paid_amount: 12000 },
      },
      unverifiedRes,
    );
    expect(unverifiedRes.statusCode).toBe(200);
    expect((await getOrderRecord(orderId))?.status).toBe('PENDING');

    // 3) Right token AND payment_check confirms paid: true -> order becomes PAID
    paymentCheckPaid = true;
    const verifiedRes = createMockRes();
    await webhookPaymentHandler(
      {
        method: 'POST',
        headers: {},
        query: { token: 'inf_secret_999' },
        body: { order_nsu: orderId, status: 'PAID', paid_amount: 12000, transaction_nsu: 'tx_1' },
      },
      verifiedRes,
    );
    expect(verifiedRes.statusCode).toBe(200);
    expect((await getOrderRecord(orderId))?.status).toBe('PAID');
  });

  it('verifies Asaas webhook token and updates stored order + KPI once', async () => {
    globalThis.fetch = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes('/customers?')) return { ok: true, json: async () => ({ data: [{ id: 'cus_1' }] }) };
      if (u.includes('/pixQrCode')) return { ok: true, json: async () => ({ payload: 'p', encodedImage: 'q' }) };
      return { ok: true, json: async () => ({ id: 'pay_asaas_1', status: 'PENDING' }) };
    }) as unknown as typeof fetch;

    const createRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: { alaId: 'corte-imperiana-70', size: 'M', referralCode: 'bateria', buyer: VALID_BUYER },
      },
      createRes,
    );
    const { orderId } = createRes.body as { orderId: string };

    const badWebhook = createMockRes();
    await webhookPaymentHandler(
      { method: 'POST', headers: { 'asaas-access-token': 'invalid' }, body: { event: 'PAYMENT_RECEIVED' } },
      badWebhook,
    );
    expect(badWebhook.statusCode).toBe(401);

    const goodWebhook = createMockRes();
    await webhookPaymentHandler(
      {
        method: 'POST',
        headers: { 'asaas-access-token': 'secret_webhook_token_123' },
        body: {
          event: 'PAYMENT_RECEIVED',
          payment: { id: 'pay_asaas_1', externalReference: orderId, status: 'RECEIVED' },
        },
      },
      goodWebhook,
    );
    expect(goodWebhook.statusCode).toBe(200);
    expect((await getOrderRecord(orderId))?.status).toBe('PAID');

    // Duplicate webhook delivery must not double-count paid KPI
    const dupWebhook = createMockRes();
    await webhookPaymentHandler(
      {
        method: 'POST',
        headers: { 'asaas-access-token': 'secret_webhook_token_123' },
        body: {
          event: 'PAYMENT_RECEIVED',
          payment: { id: 'pay_asaas_1', externalReference: orderId, status: 'RECEIVED' },
        },
      },
      dupWebhook,
    );
    const kpiData = await readWindowKpiData(7);
    const paidEvents = kpiData.events.filter((e) => e.type === 'paid');
    expect(paidEvents).toHaveLength(1);
    expect(paidEvents[0].amountBrl).toBe(200);
    expect(paidEvents[0].referralCode).toBe('bateria');
  });
});
