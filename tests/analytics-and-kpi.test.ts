import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import analyticsEventHandler from '../api/analytics/event.js';
import analyticsSummaryHandler from '../api/analytics/summary.js';
import cronSnapshotHandler from '../api/analytics/cron-snapshot.js';
import {
  appendKpiEvent,
  computeKpiMetrics,
  readWindowKpiData,
  resetKpiStoreForTests,
} from '../api/_lib/kpiStore.js';
import { resetMemoryRateLimits } from '../api/_lib/rateLimit.js';

function createMockRes() {
  return {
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
}

describe('analytics security, fail-closed admin routes, and O(1) Redis KPI writes', () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    delete process.env.ADMIN_API_KEY;
    delete process.env.CRON_SECRET;
    process.env.NODE_ENV = 'test';
    resetKpiStoreForTests();
    resetMemoryRateLimits();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('rejects server-only financial events (paid, charge_created) from browser endpoint', async () => {
    for (const forbidden of ['paid', 'charge_created', 'quadra_lead_converted']) {
      const res = createMockRes();
      await analyticsEventHandler(
        {
          method: 'POST',
          headers: {},
          body: { event: forbidden, orderId: 'fake', amountBrl: 9999 },
        },
        res,
      );
      expect(res.statusCode).toBe(403);
    }

    // Allows legitimate browser navigation event and strips PII/amountBrl
    const okRes = createMockRes();
    await analyticsEventHandler(
      {
        method: 'POST',
        headers: {},
        body: {
          event: 'page_view',
          sessionId: 's1',
          amountBrl: 5000,
          cpf: '52998224725',
          email: 'user@example.com',
          alaId: 'grafite-do-morro',
        },
      },
      okRes,
    );
    expect(okRes.statusCode).toBe(200);

    const data = await readWindowKpiData(7);
    expect(data.events).toHaveLength(1);
    expect(data.events[0].amountBrl).toBeUndefined();
    expect(JSON.stringify(data.events[0])).not.toContain('52998224725');
    expect(JSON.stringify(data.events[0])).not.toContain('user@example.com');
  });

  it('fails closed (503) on summary and cron-snapshot when secrets are unset, and enforces keys', async () => {
    const sumNoKey = createMockRes();
    await analyticsSummaryHandler({ method: 'GET', headers: {} }, sumNoKey);
    expect(sumNoKey.statusCode).toBe(503);

    const cronNoKey = createMockRes();
    await cronSnapshotHandler({ method: 'POST', headers: {} }, cronNoKey);
    expect(cronNoKey.statusCode).toBe(503);

    process.env.ADMIN_API_KEY = 'admin_secret_123';
    process.env.CRON_SECRET = 'cron_secret_456';

    const sumWrong = createMockRes();
    await analyticsSummaryHandler({ method: 'GET', headers: { 'x-admin-key': 'wrong' } }, sumWrong);
    expect(sumWrong.statusCode).toBe(401);

    const sumOk = createMockRes();
    await analyticsSummaryHandler(
      { method: 'GET', headers: { authorization: 'Bearer admin_secret_123' } },
      sumOk,
    );
    expect(sumOk.statusCode).toBe(200);

    const cronWrong = createMockRes();
    await cronSnapshotHandler(
      { method: 'POST', headers: { authorization: 'Bearer wrong' } },
      cronWrong,
    );
    expect(cronWrong.statusCode).toBe(401);

    const cronOk = createMockRes();
    await cronSnapshotHandler(
      { method: 'POST', headers: { authorization: 'Bearer cron_secret_456' } },
      cronOk,
    );
    expect(cronOk.statusCode).toBe(200);
  });

  it('uses O(1) daily-bucket Redis writes with ZERO LRANGE reads on append', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.test';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test_token';

    const sentPipelines: Array<Array<Array<string | number>>> = [];
    globalThis.fetch = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      const cmds = JSON.parse(String(init?.body)) as Array<Array<string | number>>;
      sentPipelines.push(cmds);
      return {
        ok: true,
        json: async () => cmds.map((cmd) => ({ result: cmd[0] === 'SET' ? 'OK' : 1 })),
      };
    }) as unknown as typeof fetch;

    await appendKpiEvent({
      type: 'page_view',
      timestamp: '2026-11-25T12:00:00.000Z',
      sessionId: 'sess_1',
    });

    const flatCommands = sentPipelines.flat();
    expect(flatCommands.some((c) => c[0] === 'LRANGE')).toBe(false);
    expect(flatCommands.some((c) => c[0] === 'RPUSH' && c[1] === 'ni:kpi:events:2026-11-25')).toBe(
      true,
    );
  });

  it('computes all 6 funnel KPIs accurately and deduplicates paid orders', async () => {
    const now = new Date('2026-11-25T15:00:00.000Z');
    const ts = '2026-11-25T14:00:00.000Z';

    await appendKpiEvent({ type: 'page_view', timestamp: ts, sessionId: 's1', referralCode: 'r1' });
    await appendKpiEvent({ type: 'page_view', timestamp: ts, sessionId: 's2' });
    await appendKpiEvent({ type: 'quadra_lead_submitted', timestamp: ts, sessionId: 's1', leadHash: 'lh1' });
    await appendKpiEvent({ type: 'checkout_opened', timestamp: ts, sessionId: 's1', referralCode: 'r1' });
    await appendKpiEvent({ type: 'step_2', timestamp: ts, sessionId: 's1', referralCode: 'r1' });
    await appendKpiEvent({
      type: 'charge_created',
      timestamp: ts,
      sessionId: 's1',
      leadHash: 'lh1',
      orderId: 'o1',
      paymentMethod: 'PIX',
      quantity: 2,
      amountBrl: 350,
      referralCode: 'r1',
    });
    const firstPaid = await appendKpiEvent({ type: 'paid', timestamp: ts, orderId: 'o1' });
    const dupPaid = await appendKpiEvent({ type: 'paid', timestamp: ts, orderId: 'o1' });

    expect(firstPaid.appended).toBe(true);
    expect(dupPaid.duplicate).toBe(true);

    const data = await readWindowKpiData(7, now);
    const snap = computeKpiMetrics(data.events, now, 7);

    expect(snap.catalogInterestRate).toBe(50); // 1 of 2 sessions
    expect(snap.checkoutStep2Rate).toBe(100);
    expect(snap.chargeGenerationRate).toBe(100);
    expect(snap.pixConversionRate).toBe(100);
    expect(snap.avgCostumesPerOrder).toBe(2);
    expect(snap.quadraLeadConversionRate).toBe(100);
    expect(snap.counts.totalRevenueBrl).toBe(350);
    expect(snap.byReferral.r1.revenueBrl).toBe(350);
    expect(snap.byReferral.r1.events).toBe(5);
    expect(snap.allTargetsMet).toBe(true);
  });

  it('sets Redis paid dedupe key ONLY AFTER RPUSH succeeds and avoids 91 blind LRANGE reads', async () => {
    process.env.UPSTASH_REDIS_REST_URL = 'https://redis.example.test';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'test_token';

    const pipelines: Array<Array<Array<string | number>>> = [];
    let failPush = true;

    globalThis.fetch = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      const cmds = JSON.parse(String(init?.body)) as Array<Array<string | number>>;
      pipelines.push(cmds);
      if (cmds.some((c) => c[0] === 'RPUSH') && failPush) {
        return { ok: false, status: 500, json: async () => [] };
      }
      return {
        ok: true,
        json: async () =>
          cmds.map((cmd) => {
            if (cmd[0] === 'SMEMBERS') return { result: ['2026-11-25'] };
            if (cmd[0] === 'LRANGE') return { result: [] };
            if (cmd[0] === 'GET') return { result: null };
            return { result: 'OK' };
          }),
      };
    }) as unknown as typeof fetch;

    // 1) When RPUSH fails, paid dedupe SET must NOT be sent
    await appendKpiEvent({
      type: 'paid',
      timestamp: '2026-11-25T12:00:00.000Z',
      orderId: 'ord_retry_1',
    });
    expect(pipelines.flat().some((c) => c[0] === 'SET' && String(c[1]).startsWith('ni:kpi:paid:'))).toBe(
      false,
    );

    // 2) When RPUSH succeeds, paid dedupe SET runs strictly AFTER RPUSH
    pipelines.length = 0;
    failPush = false;
    await appendKpiEvent({
      type: 'paid',
      timestamp: '2026-11-25T12:00:00.000Z',
      orderId: 'ord_retry_1',
    });
    const rpushIdx = pipelines.findIndex((p) => p.some((c) => c[0] === 'RPUSH'));
    const dedupeIdx = pipelines.findIndex((p) =>
      p.some((c) => c[0] === 'SET' && c[1] === 'ni:kpi:paid:ord_retry_1'),
    );
    expect(rpushIdx).toBeGreaterThanOrEqual(0);
    expect(dedupeIdx).toBeGreaterThan(rpushIdx);

    // 3) 90-day read queries active days via SMEMBERS instead of 91 blind LRANGE commands
    pipelines.length = 0;
    await readWindowKpiData(90, new Date('2026-11-25T15:00:00.000Z'));
    const lrangeCalls = pipelines.flat().filter((c) => c[0] === 'LRANGE');
    expect(lrangeCalls.length).toBeLessThanOrEqual(2); // 1 snapshots + 1 active day
  });
});
