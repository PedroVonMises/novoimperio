import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import operationsHandler from '../api/admin/operations.js';
import eventHandler from '../api/analytics/event.js';
import { createAdminSession, resetAdminAuthStateForTests } from '../api/_lib/adminAuth.js';
import { resetQuadraVisitsForTests } from '../api/_lib/quadraVisits.js';
import { resetMemoryRateLimits } from '../api/_lib/rateLimit.js';
import type { QuadraVisit } from '../shared/quadraVisit';
import { createFakeRedis, type FakeRedis } from './helpers/fakeRedis';

// O cliente da Upstash repete as tentativas contra o Redis simulado; aqui vale o limitador em memória.
vi.mock('../lib/redis.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/redis')>()),
  getRateLimiter: () => null,
}));

const originalEnv = { ...process.env };
let redis: FakeRedis;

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

const VISIT = { name: 'Maria das Graças', whatsapp: '(27) 99999-0000', date: '2026-12-30', hour: '19h30' };

async function book(overrides: Record<string, unknown> = {}) {
  const res = mockRes();
  await eventHandler({ method: 'POST', headers: {}, body: { visit: { ...VISIT, ...overrides } } }, res);
  return res;
}

async function list(month: string, signedIn = true) {
  const res = mockRes();
  const cookie = `ni_admin_session=${createAdminSession('Ana').token}`;
  await operationsHandler(
    { method: 'GET', headers: signedIn ? { cookie } : {}, query: { view: 'visits', month } },
    res,
  );
  return { status: res.statusCode, visits: (res.body as { visits?: QuadraVisit[] }).visits };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-26T18:00:00.000Z'));
  process.env = { ...originalEnv };
  for (const name of ['KV_REST_API_URL', 'KV_REST_API_TOKEN', 'VERCEL_ENV', 'ADMIN_ALLOWED_OPERATORS']) {
    delete process.env[name];
  }
  process.env.NODE_ENV = 'test';
  process.env.ADMIN_API_KEY = 'ChaveAdministrativaDeTeste_2027!';
  process.env.UPSTASH_REDIS_REST_URL = 'https://fake-redis.local';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'token';
  redis = createFakeRedis();
  vi.stubGlobal('fetch', redis.fetch);
  resetAdminAuthStateForTests();
  resetMemoryRateLimits();
  resetQuadraVisitsForTests();
});

afterEach(() => {
  process.env = { ...originalEnv };
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('visitas à Quadra', () => {
  it('o pedido feito no site aparece no painel, no mês da visita', async () => {
    expect((await book()).statusCode).toBe(201);
    expect((await book({ date: '2027-01-02', whatsapp: '27988887777' })).statusCode).toBe(201);

    const december = await list('2026-12');
    expect(december.visits).toEqual([
      expect.objectContaining({
        name: 'Maria das Graças',
        whatsapp: '27999990000',
        date: '2026-12-30',
        hour: '19h30',
        createdAt: '2026-12-26T18:00:00.000Z',
      }),
    ]);
    expect((await list('2027-01')).visits).toHaveLength(1);
  });

  it('quem reenvia para o mesmo dia conta uma vez, com o último horário', async () => {
    await book();
    await book({ hour: '20h30' });
    const { visits } = await list('2026-12');
    expect(visits?.map((visit) => visit.hour)).toEqual(['20h30']);
  });

  it.each([
    ['nome curto', { name: 'Al' }],
    ['telefone sem DDD', { whatsapp: '99999' }],
    ['dia que não existe', { date: '2027-02-31' }],
    ['dia que já passou', { date: '2026-12-25' }],
    ['dia distante demais', { date: '2028-01-01' }],
    ['horário fora da lista', { hour: '03h00' }],
  ])('recusa %s', async (_label, overrides) => {
    expect((await book(overrides)).statusCode).toBe(400);
    expect(redis.lists.size).toBe(0);
  });

  it('limita pedidos seguidos do mesmo endereço', async () => {
    for (let i = 0; i < 10; i += 1) await book({ whatsapp: `2799999000${i}` });
    expect((await book()).statusCode).toBe(429);
  });

  it('só quem entrou no painel lê a lista, e o mês precisa ser válido', async () => {
    expect((await list('2026-12', false)).status).toBe(401);
    expect((await list('2026-13')).status).toBe(400);
  });

  it('falha do banco não vira "visita registrada" nem "nenhuma visita"', async () => {
    redis.failWhen(([name]) => name === 'RPUSH' || name === 'LRANGE');
    expect((await book()).statusCode).toBe(500);
    expect((await list('2026-12')).status).toBe(500);
  });

  it('em produção sem banco, avisa que não registrou', async () => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    process.env.VERCEL_ENV = 'production';
    expect((await book()).statusCode).toBe(500);
  });
});
