import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import adminAuthHandler from '../api/admin/auth.js';
import adminOrdersHandler from '../api/admin/orders.js';
import checkoutCreateHandler from '../api/checkout/create.js';
import checkoutStatusHandler from '../api/checkout/status.js';
import {
  createAdminSession,
  decryptCpfFromStorage,
  encryptCpfForStorage,
  resetAdminAuthStateForTests,
} from '../api/_lib/adminAuth.js';
import { buildAdminOrdersReport, type AdminOrdersResponseDto } from '../api/_lib/adminOrders.js';
import type { ServerlessRes } from '../api/_lib/http.js';
import {
  initializeInventoryFromCatalog,
  resetInventoryStoreForTests,
} from '../api/_lib/inventoryStore.js';
import { resetKpiStoreForTests } from '../api/_lib/kpiStore.js';
import {
  getOrderRecord,
  listAllOrderRecords,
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

function extractSetCookieHeader(res: MockResponse): string {
  const raw = res.headers['set-cookie'];
  if (Array.isArray(raw)) return raw[raw.length - 1] ?? '';
  return typeof raw === 'string' ? raw : '';
}

function extractCookiePair(setCookieHeader: string): string {
  return setCookieHeader.split(';')[0]?.trim() ?? '';
}

const VALID_ADMIN_KEY = 'NovoImperioAdminKey_2027_StrongSecret!';
const VALID_PII_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

const SAME_ORIGIN_HEADERS = {
  host: 'novoimperio.org',
  origin: 'https://novoimperio.org',
  referer: 'https://novoimperio.org/admin/',
  'sec-fetch-site': 'same-origin',
  'x-forwarded-proto': 'https',
};

const VALID_BUYER = {
  name: 'Joao Carlos da Silva',
  cpf: '52998224725',
  whatsapp: '27998887766',
  email: 'joao@novoimperio.org.br',
};

function makeOrder(overrides: Partial<OrderRecord> & { orderId: string; protocol: string }): OrderRecord {
  const now = overrides.createdAt ?? '2026-12-10T15:00:00.000Z';
  return {
    orderId: overrides.orderId,
    protocol: overrides.protocol,
    statusToken: overrides.statusToken ?? `secret_status_token_${overrides.orderId}`,
    provider: overrides.provider ?? 'asaas',
    providerChargeId: overrides.providerChargeId ?? `pay_${overrides.orderId}`,
    method: overrides.method ?? 'PIX',
    status: overrides.status ?? 'PAID',
    amountBrl: overrides.amountBrl ?? 200,
    subtotalBrl: overrides.subtotalBrl ?? overrides.amountBrl ?? 200,
    discountBrl: overrides.discountBrl ?? 0,
    couponCode: overrides.couponCode,
    items: overrides.items ?? [
      {
        alaId: 'migrantes-da-esperanca',
        code: 'ALA 03',
        title: 'Migrantes da Esperança',
        size: 'M',
        quantity: 1,
        unitPriceBrl: 200,
        subtotalBrl: 200,
      },
    ],
    buyer: overrides.buyer,
    referralCode: overrides.referralCode,
    description: overrides.description ?? '1x ALA 03 Migrantes da Esperança [M]',
    paidAt: overrides.paidAt,
    createdAt: now,
    updatedAt: overrides.updatedAt ?? now,
  };
}

describe('admin security, session revocation, PII encryption & orders reports', () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    process.env = { ...originalEnv };
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    delete process.env.VERCEL_ENV;
    delete process.env.ADMIN_API_KEY;
    delete process.env.ADMIN_SESSION_SECRET;
    delete process.env.ADMIN_ALLOWED_OPERATORS;
    delete process.env.ORDER_PII_ENCRYPTION_KEY;
    process.env.NODE_ENV = 'test';
    process.env.PUBLIC_SITE_URL = 'https://novoimperio.org';
    process.env.PAYMENT_PROVIDER = 'asaas';
    process.env.ASAAS_API_KEY = 'test_asaas_key';

    resetAdminAuthStateForTests();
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

  describe('fail-closed 503 configuration guard', () => {
    it('returns 503 on GET/POST/DELETE /api/admin/auth and GET /api/admin/orders when ADMIN_API_KEY is unset', async () => {
      for (const method of ['GET', 'POST', 'DELETE'] as const) {
        const res = createMockRes();
        await adminAuthHandler(
          {
            method,
            headers: SAME_ORIGIN_HEADERS,
            body: method === 'POST' ? { accessKey: VALID_ADMIN_KEY } : undefined,
          },
          res,
        );
        expect(res.statusCode).toBe(503);
        expect(res.headers['cache-control']).toContain('no-store');
        expect(res.headers['x-robots-tag']).toContain('noindex');
      }

      const ordersRes = createMockRes();
      await adminOrdersHandler({ method: 'GET', headers: SAME_ORIGIN_HEADERS }, ordersRes);
      expect(ordersRes.statusCode).toBe(503);
    });

    it('returns 503 in production when ADMIN_API_KEY has fewer than 16 characters', async () => {
      process.env.VERCEL_ENV = 'production';
      process.env.ADMIN_API_KEY = 'short_15_chars!';

      const authRes = createMockRes();
      await adminAuthHandler(
        {
          method: 'POST',
          headers: SAME_ORIGIN_HEADERS,
          body: { accessKey: 'short_15_chars!' },
        },
        authRes,
      );
      expect(authRes.statusCode).toBe(503);

      const ordersRes = createMockRes();
      await adminOrdersHandler({ method: 'GET', headers: SAME_ORIGIN_HEADERS }, ordersRes);
      expect(ordersRes.statusCode).toBe(503);
    });
  });

  describe('query string credentials rejection', () => {
    it.each(['token', 'key', 'adminKey', 'apiKey', 'accessKey'])(
      'rejects ?%s= with 401 on /api/admin/auth and /api/admin/orders',
      async (paramName) => {
        process.env.ADMIN_API_KEY = VALID_ADMIN_KEY;

        const authRes = createMockRes();
        await adminAuthHandler(
          {
            method: 'GET',
            url: `/api/admin/auth?${paramName}=${VALID_ADMIN_KEY}`,
            query: { [paramName]: VALID_ADMIN_KEY },
            headers: SAME_ORIGIN_HEADERS,
          },
          authRes,
        );
        expect(authRes.statusCode).toBe(401);

        const ordersRes = createMockRes();
        await adminOrdersHandler(
          {
            method: 'GET',
            url: `/api/admin/orders?${paramName}=${VALID_ADMIN_KEY}`,
            query: { [paramName]: VALID_ADMIN_KEY },
            headers: SAME_ORIGIN_HEADERS,
          },
          ordersRes,
        );
        expect(ordersRes.statusCode).toBe(401);
      },
    );
  });

  describe('CSRF same-origin enforcement', () => {
    beforeEach(() => {
      process.env.ADMIN_API_KEY = VALID_ADMIN_KEY;
    });

    it('rejects Sec-Fetch-Site: cross-site, divergent Origin, and divergent Referer with 403 on POST and DELETE', async () => {
      const evilHeaderSets = [
        { ...SAME_ORIGIN_HEADERS, 'sec-fetch-site': 'cross-site' },
        { ...SAME_ORIGIN_HEADERS, origin: 'https://evil.example.com' },
        { ...SAME_ORIGIN_HEADERS, referer: 'https://evil.example.com/phish' },
      ];

      for (const headers of evilHeaderSets) {
        const postRes = createMockRes();
        await adminAuthHandler(
          {
            method: 'POST',
            headers,
            body: { accessKey: VALID_ADMIN_KEY },
          },
          postRes,
        );
        expect(postRes.statusCode).toBe(403);

        const delRes = createMockRes();
        await adminAuthHandler({ method: 'DELETE', headers }, delRes);
        expect(delRes.statusCode).toBe(403);
      }
    });

    it('accepts trusted same-origin POST and DELETE', async () => {
      const postRes = createMockRes();
      await adminAuthHandler(
        {
          method: 'POST',
          headers: SAME_ORIGIN_HEADERS,
          body: { accessKey: VALID_ADMIN_KEY, operator: 'Tesouraria' },
        },
        postRes,
      );
      expect(postRes.statusCode).toBe(200);

      const cookiePair = extractCookiePair(extractSetCookieHeader(postRes));
      const delRes = createMockRes();
      await adminAuthHandler(
        {
          method: 'DELETE',
          headers: { ...SAME_ORIGIN_HEADERS, cookie: cookiePair },
        },
        delRes,
      );
      expect(delRes.statusCode).toBe(200);
    });
  });

  describe('authentication, ADMIN_ALLOWED_OPERATORS, anti-brute-force & method guards', () => {
    beforeEach(() => {
      process.env.ADMIN_API_KEY = VALID_ADMIN_KEY;
    });

    it('returns 405 on unsupported methods (PUT /api/admin/auth, POST /api/admin/orders)', async () => {
      const authRes = createMockRes();
      await adminAuthHandler({ method: 'PUT', headers: SAME_ORIGIN_HEADERS }, authRes);
      expect(authRes.statusCode).toBe(405);

      const ordersRes = createMockRes();
      await adminOrdersHandler({ method: 'POST', headers: SAME_ORIGIN_HEADERS }, ordersRes);
      expect(ordersRes.statusCode).toBe(405);
    });

    it('enforces ADMIN_ALLOWED_OPERATORS (case-insensitive) and returns 403 with specific message when rejected', async () => {
      process.env.ADMIN_ALLOWED_OPERATORS = 'Diretoria, Tesouraria';

      const missingOpRes = createMockRes();
      await adminAuthHandler(
        {
          method: 'POST',
          headers: { ...SAME_ORIGIN_HEADERS, 'x-real-ip': '203.0.113.10' },
          body: { accessKey: VALID_ADMIN_KEY },
        },
        missingOpRes,
      );
      expect(missingOpRes.statusCode).toBe(403);
      expect((missingOpRes.body as { error: string }).error).toMatch(/operador/i);

      const badOpRes = createMockRes();
      await adminAuthHandler(
        {
          method: 'POST',
          headers: { ...SAME_ORIGIN_HEADERS, 'x-real-ip': '203.0.113.10' },
          body: { accessKey: VALID_ADMIN_KEY, operator: 'Intruso' },
        },
        badOpRes,
      );
      expect(badOpRes.statusCode).toBe(403);
      expect((badOpRes.body as { error: string }).error).toMatch(/nao autorizado/i);

      const okRes = createMockRes();
      await adminAuthHandler(
        {
          method: 'POST',
          headers: { ...SAME_ORIGIN_HEADERS, 'x-real-ip': '203.0.113.10' },
          body: { accessKey: VALID_ADMIN_KEY, operator: 'tesouraria' },
        },
        okRes,
      );
      expect(okRes.statusCode).toBe(200);
      expect((okRes.body as { operator: string }).operator).toBe('Tesouraria');
    });

    it('locks out IP with 429 + Retry-After + retryAfterSeconds after 5 consecutive failures', async () => {
      const attackerHeaders = { ...SAME_ORIGIN_HEADERS, 'x-real-ip': '198.51.100.42' };

      for (let i = 0; i < 5; i += 1) {
        const res = createMockRes();
        await adminAuthHandler(
          {
            method: 'POST',
            headers: attackerHeaders,
            body: { accessKey: `wrong-key-${i}` },
          },
          res,
        );
        expect(res.statusCode).toBe(401);
      }

      const lockedRes = createMockRes();
      await adminAuthHandler(
        {
          method: 'POST',
          headers: attackerHeaders,
          body: { accessKey: VALID_ADMIN_KEY },
        },
        lockedRes,
      );
      expect(lockedRes.statusCode).toBe(429);
      const retryHeader = Number(lockedRes.headers['retry-after']);
      expect(retryHeader).toBeGreaterThan(0);
      expect((lockedRes.body as { retryAfterSeconds: number }).retryAfterSeconds).toBeGreaterThan(0);
    });
  });

  describe('session cookie hardening & real jti revocation on logout', () => {
    it('issues __Host-ni_admin_session with Secure in production and ni_admin_session in test/dev', async () => {
      process.env.ADMIN_API_KEY = VALID_ADMIN_KEY;

      const devRes = createMockRes();
      await adminAuthHandler(
        {
          method: 'POST',
          headers: SAME_ORIGIN_HEADERS,
          body: { accessKey: VALID_ADMIN_KEY, operator: 'Diretoria' },
        },
        devRes,
      );
      expect(devRes.statusCode).toBe(200);
      const devCookie = extractSetCookieHeader(devRes);
      expect(devCookie).toMatch(/^ni_admin_session=/);
      expect(devCookie).toContain('HttpOnly');
      expect(devCookie).toContain('SameSite=Strict');
      expect(devCookie).toContain('Path=/');
      expect(devCookie).toContain('Max-Age=7200');
      expect(devCookie).not.toContain('Secure');

      process.env.VERCEL_ENV = 'production';
      const prodRes = createMockRes();
      await adminAuthHandler(
        {
          method: 'POST',
          headers: SAME_ORIGIN_HEADERS,
          body: { accessKey: VALID_ADMIN_KEY, operator: 'Diretoria' },
        },
        prodRes,
      );
      expect(prodRes.statusCode).toBe(200);
      const prodCookie = extractSetCookieHeader(prodRes);
      expect(prodCookie).toMatch(/^__Host-ni_admin_session=/);
      expect(prodCookie).toContain('HttpOnly');
      expect(prodCookie).toContain('Secure');
      expect(prodCookie).toContain('SameSite=Strict');
      expect(prodCookie).toContain('Path=/');
      expect(prodCookie).toContain('Max-Age=7200');
    });

    it('authenticates GET /api/admin/auth, revokes jti on DELETE (memory), and blocks replay + tampered/expired cookies with 401', async () => {
      process.env.ADMIN_API_KEY = VALID_ADMIN_KEY;

      const loginRes = createMockRes();
      await adminAuthHandler(
        {
          method: 'POST',
          headers: SAME_ORIGIN_HEADERS,
          body: { accessKey: VALID_ADMIN_KEY, operator: 'Diretoria' },
        },
        loginRes,
      );
      const cookiePair = extractCookiePair(extractSetCookieHeader(loginRes));

      // Valid session check
      const checkRes = createMockRes();
      await adminAuthHandler(
        { method: 'GET', headers: { ...SAME_ORIGIN_HEADERS, cookie: cookiePair } },
        checkRes,
      );
      expect(checkRes.statusCode).toBe(200);
      expect(checkRes.body).toMatchObject({ authenticated: true, operator: 'Diretoria' });

      // Logout revokes jti and clears cookie
      const logoutRes = createMockRes();
      await adminAuthHandler(
        { method: 'DELETE', headers: { ...SAME_ORIGIN_HEADERS, cookie: cookiePair } },
        logoutRes,
      );
      expect(logoutRes.statusCode).toBe(200);
      expect(extractSetCookieHeader(logoutRes)).toContain('Max-Age=0');

      // Replay of revoked cookie must fail with 401 on BOTH /api/admin/auth and /api/admin/orders
      const replayAuth = createMockRes();
      await adminAuthHandler(
        { method: 'GET', headers: { ...SAME_ORIGIN_HEADERS, cookie: cookiePair } },
        replayAuth,
      );
      expect(replayAuth.statusCode).toBe(401);

      const replayOrders = createMockRes();
      await adminOrdersHandler(
        { method: 'GET', headers: { ...SAME_ORIGIN_HEADERS, cookie: cookiePair } },
        replayOrders,
      );
      expect(replayOrders.statusCode).toBe(401);

      // Tampered cookie -> 401
      const tamperedRes = createMockRes();
      await adminAuthHandler(
        {
          method: 'GET',
          headers: { ...SAME_ORIGIN_HEADERS, cookie: `${cookiePair}tampered` },
        },
        tamperedRes,
      );
      expect(tamperedRes.statusCode).toBe(401);

      // Expired cookie -> 401
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-12-10T12:00:00.000Z'));
      const { token: expToken } = createAdminSession('Diretoria');
      vi.advanceTimersByTime(7205 * 1000);
      const expiredRes = createMockRes();
      await adminAuthHandler(
        {
          method: 'GET',
          headers: { ...SAME_ORIGIN_HEADERS, cookie: `ni_admin_session=${expToken}` },
        },
        expiredRes,
      );
      vi.useRealTimers();
      expect(expiredRes.statusCode).toBe(401);
    });

    it('persists jti revocation in Redis and blocks replay even after local memory reset', async () => {
      process.env.ADMIN_API_KEY = VALID_ADMIN_KEY;
      process.env.UPSTASH_REDIS_REST_URL = 'https://mock-redis.upstash.io';
      process.env.UPSTASH_REDIS_REST_TOKEN = 'mock_redis_token';

      const kv = new Map<string, string>();
      globalThis.fetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
        const commands = JSON.parse(String(init?.body ?? '[]')) as Array<Array<string | number>>;
        const results = commands.map((cmd) => {
          const op = String(cmd[0]).toUpperCase();
          if (op === 'SET') {
            kv.set(String(cmd[1]), String(cmd[2]));
            return { result: 'OK' };
          }
          if (op === 'GET') {
            return { result: kv.get(String(cmd[1])) ?? null };
          }
          if (op === 'INCR') {
            const next = Number(kv.get(String(cmd[1])) ?? '0') + 1;
            kv.set(String(cmd[1]), String(next));
            return { result: next };
          }
          if (op === 'EXPIRE') {
            return { result: 1 };
          }
          return { result: null };
        });
        return {
          ok: true,
          status: 200,
          json: async () => results,
        } as Response;
      }) as unknown as typeof fetch;

      const loginRes = createMockRes();
      await adminAuthHandler(
        {
          method: 'POST',
          headers: SAME_ORIGIN_HEADERS,
          body: { accessKey: VALID_ADMIN_KEY, operator: 'Diretoria' },
        },
        loginRes,
      );
      expect(loginRes.statusCode).toBe(200);
      const cookiePair = extractCookiePair(extractSetCookieHeader(loginRes));

      const logoutRes = createMockRes();
      await adminAuthHandler(
        { method: 'DELETE', headers: { ...SAME_ORIGIN_HEADERS, cookie: cookiePair } },
        logoutRes,
      );
      expect(logoutRes.statusCode).toBe(200);
      expect([...kv.keys()].some((k) => k.startsWith('ni:admin:revoked:'))).toBe(true);

      // Simulate another serverless instance (empty in-memory map)
      resetAdminAuthStateForTests();

      const replayRes = createMockRes();
      await adminAuthHandler(
        { method: 'GET', headers: { ...SAME_ORIGIN_HEADERS, cookie: cookiePair } },
        replayRes,
      );
      expect(replayRes.statusCode).toBe(401);
    });
  });

  describe('AES-256-GCM at-rest CPF encryption & zero PII/secret leakage', () => {
    it('encrypts buyer.cpf at rest for PIX and CREDIT_CARD without leaking buyer/cpf in checkout responses or statusToken in admin orders', async () => {
      process.env.ADMIN_API_KEY = VALID_ADMIN_KEY;
      process.env.ORDER_PII_ENCRYPTION_KEY = VALID_PII_KEY;

      let asaasChargeSeq = 0;
      const makeAsaasResponse = (data: unknown): Response =>
        ({
          ok: true,
          status: 200,
          json: async () => data,
          text: async () => JSON.stringify(data),
        }) as Response;

      globalThis.fetch = vi.fn(async (url: unknown) => {
        const target = String(url);
        if (target.includes('/customers')) {
          return makeAsaasResponse({ id: 'cus_test_123' });
        }
        if (target.includes('/pixQrCode')) {
          return makeAsaasResponse({
            encodedImage: 'iVBORw0KGgo=',
            payload: '000201010212',
            expirationDate: '2026-12-20T23:59:59Z',
          });
        }
        asaasChargeSeq += 1;
        return makeAsaasResponse({
          id: `pay_asaas_${asaasChargeSeq}`,
          status: 'PENDING',
          value: 200,
          invoiceUrl: 'https://sandbox.asaas.com/i/test',
        });
      }) as unknown as typeof fetch;

      const methods = ['PIX', 'CREDIT_CARD'] as const;
      for (const method of methods) {
        const createRes = createMockRes();
        await checkoutCreateHandler(
          {
            method: 'POST',
            headers: { 'x-real-ip': '203.0.113.55' },
            body: {
              alaId: 'migrantes-da-esperanca',
              size: 'M',
              paymentMethod: method,
              installments: 3,
              buyer: VALID_BUYER,
            },
          },
          createRes,
        );
        expect(createRes.statusCode).toBe(200);
        const createdJson = JSON.stringify(createRes.body);
        expect(createdJson).not.toContain(VALID_BUYER.cpf);
        expect((createRes.body as Record<string, unknown>).buyer).toBeUndefined();

        const { orderId, statusToken } = createRes.body as {
          orderId: string;
          statusToken: string;
        };

        // Stored record has AES-256-GCM enc:v1: ciphertext
        const stored = await getOrderRecord(orderId);
        expect(stored?.installments).toBe(method === 'CREDIT_CARD' ? 3 : undefined);
        expect(stored?.buyer?.cpf).toMatch(/^enc:v1:[^:]+:[^:]+:[^:]+$/);
        expect(stored?.buyer?.cpf).not.toContain(VALID_BUYER.cpf);
        expect(decryptCpfFromStorage(stored?.buyer?.cpf)).toBe(VALID_BUYER.cpf);

        // GET /api/checkout/status never leaks buyer/cpf
        const statusRes = createMockRes();
        await checkoutStatusHandler(
          {
            method: 'GET',
            headers: { 'x-order-token': statusToken, 'x-real-ip': '203.0.113.55' },
            query: { orderId },
          },
          statusRes,
        );
        expect(statusRes.statusCode).toBe(200);
        expect(JSON.stringify(statusRes.body)).not.toContain(VALID_BUYER.cpf);
        expect((statusRes.body as Record<string, unknown>).buyer).toBeUndefined();
      }

      // Add legacy plaintext buyer order + legacy order without buyer
      await saveOrderRecord(
        makeOrder({
          orderId: 'NI-LEGACY-PLAIN',
          protocol: 'NI-2027-LEG1',
          buyer: { name: 'Ana Legado', cpf: '11144477735', whatsapp: '27991112222' },
        }),
      );
      await saveOrderRecord(
        makeOrder({
          orderId: 'NI-LEGACY-NOBUYER',
          protocol: 'NI-2027-LEG2',
          buyer: undefined,
        }),
      );

      const { token } = createAdminSession('Diretoria');
      const ordersRes = createMockRes();
      await adminOrdersHandler(
        {
          method: 'GET',
          headers: { ...SAME_ORIGIN_HEADERS, cookie: `ni_admin_session=${token}` },
        },
        ordersRes,
      );
      expect(ordersRes.statusCode).toBe(200);

      const payload = ordersRes.body as AdminOrdersResponseDto;
      expect(payload.orders).toHaveLength(4);

      // Zero statusToken leakage
      for (const order of payload.orders) {
        expect('statusToken' in (order as unknown as Record<string, unknown>)).toBe(false);
      }

      const encryptedDecrypted = payload.orders.find((o) => o.method === 'CREDIT_CARD');
      expect(encryptedDecrypted?.buyer.cpf).toBe('52998224725');
      expect(encryptedDecrypted?.buyer.cpfFormatted).toBe('529.982.247-25');
      expect(encryptedDecrypted?.buyer.cpfMasked).toBe('***.***.247-25');

      const legacyPlain = payload.orders.find((o) => o.orderId === 'NI-LEGACY-PLAIN');
      expect(legacyPlain?.buyer.cpfFormatted).toBe('111.444.777-35');
      expect(legacyPlain?.buyer.cpfMasked).toBe('***.***.777-35');

      const legacyNoBuyer = payload.orders.find((o) => o.orderId === 'NI-LEGACY-NOBUYER');
      expect(legacyNoBuyer?.buyer.name).toBe('Nao registrado');
      expect(legacyNoBuyer?.buyer.cpfFormatted).toBe('Nao registrado');
    });
  });

  describe('sales aggregations, filters, timezone & Redis ZSET/SCAN/MGET', () => {
    it('computes accurate summary, byPaymentMethod, byStatus, byAla, dailySales (America/Sao_Paulo) and filters', async () => {
      process.env.ADMIN_API_KEY = VALID_ADMIN_KEY;
      process.env.ORDER_PII_ENCRYPTION_KEY = VALID_PII_KEY;

      // 2026-12-15T01:30:00Z is 2026-12-14 22:30 in America/Sao_Paulo (UTC-3)
      await saveOrderRecord(
        makeOrder({
          orderId: 'ORD-1',
          protocol: 'NI-2027-0001',
          method: 'PIX',
          status: 'PAID',
          amountBrl: 380,
          subtotalBrl: 400,
          discountBrl: 20,
          couponCode: 'IMPERIO20',
          createdAt: '2026-12-15T01:30:00.000Z',
          paidAt: '2026-12-15T01:35:00.000Z',
          buyer: { name: 'Maria Helena', cpf: encryptCpfForStorage('52998224725') },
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

      await saveOrderRecord(
        makeOrder({
          orderId: 'ORD-2',
          protocol: 'NI-2027-0002',
          method: 'PIX',
          status: 'PENDING',
          amountBrl: 200,
          createdAt: '2026-12-14T14:00:00.000Z',
          buyer: { name: 'Carlos Eduardo', cpf: encryptCpfForStorage('11144477735') },
          items: [
            {
              alaId: 'construindo-pontes',
              code: 'ALA 04',
              title: 'Construindo Pontes',
              size: 'M',
              quantity: 1,
              unitPriceBrl: 200,
              subtotalBrl: 200,
            },
          ],
        }),
      );

      await saveOrderRecord(
        makeOrder({
          orderId: 'ORD-3',
          protocol: 'NI-2027-0003',
          method: 'CREDIT_CARD',
          status: 'PENDING',
          amountBrl: 200,
          createdAt: '2026-12-15T15:00:00.000Z',
          buyer: { name: 'Beatriz Souza', cpf: encryptCpfForStorage('39053344705') },
        }),
      );

      await saveOrderRecord(
        makeOrder({
          orderId: 'ORD-4',
          protocol: 'NI-2027-0004',
          method: 'PIX',
          status: 'OVERDUE',
          amountBrl: 200,
          createdAt: '2026-12-15T16:00:00.000Z',
          buyer: { name: 'Diego Lima', cpf: encryptCpfForStorage('52998224725') },
        }),
      );

      await saveOrderRecord(
        makeOrder({
          orderId: 'ORD-5',
          protocol: 'NI-2027-0005',
          method: 'CREDIT_CARD',
          status: 'CANCELLED',
          amountBrl: 200,
          createdAt: '2026-12-15T17:00:00.000Z',
          buyer: { name: 'Fernanda Dias', cpf: encryptCpfForStorage('11144477735') },
        }),
      );

      const { token } = createAdminSession('Diretoria');
      const res = createMockRes();
      await adminOrdersHandler(
        {
          method: 'GET',
          headers: { ...SAME_ORIGIN_HEADERS, cookie: `ni_admin_session=${token}` },
        },
        res,
      );
      expect(res.statusCode).toBe(200);

      const report = res.body as AdminOrdersResponseDto;
      expect(report.summary.totalOrders).toBe(5);
      expect(report.summary.activeOrders).toBe(4);
      expect(report.summary.paidOrders).toBe(1);
      expect(report.summary.pendingOrders).toBe(2);
      expect(report.summary.overdueOrders).toBe(1);
      expect(report.summary.cancelledOrders).toBe(1);
      expect(report.summary.confirmedRevenueBrl).toBe(380);
      expect(report.summary.pendingRevenueBrl).toBe(600);
      expect(report.summary.totalCostumesActive).toBe(5);
      expect(report.summary.averageTicketBrl).toBe(380); // só o pedido pago
      expect(report.summary.couponsUsedCount).toBe(1);
      expect(report.summary.totalDiscountBrl).toBe(20);

      // Daily sales grouped in America/Sao_Paulo: ORD-1 (UTC Dec 15 01:30 -> SP Dec 14) + ORD-2 (Dec 14)
      const dec14 = report.dailySales.find((d) => d.date === '2026-12-14');
      expect(dec14?.orderCount).toBe(2);
      expect(dec14?.confirmedRevenueBrl).toBe(380);
      expect(dec14?.pendingRevenueBrl).toBe(200);

      // byAla includes authoritative stock
      const ala03 = report.byAla.find((a) => a.alaId === 'migrantes-da-esperanca');
      expect(ala03?.paidUnits).toBe(2);
      expect(ala03?.confirmedRevenueBrl).toBe(380);
      expect(ala03?.stockTotalRemaining).toBeGreaterThan(0);

      // Filters: status, method, alaId, search (CPF / protocol / name), from/to, sort
      const filteredRes = createMockRes();
      await adminOrdersHandler(
        {
          method: 'GET',
          headers: { ...SAME_ORIGIN_HEADERS, cookie: `ni_admin_session=${token}` },
          query: {
            status: 'PENDING',
            method: 'PIX',
            alaId: 'construindo-pontes',
            search: '11144477735',
            from: '2026-12-14',
            to: '2026-12-14',
            sort: 'amount_asc',
          },
        },
        filteredRes,
      );
      expect(filteredRes.statusCode).toBe(200);
      const filteredReport = filteredRes.body as AdminOrdersResponseDto;
      expect(filteredReport.orders.map((o) => o.orderId)).toEqual(['ORD-2']);

      const byProtocolRes = createMockRes();
      await adminOrdersHandler(
        {
          method: 'GET',
          headers: { ...SAME_ORIGIN_HEADERS, cookie: `ni_admin_session=${token}` },
          query: { search: 'NI-2027-0001' },
        },
        byProtocolRes,
      );
      expect((byProtocolRes.body as AdminOrdersResponseDto).orders.map((o) => o.orderId)).toEqual([
        'ORD-1',
      ]);

      const sortedDescRes = createMockRes();
      await adminOrdersHandler(
        {
          method: 'GET',
          headers: { ...SAME_ORIGIN_HEADERS, cookie: `ni_admin_session=${token}` },
          query: { sort: 'amount_desc' },
        },
        sortedDescRes,
      );
      expect((sortedDescRes.body as AdminOrdersResponseDto).orders[0]?.orderId).toBe('ORD-1');
    });

    it('pedido antigo mantém no painel o preço cobrado, mesmo diferente do catálogo atual', async () => {
      await saveOrderRecord(
        makeOrder({
          orderId: 'PROMO',
          protocol: 'NI-PROMO',
          amountBrl: 100,
          items: [
            {
              alaId: 'olodum',
              code: 'ALA 13',
              title: 'Olodum',
              size: 'M',
              quantity: 1,
              unitPriceBrl: 100,
              subtotalBrl: 100,
            },
          ],
        }),
      );
      const report = await buildAdminOrdersReport();
      expect(report.orders[0]?.amountBrl).toBe(100);
      expect(report.orders[0]?.items[0]?.unitPriceBrl).toBe(100);
      expect(report.summary.confirmedRevenueBrl).toBe(100);
    });

    it('ticket médio usa só pedidos pagos', async () => {
      for (const id of ['A', 'B', 'C']) {
        await saveOrderRecord(makeOrder({ orderId: `PAGO-${id}`, protocol: `NI-PAGO-${id}` }));
      }
      await saveOrderRecord(
        makeOrder({ orderId: 'PEND', protocol: 'NI-PEND', status: 'PENDING', amountBrl: 800 }),
      );
      expect((await buildAdminOrdersReport()).summary.averageTicketBrl).toBe(200);
    });

    it('vendas por dia: pago conta no dia do pagamento e pendente no dia do pedido, dentro do período', async () => {
      // Data sem hora, como o Asaas informa
      await saveOrderRecord(
        makeOrder({
          orderId: 'PAGO-DEPOIS',
          protocol: 'NI-1',
          createdAt: '2026-12-20T15:00:00.000Z',
          paidAt: '2026-12-22',
        }),
      );
      await saveOrderRecord(
        makeOrder({
          orderId: 'PENDENTE',
          protocol: 'NI-2',
          status: 'PENDING',
          amountBrl: 180,
          createdAt: '2026-12-20T15:00:00.000Z',
        }),
      );
      await saveOrderRecord(
        makeOrder({
          orderId: 'PAGO-SEM-DATA',
          protocol: 'NI-3',
          amountBrl: 100,
          createdAt: '2026-12-21T15:00:00.000Z',
        }),
      );

      const days = (sales: AdminOrdersResponseDto['dailySales']) =>
        sales.map((d) => [d.date, d.orderCount, d.confirmedRevenueBrl, d.pendingRevenueBrl]);

      expect(days((await buildAdminOrdersReport()).dailySales)).toEqual([
        ['2026-12-20', 1, 0, 180],
        ['2026-12-21', 1, 100, 0],
        ['2026-12-22', 1, 200, 0],
      ]);
      expect(
        days((await buildAdminOrdersReport({ from: '2026-12-22', to: '2026-12-22' })).dailySales),
      ).toEqual([['2026-12-22', 1, 200, 0]]);
      expect(
        days((await buildAdminOrdersReport({ from: '2026-12-20', to: '2026-12-20' })).dailySales),
      ).toEqual([['2026-12-20', 1, 0, 180]]);
    });

    it('uses Redis ZADD/ZREVRANGE plus SCAN/MGET fallback to list both indexed and legacy pre-index orders', async () => {
      process.env.UPSTASH_REDIS_REST_URL = 'https://mock-redis.upstash.io';
      process.env.UPSTASH_REDIS_REST_TOKEN = 'mock_redis_token';

      const kv = new Map<string, string>();
      const zset = new Map<string, number>();

      // Pre-seed a legacy order that is NOT in ni:orders:index
      const legacyOrder = makeOrder({
        orderId: 'ORD-LEGACY-REDIS',
        protocol: 'NI-2027-RLEG',
        createdAt: '2026-12-01T12:00:00.000Z',
      });
      kv.set('ni:order:ORD-LEGACY-REDIS', JSON.stringify(legacyOrder));

      globalThis.fetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
        const commands = JSON.parse(String(init?.body ?? '[]')) as Array<Array<string | number>>;
        const results = commands.map((cmd) => {
          const op = String(cmd[0]).toUpperCase();
          if (op === 'SET') {
            kv.set(String(cmd[1]), String(cmd[2]));
            return { result: 'OK' };
          }
          if (op === 'ZADD') {
            zset.set(String(cmd[3]), Number(cmd[2]));
            return { result: 1 };
          }
          if (op === 'EXPIRE') {
            return { result: 1 };
          }
          if (op === 'ZREVRANGE') {
            const ordered = [...zset.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([member]) => member);
            return { result: ordered };
          }
          if (op === 'SCAN') {
            const matched = [...kv.keys()].filter((k) => k.startsWith('ni:order:'));
            return { result: ['0', matched] };
          }
          if (op === 'MGET') {
            const keys = cmd.slice(1).map(String);
            return { result: keys.map((k) => kv.get(k) ?? null) };
          }
          return { result: null };
        });
        return {
          ok: true,
          status: 200,
          json: async () => results,
        } as Response;
      }) as unknown as typeof fetch;

      const indexedOrder = makeOrder({
        orderId: 'ORD-INDEXED-REDIS',
        protocol: 'NI-2027-RIDX',
        createdAt: '2026-12-12T12:00:00.000Z',
      });
      await saveOrderRecord(indexedOrder);

      expect(zset.has('ORD-INDEXED-REDIS')).toBe(true);

      const listed = await listAllOrderRecords();
      expect(listed.map((o) => o.orderId)).toEqual(['ORD-INDEXED-REDIS', 'ORD-LEGACY-REDIS']);
    });
  });

  describe('vercel.json hardening headers for /admin and /api/admin', () => {
    it('enforces noindex, no-store, no-referrer, DENY framing, and strict CSP on /admin(.*) and /api/admin/(.*)', () => {
      const vercelPath = resolve(process.cwd(), 'vercel.json');
      const vercelConfig = JSON.parse(readFileSync(vercelPath, 'utf8')) as {
        headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
      };

      for (const source of ['/admin(.*)', '/api/admin/(.*)']) {
        const rule = vercelConfig.headers.find((entry) => entry.source === source);
        expect(rule, `Missing vercel.json header rule for ${source}`).toBeDefined();
        const headerMap = new Map(rule!.headers.map((h) => [h.key, h.value]));

        expect(headerMap.get('X-Robots-Tag')).toBe('noindex, nofollow, noarchive, nosnippet');
        expect(headerMap.get('Cache-Control')).toContain('no-store');
        expect(headerMap.get('Referrer-Policy')).toBe('no-referrer');
        expect(headerMap.get('X-Frame-Options')).toBe('DENY');

        const csp = headerMap.get('Content-Security-Policy') ?? '';
        expect(csp).toContain("script-src 'self'");
        expect(csp).not.toContain("'unsafe-eval'");
        expect(csp).toContain("frame-ancestors 'none'");
      }
    });
  });
});
