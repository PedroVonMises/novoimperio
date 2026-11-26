import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import checkoutCreateHandler from '../api/checkout/create.js';
import checkoutStatusHandler from '../api/checkout/status.js';
import webhookPaymentHandler, { mapWebhookStatus } from '../api/webhooks/payment.js';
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
  initializeInventoryFromCatalog,
  resetInventoryStoreForTests,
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

  it('bloqueia com 429 quando o mesmo IP excede o rate limit de criação de checkout', async () => {
    // Rate limit: 15 requisições por IP a cada 5 minutos; o 16º recebe 429 antes de ler o corpo.
    for (let i = 0; i < 15; i += 1) {
      const res = createMockRes();
      await checkoutCreateHandler(
        {
          method: 'POST',
          headers: {},
          body: { alaId: 'grafite-do-morro', size: 'M', buyer: { cpf: '11111111111' } },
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
          items: [{ alaId: 'grafite-do-morro', size: 'G', quantity: 2 }],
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
        body: { alaId: 'grafite-do-morro', size: 'M', buyer: { name: 'A', cpf: '52998224725', whatsapp: '279' } },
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
        body: { alaId: 'baianas-guardias', size: 'P', buyer: VALID_BUYER },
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

    const beforeStock = await checkStock('grafite-do-morro', 'G', 1);
    const res = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: { items: [{ alaId: 'grafite-do-morro', size: 'G', quantity: 2 }], buyer: VALID_BUYER },
      },
      res,
    );

    expect(res.statusCode).toBe(500);
    expect(orderPersistedBeforeGateway).toBe(true);
    expect((await getOrderRecord(capturedOrderId))?.status).toBe('CANCELLED');
    const afterStock = await checkStock('grafite-do-morro', 'G', 1);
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
      body: { items: [{ alaId: 'grafite-do-morro', size: 'M', quantity: 1 }], paymentMethod: 'PIX', buyer: VALID_BUYER },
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
        body: { items: [{ alaId: 'grafite-do-morro', size: 'P', quantity: 1 }], buyer: VALID_BUYER },
      },
      explicit1,
    );
    expect(explicit1.statusCode).toBe(200);

    const explicitConflict = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: { 'idempotency-key': 'explicit-fp-1' },
        body: { items: [{ alaId: 'corte-imperiana-70', size: 'GG', quantity: 1 }], buyer: VALID_BUYER },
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
    await setStockQuantity('grafite-do-morro', 'P', 1);
    const overRes = createMockRes();
    await checkoutCreateHandler(
      {
        method: 'POST',
        headers: {},
        body: {
          items: [
            { alaId: 'grafite-do-morro', size: 'P', quantity: 1, participantName: 'Ana' },
            { alaId: 'grafite-do-morro', size: 'P', quantity: 1, participantName: 'Bia' },
          ],
          buyer: VALID_BUYER,
        },
      },
      overRes,
    );
    expect(overRes.statusCode).toBe(409);
    expect(JSON.stringify(overRes.body)).toContain('Estoque indisponível');
  });
});
