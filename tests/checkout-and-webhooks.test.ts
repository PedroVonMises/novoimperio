import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import checkoutCreateHandler from '../api/checkout/create.js';
import magicAccessHandler from '../api/checkout/magic-access.js';
import checkoutStatusHandler from '../api/checkout/status.js';
import { DEFAULT_AMIGOS_MAGIC_TOKEN } from '../api/_lib/magicLink.js';
import webhookPaymentHandler, { mapWebhookStatus } from '../api/webhooks/payment.js';
import {
  asaasProvider,
  buildAsaasChargePayload,
  normalizeAsaasMobilePhone,
} from '../api/_lib/gateways/asaas.js';
import {
  acquireIdempotencyLock,
  getOrderRecord,
  releaseIdempotencyLock,
  resetOrderStoreForTests,
} from '../api/_lib/orderStore.js';
import { readWindowKpiData, resetKpiStoreForTests } from '../api/_lib/kpiStore.js';
import { resetMemoryRateLimits } from '../api/_lib/rateLimit.js';
import { clientIp, normalizeClientIp } from '../api/_lib/http.js';
import {
  checkStock,
  confirmReservation,
  initializeInventoryFromCatalog,
  reserveStock,
  resetInventoryStoreForTests,
  restockConfirmedReservation,
  setStockQuantity,
} from '../api/_lib/inventoryStore.js';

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

  beforeEach(async () => {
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
    resetInventoryStoreForTests();
    await initializeInventoryFromCatalog();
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
          alaId: 'olodum',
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
          alaId: 'olodum',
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
        body: { alaId: 'olodum', size: 'M', buyer: VALID_BUYER },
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
        items: [{ alaId: 'olodum', size: 'G', quantity: 2 }],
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

    // Status with token in URL query string -> 401 (never leak tokens in URLs)
    const queryTokenRes = createMockRes();
    await checkoutStatusHandler(
      { method: 'GET', query: { orderId: body1.orderId, token: body1.statusToken } },
      queryTokenRes,
    );
    expect(queryTokenRes.statusCode).toBe(401);

    // Status with unknown order -> 404 (must NOT probe Asaas!)
    const fetchCallsBeforeUnknown = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.length;
    const unknownRes = createMockRes();
    await checkoutStatusHandler(
      {
        method: 'GET',
        query: { orderId: 'pay_arbitrary_other_account' },
        headers: { 'x-order-token': 'anything' },
      },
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
        body: { alaId: 'olodum', size: 'M', buyer: VALID_BUYER },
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
        body: { alaId: 'olodum', size: 'M', referralCode: 'bateria', buyer: VALID_BUYER },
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

  it('bloqueia com 429 quando o mesmo IP excede o rate limit de criação de checkout', async () => {
    // Rate limit: 15 requisições por IP a cada 5 minutos; o 16º recebe 429 antes de ler o corpo.
    for (let i = 0; i < 15; i += 1) {
      const res = createMockRes();
      await checkoutCreateHandler(
        {
          method: 'POST',
          headers: {},
          body: { alaId: 'olodum', size: 'M', buyer: { cpf: '11111111111' } },
        },
        res,
      );
      expect(res.statusCode).not.toBe(429);
    }

    const res = createMockRes();
    await checkoutCreateHandler({ method: 'POST', headers: {}, body: {} }, res);
    expect(res.statusCode).toBe(429);
    expect(JSON.stringify(res.body)).toContain('Muitas tentativas de pagamento');
  });

  it('retorna 409 e não chama o gateway quando o cadeado de idempotência está travado (fail-closed)', async () => {
    const idempotencyKey = 'idem-concorrencia-travada';
    const lockAcquired = await acquireIdempotencyLock(idempotencyKey);
    expect(lockAcquired).toBe(true);

    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const res = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: { 'idempotency-key': idempotencyKey },
        body: {
          items: [{ alaId: 'olodum', size: 'G', quantity: 2 }],
          paymentMethod: 'PIX',
          sessionId: 'sess_abc',
          buyer: VALID_BUYER,
        },
      },
      res,
    );
    expect(res.statusCode).toBe(409);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(JSON.stringify(res.body)).toContain('ja esta sendo gerada');

    await releaseIdempotencyLock(idempotencyKey);
  });

  it('rejeita com 400 quando os dados do desfilante estão incompletos', async () => {
    const res = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: { alaId: 'olodum', size: 'M', buyer: { name: 'A', cpf: '52998224725', whatsapp: '279' } },
      },
      res,
    );
    expect(res.statusCode).toBe(400);
  });

  it('acknowledga um webhook de ordem desconhecida sem mutar estado (200 matched=false)', async () => {
    process.env.PAYMENT_PROVIDER = 'asaas';
    process.env.ASAAS_WEBHOOK_TOKEN = 'secret_webhook_token_123';

    const res = createMockRes();
    await webhookPaymentHandler(
      {
        method: 'POST',
        headers: { 'asaas-access-token': 'secret_webhook_token_123' },
        body: {
          event: 'PAYMENT_RECEIVED',
          payment: { id: 'pay_desconhecido', externalReference: 'ord_inexistente', status: 'RECEIVED' },
        },
      },
      res,
    );
    expect(res.statusCode).toBe(200);
    expect((res.body as { matched: boolean }).matched).toBe(false);
  });

  it('retorna 400 quando o webhook não contém JSON válido', async () => {
    process.env.PAYMENT_PROVIDER = 'asaas';
    process.env.ASAAS_WEBHOOK_TOKEN = 'secret_webhook_token_123';

    const res = createMockRes();
    await webhookPaymentHandler(
      { method: 'POST', headers: { 'asaas-access-token': 'secret_webhook_token_123' }, body: 'não é json' },
      res,
    );
    expect(res.statusCode).toBe(400);
  });

  it('mantém o pedido PENDING quando o payment_check do InfinitePay falha na rede', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    process.env.PAYMENT_PROVIDER = 'infinitepay';
    process.env.INFINITEPAY_HANDLE = 'novoimperio';
    process.env.INFINITEPAY_WEBHOOK_TOKEN = 'inf_secret_999';

    globalThis.fetch = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes('/customers?')) return { ok: true, json: async () => ({ data: [{ id: 'cus_1' }] }) };
      if (u.includes('/checkout/links')) return { ok: true, json: async () => ({ url: 'https://pay.inf/1', slug: 'slug_1' }) };
      if (u.includes('/pixQrCode')) return { ok: true, json: async () => ({ payload: 'pix', encodedImage: 'abc' }) };
      if (u.includes('/payments/pay_1')) return { ok: true, json: async () => ({ id: 'pay_1', status: 'PENDING' }) };
      throw new Error('payment_check network failure');
    }) as unknown as typeof fetch;

    const createRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: { alaId: 'olodum', size: 'M', buyer: VALID_BUYER },
      },
      createRes,
    );
    expect(createRes.statusCode).toBe(200);
    const { orderId } = createRes.body as { orderId: string };

    const res = createMockRes();
    await webhookPaymentHandler(
      {
        method: 'POST',
        headers: {},
        query: { token: 'inf_secret_999' },
        body: { order_nsu: orderId, status: 'PAID', paid_amount: 12000, transaction_nsu: 'tx_1' },
      },
      res,
    );
    expect(res.statusCode).toBe(500);
    expect((await getOrderRecord(orderId))?.status).toBe('PENDING');
  });

  it('persiste pedido PENDING antes do gateway e faz rollback de estoque/status se o gateway falhar', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let orderPersistedBeforeGateway = false;
    let capturedOrderId = '';

    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/customers?')) return { ok: true, json: async () => ({ data: [{ id: 'cus_1' }] }) };
      if (u.endsWith('/payments') && init?.method === 'POST') {
        const parsed = JSON.parse(String(init.body)) as { externalReference?: string };
        capturedOrderId = parsed.externalReference ?? '';
        const savedBeforeCharge = capturedOrderId ? await getOrderRecord(capturedOrderId) : undefined;
        orderPersistedBeforeGateway = savedBeforeCharge?.status === 'PENDING';
        return { ok: false, status: 502, text: async () => 'Gateway down' };
      }
      throw new Error(`Unexpected fetch: ${u}`);
    }) as unknown as typeof fetch;

    const beforeStock = await checkStock('olodum', 'G', 1);
    const res = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: { items: [{ alaId: 'olodum', size: 'G', quantity: 2 }], buyer: VALID_BUYER },
      },
      res,
    );

    expect(res.statusCode).toBe(500);
    expect(orderPersistedBeforeGateway).toBe(true);
    expect((await getOrderRecord(capturedOrderId))?.status).toBe('CANCELLED');
    const afterStock = await checkStock('olodum', 'G', 1);
    expect(afterStock.available).toBe(beforeStock.available);
  });

  it('deduplica via fingerprint do comprador/payload sem header e retorna 409 em conflito de payload', async () => {
    let chargeCalls = 0;
    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/customers?')) return { ok: true, json: async () => ({ data: [{ id: 'cus_1' }] }) };
      if (u.endsWith('/payments') && init?.method === 'POST') {
        chargeCalls += 1;
        return { ok: true, json: async () => ({ id: `pay_${chargeCalls}`, status: 'PENDING' }) };
      }
      if (u.includes('/pixQrCode')) return { ok: true, json: async () => ({ payload: 'PIX', encodedImage: 'QR' }) };
      throw new Error(`Unexpected fetch: ${u}`);
    }) as unknown as typeof fetch;

    const reqA = {
      method: 'POST',
      headers: {},
      body: { items: [{ alaId: 'olodum', size: 'M', quantity: 1 }], paymentMethod: 'PIX', buyer: VALID_BUYER },
    };
    const r1 = createMockRes();
    const r2 = createMockRes();
    await checkoutCreateHandler(reqA, r1);
    await checkoutCreateHandler(reqA, r2);
    expect(r1.statusCode).toBe(200);
    expect(r2.statusCode).toBe(200);
    expect((r2.body as { orderId: string }).orderId).toBe((r1.body as { orderId: string }).orderId);
    expect(chargeCalls).toBe(1);

    // Explicit Idempotency-Key reused with different cart payload -> 409 Conflict
    const explicit1 = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: { 'idempotency-key': 'explicit-fp-1' },
        body: { items: [{ alaId: 'olodum', size: 'M', quantity: 1 }], buyer: VALID_BUYER },
      },
      explicit1,
    );
    expect(explicit1.statusCode).toBe(200);

    const explicitConflict = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: { 'idempotency-key': 'explicit-fp-1' },
        body: { items: [{ alaId: 'olodum', size: 'GG', quantity: 1 }], buyer: VALID_BUYER },
      },
      explicitConflict,
    );
    expect(explicitConflict.statusCode).toBe(409);
  });

  it('valida clientIp contra spoofing e agrega itens duplicados na deducao de estoque', async () => {
    expect(normalizeClientIp('not-an-ip; DROP TABLE')).toBeUndefined();
    expect(normalizeClientIp('::ffff:198.51.100.7')).toBe('198.51.100.7');
    expect(
      clientIp({
        headers: {
          'x-forwarded-for': 'spoofed, 203.0.113.10',
          'x-vercel-forwarded-for': '198.51.100.42',
        },
      }),
    ).toBe('198.51.100.42');
    expect(
      clientIp({
        headers: { 'x-forwarded-for': '1.2.3.4, invalid, 203.0.113.55' },
      }),
    ).toBe('203.0.113.55');

    // Duplicate (alaId, size) rows exceeding available stock must fail closed with 409
    await setStockQuantity('olodum', 'M', 1);
    const overRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: {
          items: [
            { alaId: 'olodum', size: 'M', quantity: 1, participantName: 'Ana' },
            { alaId: 'olodum', size: 'M', quantity: 1, participantName: 'Bia' },
          ],
          buyer: VALID_BUYER,
        },
      },
      overRes,
    );
    expect(overRes.statusCode).toBe(409);
    expect(JSON.stringify(overRes.body)).toContain('Estoque indisponível');
  });

  it('faz short-circuit em status.ts quando o pedido já está CANCELLED sem consultar o gateway', async () => {
    const fetchSpy = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/customers?')) return { ok: true, json: async () => ({ data: [{ id: 'cus_1' }] }) };
      if (u.endsWith('/payments') && init?.method === 'POST') {
        return { ok: true, json: async () => ({ id: 'pay_cancel_1', status: 'PENDING' }) };
      }
      if (u.includes('/pixQrCode')) return { ok: true, json: async () => ({ payload: 'PIX', encodedImage: 'QR' }) };
      throw new Error(`Gateway não deveria ser consultado para pedido CANCELLED: ${u}`);
    });
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const createRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: { alaId: 'olodum', size: 'M', buyer: VALID_BUYER },
      },
      createRes,
    );
    expect(createRes.statusCode).toBe(200);
    const { orderId, statusToken } = createRes.body as { orderId: string; statusToken: string };

    // Cancela via webhook Asaas
    const cancelWebhook = createMockRes();
    await webhookPaymentHandler(
      {
        method: 'POST',
        headers: { 'asaas-access-token': 'secret_webhook_token_123' },
        body: {
          event: 'PAYMENT_DELETED',
          payment: { id: 'pay_cancel_1', externalReference: orderId, status: 'DELETED' },
        },
      },
      cancelWebhook,
    );
    expect(cancelWebhook.statusCode).toBe(200);
    expect((await getOrderRecord(orderId))?.status).toBe('CANCELLED');

    const callsBeforeStatus = fetchSpy.mock.calls.length;
    const statusRes = createMockRes();
    await checkoutStatusHandler(
      {
        method: 'GET',
        query: { orderId },
        headers: { 'x-order-token': statusToken },
      },
      statusRes,
    );
    expect(statusRes.statusCode).toBe(200);
    expect((statusRes.body as { status: string }).status).toBe('CANCELLED');
    expect(fetchSpy.mock.calls.length).toBe(callsBeforeStatus);
  });

  it('recompõe estoque de forma idempotente quando um pedido PAID recebe estorno (PAYMENT_REFUNDED)', async () => {
    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/customers?')) return { ok: true, json: async () => ({ data: [{ id: 'cus_1' }] }) };
      if (u.endsWith('/payments') && init?.method === 'POST') {
        return { ok: true, json: async () => ({ id: 'pay_refund_1', status: 'PENDING' }) };
      }
      if (u.includes('/pixQrCode')) return { ok: true, json: async () => ({ payload: 'PIX', encodedImage: 'QR' }) };
      throw new Error(`Unexpected fetch: ${u}`);
    }) as unknown as typeof fetch;

    await setStockQuantity('olodum', 'GG', 5);
    const createRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: { items: [{ alaId: 'olodum', size: 'GG', quantity: 2 }], buyer: VALID_BUYER },
      },
      createRes,
    );
    expect(createRes.statusCode).toBe(200);
    const { orderId } = createRes.body as { orderId: string };
    expect((await checkStock('olodum', 'GG', 1)).available).toBe(3);

    // 1) Webhook PAID confirma reserva (quantity 5 -> 3, reserved 2 -> 0)
    const paidRes = createMockRes();
    await webhookPaymentHandler(
      {
        method: 'POST',
        headers: { 'asaas-access-token': 'secret_webhook_token_123' },
        body: {
          event: 'PAYMENT_RECEIVED',
          payment: { id: 'pay_refund_1', externalReference: orderId, status: 'RECEIVED' },
        },
      },
      paidRes,
    );
    expect(paidRes.statusCode).toBe(200);
    expect((await checkStock('olodum', 'GG', 1)).available).toBe(3);

    // 2) Webhook PAYMENT_REFUNDED estorna pedido PAID -> recompõe quantity (3 -> 5)
    const refundRes1 = createMockRes();
    await webhookPaymentHandler(
      {
        method: 'POST',
        headers: { 'asaas-access-token': 'secret_webhook_token_123' },
        body: {
          event: 'PAYMENT_REFUNDED',
          payment: { id: 'pay_refund_1', externalReference: orderId, status: 'REFUNDED' },
        },
      },
      refundRes1,
    );
    expect(refundRes1.statusCode).toBe(200);
    expect((await getOrderRecord(orderId))?.status).toBe('CANCELLED');
    expect((await checkStock('olodum', 'GG', 1)).available).toBe(5);

    // 3) Reenvio duplicado de PAYMENT_REFUNDED não deve duplicar o estoque
    const refundRes2 = createMockRes();
    await webhookPaymentHandler(
      {
        method: 'POST',
        headers: { 'asaas-access-token': 'secret_webhook_token_123' },
        body: {
          event: 'PAYMENT_REFUNDED',
          payment: { id: 'pay_refund_1', externalReference: orderId, status: 'REFUNDED' },
        },
      },
      refundRes2,
    );
    expect(refundRes2.statusCode).toBe(200);
    expect((await checkStock('olodum', 'GG', 1)).available).toBe(5);
  });

  it('usa INFINITEPAY_WEBHOOK_URL quando configurado em createCharge preservando verifyWebhook', async () => {
    process.env.PAYMENT_PROVIDER = 'infinitepay';
    process.env.INFINITEPAY_HANDLE = 'novoimperio';
    process.env.INFINITEPAY_WEBHOOK_TOKEN = 'inf_secret_999';
    process.env.INFINITEPAY_WEBHOOK_URL = 'https://proxy.novoimperio.org.br/infinitepay-hook';

    let sentWebhookUrl = '';
    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/checkout/links')) {
        const parsed = JSON.parse(String(init?.body)) as { webhook_url?: string };
        sentWebhookUrl = parsed.webhook_url ?? '';
        return { ok: true, json: async () => ({ url: 'https://pay.inf/proxy', slug: 'slug_proxy' }) };
      }
      throw new Error(`Unexpected fetch: ${u}`);
    }) as unknown as typeof fetch;

    const createRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: { alaId: 'olodum', size: 'M', buyer: VALID_BUYER },
      },
      createRes,
    );
    expect(createRes.statusCode).toBe(200);
    expect(sentWebhookUrl).toBe('https://proxy.novoimperio.org.br/infinitepay-hook');
  });

  it('expira reservas vencidas via ZSET ni:inventory:res_exp no caminho Redis EVAL e suporta confirmação tardia + estorno', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://mock-upstash.local';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'mock_token';

    const kv = new Map<string, string>();
    const zset = new Map<string, Map<string, number>>();
    const evalScripts: string[] = [];

    const purgeExpiredMock = (expKey: string, nowSec: number) => {
      const members = zset.get(expKey);
      if (!members) return;
      for (const [expId, score] of [...members.entries()]) {
        if (score <= nowSec) {
          const expResKey = `ni:inventory:res:${expId}`;
          const expRaw = kv.get(expResKey);
          if (expRaw) {
            const expRes = JSON.parse(expRaw) as {
              items: Array<{ alaId: string; size: string; quantity: number }>;
              confirmed: boolean;
              expired?: boolean;
            };
            if (!expRes.confirmed && !expRes.expired) {
              for (const item of expRes.items) {
                const invKey = `ni:inventory:${item.alaId}:${item.size}`;
                const invRaw = kv.get(invKey);
                if (invRaw) {
                  const stock = JSON.parse(invRaw) as {
                    alaId: string;
                    size: string;
                    quantity: number;
                    reserved: number;
                  };
                  stock.reserved = Math.max(0, stock.reserved - item.quantity);
                  kv.set(invKey, JSON.stringify(stock));
                }
              }
              expRes.expired = true;
              kv.set(expResKey, JSON.stringify(expRes));
            }
          }
          members.delete(expId);
        }
      }
    };

    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      if (!String(url).endsWith('/pipeline')) {
        throw new Error(`Unexpected fetch: ${url}`);
      }
      const commands = JSON.parse(String(init?.body)) as Array<Array<string | number>>;
      const results = commands.map((cmd) => {
        const op = String(cmd[0]).toUpperCase();
        if (op === 'GET') {
          return { result: kv.get(String(cmd[1])) ?? null };
        }
        if (op === 'SET') {
          kv.set(String(cmd[1]), String(cmd[2]));
          return { result: 'OK' };
        }
        if (op === 'EVAL') {
          const script = String(cmd[1]);
          evalScripts.push(script);
          const numKeys = Number(cmd[2]);
          const keys = cmd.slice(3, 3 + numKeys).map(String);
          const argv = cmd.slice(3 + numKeys);

          // 1) checkStock EVAL
          if (script.includes("return redis.call('GET', invKey)")) {
            purgeExpiredMock(keys[0], Number(argv[0]));
            return { result: kv.get(keys[1]) ?? null };
          }
          // 2) reserveStock EVAL
          if (script.includes("redis.call('ZADD'")) {
            const expKey = keys[0];
            const resKey = keys[1];
            const nowSec = Number(argv[0]);
            const expiresAtSec = Number(argv[1]);
            const items = JSON.parse(String(argv[2])) as Array<{
              alaId: string;
              size: string;
              quantity: number;
              defaultQuantity: number;
            }>;
            const resId = String(argv[3]);

            purgeExpiredMock(expKey, nowSec);
            const loaded = items.map((item, idx) => {
              const key = keys[idx + 2];
              const raw = kv.get(key);
              const stock = raw
                ? (JSON.parse(raw) as { alaId: string; size: string; quantity: number; reserved: number })
                : { alaId: item.alaId, size: item.size, quantity: item.defaultQuantity, reserved: 0 };
              return { key, stock, qty: item.quantity };
            });

            for (const entry of loaded) {
              const available = entry.stock.quantity - entry.stock.reserved;
              if (available < entry.qty) {
                return {
                  result: JSON.stringify({
                    ok: false,
                    error: `Estoque indisponível para ${entry.stock.alaId}/${entry.stock.size}`,
                  }),
                };
              }
            }

            const savedItems = loaded.map((entry) => {
              entry.stock.reserved += entry.qty;
              kv.set(entry.key, JSON.stringify(entry.stock));
              return { alaId: entry.stock.alaId, size: entry.stock.size, quantity: entry.qty };
            });

            kv.set(
              resKey,
              JSON.stringify({
                items: savedItems,
                confirmed: false,
                expired: false,
                expiresAt: expiresAtSec,
              }),
            );
            if (!zset.has(expKey)) zset.set(expKey, new Map());
            zset.get(expKey)!.set(resId, expiresAtSec);
            return { result: JSON.stringify({ ok: true, reservationId: resId }) };
          }
          // 3) confirmReservation EVAL
          if (script.includes('reservation.confirmed = true')) {
            const expKey = keys[0];
            const resKey = keys[1];
            const resId = String(argv[0]);
            zset.get(expKey)?.delete(resId);
            const raw = kv.get(resKey);
            if (!raw) return { result: JSON.stringify({ ok: false, error: 'Reserva não encontrada ou expirada.' }) };
            const reservation = JSON.parse(raw) as {
              items: Array<{ alaId: string; size: string; quantity: number }>;
              confirmed: boolean;
              expired?: boolean;
            };
            if (reservation.confirmed) return { result: JSON.stringify({ ok: true }) };
            for (const item of reservation.items) {
              const invKey = `ni:inventory:${item.alaId}:${item.size}`;
              const invRaw = kv.get(invKey);
              if (!invRaw) return { result: JSON.stringify({ ok: false, error: 'Estoque corrompido' }) };
              const stock = JSON.parse(invRaw) as { alaId: string; size: string; quantity: number; reserved: number };
              if (!reservation.expired) {
                stock.reserved = Math.max(0, stock.reserved - item.quantity);
              }
              stock.quantity = Math.max(0, stock.quantity - item.quantity);
              kv.set(invKey, JSON.stringify(stock));
            }
            reservation.confirmed = true;
            kv.set(resKey, JSON.stringify(reservation));
            return { result: JSON.stringify({ ok: true }) };
          }
          // 4) restockConfirmedReservation EVAL
          if (script.includes('reservation.restocked = true')) {
            const expKey = keys[0];
            const resKey = keys[1];
            const resId = String(argv[0]);
            zset.get(expKey)?.delete(resId);
            const raw = kv.get(resKey);
            if (!raw) return { result: JSON.stringify({ ok: false, error: 'Reserva confirmada não encontrada para estorno.' }) };
            const reservation = JSON.parse(raw) as {
              items: Array<{ alaId: string; size: string; quantity: number }>;
              confirmed: boolean;
              restocked?: boolean;
            };
            if (reservation.restocked) return { result: JSON.stringify({ ok: true }) };
            if (!reservation.confirmed) return { result: JSON.stringify({ ok: false, error: 'Reserva não foi confirmada.' }) };
            for (const item of reservation.items) {
              const invKey = `ni:inventory:${item.alaId}:${item.size}`;
              const invRaw = kv.get(invKey);
              if (invRaw) {
                const stock = JSON.parse(invRaw) as { alaId: string; size: string; quantity: number; reserved: number };
                stock.quantity += item.quantity;
                kv.set(invKey, JSON.stringify(stock));
              }
            }
            reservation.restocked = true;
            kv.set(resKey, JSON.stringify(reservation));
            return { result: JSON.stringify({ ok: true }) };
          }
        }
        throw new Error(`Unsupported mock Redis command: ${op}`);
      });

      return { ok: true, json: async () => results };
    }) as unknown as typeof fetch;

    const baseNowMs = 1_800_000_000_000;
    const nowSpy = vi.spyOn(Date, 'now').mockReturnValue(baseNowMs);

    await setStockQuantity('olodum', 'M', 4);
    const res1 = await reserveStock([{ alaId: 'olodum', size: 'M', quantity: 3 }]);
    expect(res1.ok).toBe(true);
    expect(res1.reservationId).toBeTruthy();
    expect(zset.get('ni:inventory:res_exp')?.has(res1.reservationId!)).toBe(true);
    expect((await checkStock('olodum', 'M', 1)).available).toBe(1);

    // Avança o relógio além dos 30 minutos (1801s): checkStock purga a reserva expirada e recompõe available para 4
    nowSpy.mockReturnValue(baseNowMs + 1801 * 1000);
    const afterExpiry = await checkStock('olodum', 'M', 4);
    expect(afterExpiry.ok).toBe(true);
    expect(afterExpiry.available).toBe(4);
    expect(zset.get('ni:inventory:res_exp')?.size).toBe(0);

    // Novo comprador reserva 2 unidades após expiração da primeira
    const res2 = await reserveStock([{ alaId: 'olodum', size: 'M', quantity: 2 }]);
    expect(res2.ok).toBe(true);
    expect((await checkStock('olodum', 'M', 1)).available).toBe(2);

    // Pagamento tardio da reserva expirada res1 (3 unidades): deduz quantity (4 -> 1) SEM decrementar reserved (continua 2 da res2!)
    const lateConfirm = await confirmReservation(res1.reservationId!);
    expect(lateConfirm.ok).toBe(true);
    const rawStockAfterLate = JSON.parse(kv.get('ni:inventory:olodum:M')!) as {
      quantity: number;
      reserved: number;
    };
    expect(rawStockAfterLate.quantity).toBe(1);
    expect(rawStockAfterLate.reserved).toBe(2);

    // Estorno idempotente da reserva confirmada res1 devolve 3 unidades apenas uma vez (1 -> 4)
    expect((await restockConfirmedReservation(res1.reservationId!)).ok).toBe(true);
    expect((await restockConfirmedReservation(res1.reservationId!)).ok).toBe(true);
    const rawStockAfterRestock = JSON.parse(kv.get('ni:inventory:olodum:M')!) as {
      quantity: number;
      reserved: number;
    };
    expect(rawStockAfterRestock.quantity).toBe(4);
    expect(rawStockAfterRestock.reserved).toBe(2);

    // Confirma que os Lua scripts reais usam ZRANGEBYSCORE e ZADD no ZSET
    expect(evalScripts.some((s) => s.includes("ZRANGEBYSCORE"))).toBe(true);
    expect(evalScripts.some((s) => s.includes("ZADD"))).toBe(true);
  });

  it('rejeita incompatibilidade entre ASAAS_ENV e o prefixo da ASAAS_API_KEY antes de chamar fetch', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    process.env.ASAAS_ENV = 'production';
    process.env.ASAAS_API_KEY = '$aact_hmlg_sandbox_key_123';
    const prodMismatch = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: { alaId: 'olodum', size: 'M', buyer: VALID_BUYER },
      },
      prodMismatch,
    );
    expect(prodMismatch.statusCode).toBe(500);
    expect(fetchSpy).not.toHaveBeenCalled();

    process.env.ASAAS_ENV = 'sandbox';
    process.env.ASAAS_API_KEY = '$aact_prod_live_key_123';
    const sandboxMismatch = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: { alaId: 'olodum', size: 'M', buyer: VALID_BUYER },
      },
      sandboxMismatch,
    );
    expect(sandboxMismatch.statusCode).toBe(500);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('normaliza telefone DDI 55, filtra e-mail inválido opcional e limita descrição Asaas a 500 chars', async () => {
    expect(normalizeAsaasMobilePhone('+55 (27) 99703-0982')).toBe('27997030982');
    expect(normalizeAsaasMobilePhone('27997030982')).toBe('27997030982');
    expect(normalizeAsaasMobilePhone('552732221111')).toBe('2732221111');

    const longPayload = buildAsaasChargePayload('cus_1', {
      orderId: 'ord_long',
      protocol: 'NI2027-ABCD1234',
      description: 'X'.repeat(600),
      amountBrl: 200,
      method: 'PIX',
      installments: 1,
      buyer: VALID_BUYER,
    });
    expect(String(longPayload.description).length).toBeLessThanOrEqual(500);
    expect(String(longPayload.description).endsWith('...')).toBe(true);

    let capturedCustomerBody: Record<string, unknown> | undefined;
    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/customers?')) return { ok: true, json: async () => ({ data: [] }) };
      if (u.endsWith('/customers') && init?.method === 'POST') {
        capturedCustomerBody = JSON.parse(String(init.body)) as Record<string, unknown>;
        return { ok: true, json: async () => ({ id: 'cus_new_1' }) };
      }
      if (u.endsWith('/payments') && init?.method === 'POST') {
        return { ok: true, json: async () => ({ id: 'pay_norm_1', status: 'PENDING' }) };
      }
      if (u.includes('/pixQrCode')) {
        return { ok: true, json: async () => ({ payload: 'PIX', encodedImage: 'QR' }) };
      }
      throw new Error(`Unexpected fetch: ${u}`);
    }) as unknown as typeof fetch;

    await asaasProvider.createCharge({
      orderId: 'ord_norm_1',
      protocol: 'NI2027-NORM1',
      description: 'Ala 13',
      amountBrl: 200,
      method: 'PIX',
      installments: 1,
      buyer: {
        name: 'Maria',
        cpf: '52998224725',
        whatsapp: '5527998887766',
        email: 'email-invalido-sem-arroba',
      },
    });
    expect(capturedCustomerBody?.mobilePhone).toBe('27998887766');
    expect(capturedCustomerBody?.email).toBeUndefined();

    await asaasProvider.createCharge({
      orderId: 'ord_norm_2',
      protocol: 'NI2027-NORM2',
      description: 'Ala 13',
      amountBrl: 200,
      method: 'PIX',
      installments: 1,
      buyer: {
        name: 'Maria',
        cpf: '52998224725',
        whatsapp: '27998887766',
        email: '  maria@imperio.org  ',
      },
    });
    expect(capturedCustomerBody?.email).toBe('maria@imperio.org');
  });

  it('envia installmentCount + totalValue no cartão 3x e usa confirmedDate quando paymentDate é null', async () => {
    let sentPaymentBody: Record<string, unknown> | undefined;
    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/customers?')) return { ok: true, json: async () => ({ data: [{ id: 'cus_1' }] }) };
      if (u.endsWith('/payments') && init?.method === 'POST') {
        sentPaymentBody = JSON.parse(String(init.body)) as Record<string, unknown>;
        return {
          ok: true,
          json: async () => ({
            id: 'pay_cc_1',
            status: 'PENDING',
            invoiceUrl: 'https://www.asaas.com/i/pay_cc_1',
          }),
        };
      }
      if (u.includes('/payments/pay_cc_1')) {
        return {
          ok: true,
          json: async () => ({
            id: 'pay_cc_1',
            status: 'CONFIRMED',
            paymentDate: null,
            confirmedDate: '2026-12-03',
          }),
        };
      }
      throw new Error(`Unexpected fetch: ${u}`);
    }) as unknown as typeof fetch;

    const created = await asaasProvider.createCharge({
      orderId: 'ord_cc_1',
      protocol: 'NI2027-CC3X',
      description: '1x ALA 13',
      amountBrl: 200,
      method: 'CREDIT_CARD',
      installments: 3,
      buyer: VALID_BUYER,
    });
    expect(sentPaymentBody?.installmentCount).toBe(3);
    expect(sentPaymentBody?.totalValue).toBe(200);
    expect(sentPaymentBody?.value).toBeUndefined();
    expect(created.checkoutUrl).toBe('https://www.asaas.com/i/pay_cc_1');

    const status = await asaasProvider.getChargeStatus('pay_cc_1');
    expect(status.status).toBe('PAID');
    expect(status.paidAt).toBe('2026-12-03');
  });

  it('rejeita paymentMethod antigo não suportado (HTTP 400) informando os métodos aceitos', async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const legacyMethod = ['BOL', 'ETO'].join('');
    const res = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: { alaId: 'olodum', size: 'M', paymentMethod: legacyMethod, buyer: VALID_BUYER },
      },
      res,
    );
    expect(res.statusCode).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(JSON.stringify(res.body)).toContain('Dinheiro (na retirada)');
  });

  it('cria reserva em Dinheiro (CASH) sem chamar Asaas, confirma estoque, não conta KPI paid e faz short-circuit em status', async () => {
    const fetchSpy = vi.fn();
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    await setStockQuantity('olodum', 'G', 5);
    const createRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: {
          items: [{ alaId: 'olodum', size: 'G', quantity: 2 }],
          paymentMethod: 'CASH',
          sessionId: 'sess_cash',
          buyer: VALID_BUYER,
        },
      },
      createRes,
    );
    expect(createRes.statusCode).toBe(200);
    expect(fetchSpy).not.toHaveBeenCalled();

    const body = createRes.body as {
      orderId: string;
      protocol: string;
      statusToken: string;
      provider: string;
      method: string;
      status: string;
      amountBrl: number;
      expiresInMinutes: number;
    };
    expect(body.provider).toBe('quadra');
    expect(body.method).toBe('CASH');
    expect(body.status).toBe('RESERVED');
    expect(body.amountBrl).toBe(400);
    expect(body.expiresInMinutes).toBe(0);

    // Estoque deve permanecer deduzido (5 -> 3) sem expirar
    expect((await checkStock('olodum', 'G', 1)).available).toBe(3);

    // Deve registrar charge_created, mas NÃO deve registrar paid (pagamento presencial na quadra)
    const kpiData = await readWindowKpiData(7);
    expect(kpiData.events.filter((e) => e.type === 'charge_created')).toHaveLength(1);
    expect(kpiData.events.filter((e) => e.type === 'paid')).toHaveLength(0);

    // /api/checkout/status faz short-circuit com RESERVED sem consultar gateway
    const statusRes = createMockRes();
    await checkoutStatusHandler(
      {
        method: 'GET',
        query: { orderId: body.orderId },
        headers: { 'x-order-token': body.statusToken },
      },
      statusRes,
    );
    expect(statusRes.statusCode).toBe(200);
    expect((statusRes.body as { status: string; provider: string }).status).toBe('RESERVED');
    expect((statusRes.body as { status: string; provider: string }).provider).toBe('quadra');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('faz retry em /pixQrCode e cai para invoiceUrl se o QR Pix falhar duas vezes', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let pixAttempts = 0;
    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/customers?')) return { ok: true, json: async () => ({ data: [{ id: 'cus_1' }] }) };
      if (u.endsWith('/payments') && init?.method === 'POST') {
        return {
          ok: true,
          json: async () => ({
            id: 'pay_pix_retry',
            status: 'PENDING',
            invoiceUrl: 'https://www.asaas.com/i/pay_pix_retry',
          }),
        };
      }
      if (u.includes('/pixQrCode')) {
        pixAttempts += 1;
        if (pixAttempts === 1) {
          return { ok: false, status: 503, text: async () => 'Retry me' };
        }
        return { ok: true, json: async () => ({ payload: 'PIX_RETRY_OK', encodedImage: 'QR_OK' }) };
      }
      throw new Error(`Unexpected fetch: ${u}`);
    }) as unknown as typeof fetch;

    const retried = await asaasProvider.createCharge({
      orderId: 'ord_pix_retry',
      protocol: 'NI2027-PIX1',
      description: '1x ALA 13',
      amountBrl: 200,
      method: 'PIX',
      installments: 1,
      buyer: VALID_BUYER,
    });
    expect(pixAttempts).toBe(2);
    expect(retried.pixPayload).toBe('PIX_RETRY_OK');
    expect(retried.pixQrCodeBase64).toBe('QR_OK');

    // Se falhar 2 vezes, retorna checkoutUrl (invoiceUrl) sem criar cobrança órfã com erro 500
    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/customers?')) return { ok: true, json: async () => ({ data: [{ id: 'cus_1' }] }) };
      if (u.endsWith('/payments') && init?.method === 'POST') {
        return {
          ok: true,
          json: async () => ({
            id: 'pay_pix_fallback',
            status: 'PENDING',
            invoiceUrl: 'https://www.asaas.com/i/pay_pix_fallback',
          }),
        };
      }
      if (u.includes('/pixQrCode')) {
        return { ok: false, status: 502, text: async () => 'Down' };
      }
      throw new Error(`Unexpected fetch: ${u}`);
    }) as unknown as typeof fetch;

    const fallbackRes = await asaasProvider.createCharge({
      orderId: 'ord_pix_fb',
      protocol: 'NI2027-PIX2',
      description: '1x ALA 13',
      amountBrl: 200,
      method: 'PIX',
      installments: 1,
      buyer: VALID_BUYER,
    });
    expect(fallbackRes.pixPayload).toBeUndefined();
    expect(fallbackRes.checkoutUrl).toBe('https://www.asaas.com/i/pay_pix_fallback');
  });

  it('aceita token de webhook Asaas com espaços extras e trata PAYMENT_CONFIRMED e PAYMENT_OVERDUE', async () => {
    process.env.ASAAS_WEBHOOK_TOKEN = '  secret_webhook_token_123  ';
    globalThis.fetch = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes('/customers?')) return { ok: true, json: async () => ({ data: [{ id: 'cus_1' }] }) };
      if (u.includes('/pixQrCode')) return { ok: true, json: async () => ({ payload: 'p', encodedImage: 'q' }) };
      return { ok: true, json: async () => ({ id: 'pay_ev_1', status: 'PENDING' }) };
    }) as unknown as typeof fetch;

    const createRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: { alaId: 'olodum', size: 'M', buyer: VALID_BUYER },
      },
      createRes,
    );
    const { orderId } = createRes.body as { orderId: string };

    const overdueRes = createMockRes();
    await webhookPaymentHandler(
      {
        method: 'POST',
        headers: { 'asaas-access-token': ' secret_webhook_token_123 ' },
        body: {
          event: 'PAYMENT_OVERDUE',
          payment: { id: 'pay_ev_1', externalReference: orderId, status: 'OVERDUE' },
        },
      },
      overdueRes,
    );
    expect(overdueRes.statusCode).toBe(200);
    expect((await getOrderRecord(orderId))?.status).toBe('OVERDUE');

    const confirmedRes = createMockRes();
    await webhookPaymentHandler(
      {
        method: 'POST',
        headers: { 'asaas-access-token': 'secret_webhook_token_123' },
        body: {
          event: 'PAYMENT_CONFIRMED',
          payment: {
            id: 'pay_ev_1',
            externalReference: orderId,
            status: 'CONFIRMED',
            confirmedDate: '2026-12-03',
          },
        },
      },
      confirmedRes,
    );
    expect(confirmedRes.statusCode).toBe(200);
    expect((await getOrderRecord(orderId))?.status).toBe('PAID');
    expect((await getOrderRecord(orderId))?.paidAt).toBe('2026-12-03');
  });

  it('valida estoque PP e P exclusivamente para Amigos do Império e rejeita nas demais alas', async () => {
    const amigosPP = await checkStock('amigos-do-imperio', 'PP', 1);
    const amigosP = await checkStock('amigos-do-imperio', 'P', 1);
    expect(amigosPP.ok).toBe(true);
    expect(amigosPP.available).toBe(25);
    expect(amigosP.ok).toBe(true);
    expect(amigosP.available).toBe(25);

    const olodumPP = await checkStock('olodum', 'PP', 1);
    const olodumP = await checkStock('olodum', 'P', 1);
    expect(olodumPP.ok).toBe(false);
    expect(olodumP.ok).toBe(false);
  });

  it('aplica cupom OBRIGADO25 (R$ 25 fixo) em ala numerada no Asaas, persiste no pedido e rejeita na Ala Amigos do Império', async () => {
    let sentAsaasValue: number | undefined;
    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/customers?')) {
        return { ok: true, json: async () => ({ data: [{ id: 'cus_cupom_1' }] }) };
      }
      if (u.endsWith('/payments') && init?.method === 'POST') {
        const payload = JSON.parse(String(init.body)) as { value?: number };
        sentAsaasValue = payload.value;
        return { ok: true, json: async () => ({ id: 'pay_cupom_1', status: 'PENDING' }) };
      }
      if (u.includes('/pixQrCode')) {
        return { ok: true, json: async () => ({ payload: 'PIX_CUPOM', encodedImage: 'QR_CUPOM' }) };
      }
      throw new Error(`Unexpected fetch: ${u}`);
    }) as unknown as typeof fetch;

    const okRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: { 'idempotency-key': 'idem-cupom-1' },
        body: {
          alaId: 'olodum',
          size: 'M',
          couponCode: ' obrigado25 ',
          paymentMethod: 'PIX',
          buyer: VALID_BUYER,
        },
      },
      okRes,
    );
    expect(okRes.statusCode).toBe(200);
    expect(sentAsaasValue).toBe(175);

    const body = okRes.body as {
      orderId: string;
      amountBrl: number;
      subtotalBrl: number;
      discountBrl: number;
      couponCode: string;
    };
    expect(body.amountBrl).toBe(175);
    expect(body.subtotalBrl).toBe(200);
    expect(body.discountBrl).toBe(25);
    expect(body.couponCode).toBe('OBRIGADO25');

    const stored = await getOrderRecord(body.orderId);
    expect(stored?.amountBrl).toBe(175);
    expect(stored?.subtotalBrl).toBe(200);
    expect(stored?.discountBrl).toBe(25);
    expect(stored?.couponCode).toBe('OBRIGADO25');

    // Reusing same Idempotency-Key without coupon must fail with 409 Conflict
    const conflictRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: { 'idempotency-key': 'idem-cupom-1' },
        body: {
          alaId: 'olodum',
          size: 'M',
          paymentMethod: 'PIX',
          buyer: VALID_BUYER,
        },
      },
      conflictRes,
    );
    expect(conflictRes.statusCode).toBe(409);

    // Amigos do Império without magic token -> 403 and never calls gateway
    const callsBeforeAmigos = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.length;
    const amigosRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: {
          alaId: 'amigos-do-imperio',
          size: 'M',
          paymentMethod: 'PIX',
          buyer: VALID_BUYER,
        },
      },
      amigosRes,
    );
    expect(amigosRes.statusCode).toBe(403);
    expect(JSON.stringify(amigosRes.body)).toContain('exclusivamente através do link oficial');
    expect((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.length).toBe(callsBeforeAmigos);

    // Amigos do Império with valid magic token + OBRIGADO25 -> 400 rejecting coupon
    const amigosCouponRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: { 'x-magic-token': DEFAULT_AMIGOS_MAGIC_TOKEN },
        body: {
          alaId: 'amigos-do-imperio',
          size: 'M',
          couponCode: 'OBRIGADO25',
          paymentMethod: 'PIX',
          buyer: VALID_BUYER,
        },
      },
      amigosCouponRes,
    );
    expect(amigosCouponRes.statusCode).toBe(400);
    expect(JSON.stringify(amigosCouponRes.body)).toContain('Amigos do Império');
    expect((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.length).toBe(callsBeforeAmigos);

    // CASH reservation with 2 numbered alas -> fixed R$ 25 off (400 -> 375)
    const cashRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: {
          items: [
            { alaId: 'olodum', size: 'G', quantity: 1 },
            { alaId: 'migrantes-da-esperanca', size: 'M', quantity: 1 },
          ],
          couponCode: 'OBRIGADO25',
          paymentMethod: 'CASH',
          buyer: VALID_BUYER,
        },
      },
      cashRes,
    );
    expect(cashRes.statusCode).toBe(200);
    const cashBody = cashRes.body as { status: string; amountBrl: number; discountBrl: number };
    expect(cashBody.status).toBe('RESERVED');
    expect(cashBody.amountBrl).toBe(375);
    expect(cashBody.discountBrl).toBe(25);
  });

  it('valida POST /api/checkout/magic-access e respeita AMIGOS_MAGIC_LINK_TOKEN', async () => {
    const getRes = createMockRes();
    await magicAccessHandler({ method: 'GET', headers: {} }, getRes);
    expect(getRes.statusCode).toBe(405);

    const missingRes = createMockRes();
    await magicAccessHandler({ method: 'POST', headers: {}, body: {} }, missingRes);
    expect(missingRes.statusCode).toBe(403);

    const wrongRes = createMockRes();
    await magicAccessHandler(
      { method: 'POST', headers: { 'x-magic-token': 'token-incorreto' }, body: {} },
      wrongRes,
    );
    expect(wrongRes.statusCode).toBe(403);

    const okRes = createMockRes();
    await magicAccessHandler(
      { method: 'POST', headers: { 'x-magic-token': DEFAULT_AMIGOS_MAGIC_TOKEN }, body: {} },
      okRes,
    );
    expect(okRes.statusCode).toBe(200);
    expect(okRes.body).toEqual({ ok: true, alaId: 'amigos-do-imperio' });

    const prevToken = process.env.AMIGOS_MAGIC_LINK_TOKEN;
    process.env.AMIGOS_MAGIC_LINK_TOKEN = 'custom-secret-token-2027';
    try {
      const oldDenied = createMockRes();
      await magicAccessHandler(
        { method: 'POST', headers: { 'x-magic-token': DEFAULT_AMIGOS_MAGIC_TOKEN }, body: {} },
        oldDenied,
      );
      expect(oldDenied.statusCode).toBe(403);

      const customOk = createMockRes();
      await magicAccessHandler(
        { method: 'POST', headers: { 'x-magic-token': 'custom-secret-token-2027' }, body: {} },
        customOk,
      );
      expect(customOk.statusCode).toBe(200);
      expect(customOk.body).toEqual({ ok: true, alaId: 'amigos-do-imperio' });
    } finally {
      if (prevToken === undefined) {
        delete process.env.AMIGOS_MAGIC_LINK_TOKEN;
      } else {
        process.env.AMIGOS_MAGIC_LINK_TOKEN = prevToken;
      }
    }
  });

  it('permite compra da Ala Amigos do Império com x-magic-token válido em Pix, Cartão 3x, Dinheiro e aplica cupom DESCONTO25 (25%) apenas nas alas numeradas', async () => {
    const asaasPayloads: Array<Record<string, unknown>> = [];
    let paymentSeq = 0;

    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/customers?')) {
        return { ok: true, json: async () => ({ data: [{ id: 'cus_amigos_1' }] }) };
      }
      if (u.endsWith('/payments') && init?.method === 'POST') {
        paymentSeq += 1;
        const payload = JSON.parse(String(init.body)) as Record<string, unknown>;
        asaasPayloads.push(payload);
        return {
          ok: true,
          json: async () => ({
            id: `pay_amigos_${paymentSeq}`,
            status: 'PENDING',
            invoiceUrl: `https://sandbox.asaas.com/i/amigos_${paymentSeq}`,
          }),
        };
      }
      if (u.includes('/pixQrCode')) {
        return {
          ok: true,
          json: async () => ({ payload: '000201PIXAMIGOS', encodedImage: 'QR_AMIGOS_B64' }),
        };
      }
      throw new Error(`Unexpected fetch: ${u}`);
    }) as unknown as typeof fetch;

    // 1) PIX (tamanho PP, R$ 180)
    const pixRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {
          'x-magic-token': DEFAULT_AMIGOS_MAGIC_TOKEN,
          'idempotency-key': 'idem-amigos-pix',
        },
        body: {
          alaId: 'amigos-do-imperio',
          size: 'PP',
          paymentMethod: 'PIX',
          buyer: VALID_BUYER,
        },
      },
      pixRes,
    );
    expect(pixRes.statusCode).toBe(200);
    const pixBody = pixRes.body as {
      amountBrl: number;
      method: string;
      pixPayload?: string;
      checkoutUrl?: string;
    };
    expect(pixBody.amountBrl).toBe(180);
    expect(pixBody.method).toBe('PIX');
    expect(pixBody.pixPayload).toBe('000201PIXAMIGOS');
    expect(pixBody.checkoutUrl).toBe('https://sandbox.asaas.com/i/amigos_1');
    expect(asaasPayloads[0]).toMatchObject({ billingType: 'PIX', value: 180 });

    // 2) CREDIT_CARD 3x (tamanho P, R$ 180)
    const cardRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {
          'x-magic-token': DEFAULT_AMIGOS_MAGIC_TOKEN,
          'idempotency-key': 'idem-amigos-card',
        },
        body: {
          alaId: 'amigos-do-imperio',
          size: 'P',
          paymentMethod: 'CREDIT_CARD',
          installments: 3,
          buyer: VALID_BUYER,
        },
      },
      cardRes,
    );
    expect(cardRes.statusCode).toBe(200);
    const cardBody = cardRes.body as {
      amountBrl: number;
      method: string;
      checkoutUrl?: string;
    };
    expect(cardBody.amountBrl).toBe(180);
    expect(cardBody.method).toBe('CREDIT_CARD');
    expect(cardBody.checkoutUrl).toBe('https://sandbox.asaas.com/i/amigos_2');
    expect(asaasPayloads[1]).toMatchObject({
      billingType: 'CREDIT_CARD',
      installmentCount: 3,
      totalValue: 180,
    });

    // 3) CASH (tamanho M, R$ 180)
    const cashRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {
          'x-magic-token': DEFAULT_AMIGOS_MAGIC_TOKEN,
          'idempotency-key': 'idem-amigos-cash',
        },
        body: {
          alaId: 'amigos-do-imperio',
          size: 'M',
          paymentMethod: 'CASH',
          buyer: VALID_BUYER,
        },
      },
      cashRes,
    );
    expect(cashRes.statusCode).toBe(200);
    const cashBody = cashRes.body as { status: string; amountBrl: number; method: string };
    expect(cashBody.status).toBe('RESERVED');
    expect(cashBody.amountBrl).toBe(180);
    expect(cashBody.method).toBe('CASH');

    // 4) DESCONTO25 na Ala Amigos do Império (mesmo com x-magic-token válido) -> 400 e não chama gateway
    const callsBeforeAmigosDesc25 = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.length;
    const amigosDesc25Res = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {
          'x-magic-token': DEFAULT_AMIGOS_MAGIC_TOKEN,
          'idempotency-key': 'idem-amigos-desc25',
        },
        body: {
          alaId: 'amigos-do-imperio',
          size: 'G',
          couponCode: ' desconto25 ',
          paymentMethod: 'PIX',
          buyer: VALID_BUYER,
        },
      },
      amigosDesc25Res,
    );
    expect(amigosDesc25Res.statusCode).toBe(400);
    expect(JSON.stringify(amigosDesc25Res.body)).toContain('Amigos do Império');
    expect((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.length).toBe(
      callsBeforeAmigosDesc25,
    );

    // 5) Cupom antigo DESCONTO50 rejeitado com 400
    const oldDesc50Res = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: { 'idempotency-key': 'idem-olodum-desc50-old' },
        body: {
          alaId: 'olodum',
          size: 'M',
          couponCode: 'DESCONTO50',
          paymentMethod: 'CASH',
          buyer: VALID_BUYER,
        },
      },
      oldDesc50Res,
    );
    expect(oldDesc50Res.statusCode).toBe(400);
    expect(JSON.stringify(oldDesc50Res.body)).toContain('inválido');

    // 6) DESCONTO25 em 1 ala numerada -> 25% de R$ 200 = R$ 50 -> R$ 150
    const numberedDesc25Res = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: { 'idempotency-key': 'idem-olodum-desc25' },
        body: {
          alaId: 'olodum',
          size: 'M',
          couponCode: 'DESCONTO25',
          paymentMethod: 'CASH',
          buyer: VALID_BUYER,
        },
      },
      numberedDesc25Res,
    );
    expect(numberedDesc25Res.statusCode).toBe(200);
    const numberedDesc25Body = numberedDesc25Res.body as {
      status: string;
      amountBrl: number;
      discountBrl: number;
      couponCode: string;
    };
    expect(numberedDesc25Body.status).toBe('RESERVED');
    expect(numberedDesc25Body.amountBrl).toBe(150);
    expect(numberedDesc25Body.discountBrl).toBe(50);
    expect(numberedDesc25Body.couponCode).toBe('DESCONTO25');

    // 7) DESCONTO25 em 2 alas numeradas -> 25% de R$ 400 = R$ 100 -> R$ 300
    const multiDesc25Res = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: { 'idempotency-key': 'idem-multi-desc25' },
        body: {
          items: [
            { alaId: 'olodum', size: 'G', quantity: 1 },
            { alaId: 'migrantes-da-esperanca', size: 'M', quantity: 1 },
          ],
          couponCode: 'desconto25',
          paymentMethod: 'CASH',
          buyer: VALID_BUYER,
        },
      },
      multiDesc25Res,
    );
    expect(multiDesc25Res.statusCode).toBe(200);
    const multiDesc25Body = multiDesc25Res.body as {
      status: string;
      amountBrl: number;
      discountBrl: number;
      couponCode: string;
    };
    expect(multiDesc25Body.status).toBe('RESERVED');
    expect(multiDesc25Body.amountBrl).toBe(300);
    expect(multiDesc25Body.discountBrl).toBe(100);
    expect(multiDesc25Body.couponCode).toBe('DESCONTO25');
  });
});
