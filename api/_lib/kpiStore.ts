import { getEnv } from './env.js';
import type { PaymentMethod } from './gateways/types.js';

export type KpiEventType =
  | 'page_view'
  | 'ala_detail_view'
  | 'checkout_opened'
  | 'step_2'
  | 'step_3'
  | 'charge_created'
  | 'paid'
  | 'quadra_lead_submitted'
  | 'quadra_lead_converted';

export const VALID_KPI_EVENT_TYPES = new Set<KpiEventType>([
  'page_view',
  'ala_detail_view',
  'checkout_opened',
  'step_2',
  'step_3',
  'charge_created',
  'paid',
  'quadra_lead_submitted',
  'quadra_lead_converted',
]);

export interface KpiEvent {
  type: KpiEventType;
  timestamp: string;
  sessionId?: string;
  orderId?: string;
  paymentMethod?: PaymentMethod | string;
  quantity?: number;
  amountBrl?: number;
  referralCode?: string;
  leadHash?: string;
  alaId?: string;
  metadata?: Record<string, unknown>;
}

export const KPI_TARGETS = {
  catalogInterestRate: 18,
  checkoutStep2Rate: 60,
  chargeGenerationRate: 70,
  pixConversionRate: 75,
  avgCostumesPerOrder: 1.4,
  quadraLeadConversionRate: 35,
} as const;

export interface KpiValues {
  catalogInterestRate: number;
  checkoutStep2Rate: number;
  chargeGenerationRate: number;
  pixConversionRate: number;
  avgCostumesPerOrder: number;
  quadraLeadConversionRate: number;
}

export interface KpiSampleSizes {
  catalogInterestRate: number;
  checkoutStep2Rate: number;
  chargeGenerationRate: number;
  pixConversionRate: number;
  avgCostumesPerOrder: number;
  quadraLeadConversionRate: number;
}

export interface FunnelCounts {
  pageViews: number;
  uniqueSessions: number;
  alaDetailViews: number;
  checkoutOpened: number;
  step2: number;
  step3: number;
  chargesCreated: number;
  pixChargesCreated: number;
  paidOrders: number;
  totalCostumesPaid: number;
  totalRevenueBrl: number;
  averageTicketBrl: number;
  quadraLeadsSubmitted: number;
  quadraLeadsConverted: number;
}

export interface ReferralStats {
  events: number;
  sessions: number;
  chargesCreated: number;
  paidOrders: number;
  costumesPaid: number;
  revenueBrl: number;
}

export interface KpiAlert {
  kpi: keyof KpiValues;
  actual: number;
  target: number;
  sampleSize: number;
  message: string;
}

export interface KpiTargetStatus {
  actual: number;
  target: number;
  met: boolean;
  sampleSize: number;
}

export interface WeeklyKpiSnapshot extends KpiValues {
  snapshotId: string;
  generatedAt: string;
  windowStart: string;
  windowEnd: string;
  windowDays: number;
  kpis: KpiValues;
  sampleSizes: KpiSampleSizes;
  counts: FunnelCounts;
  byReferral: Record<string, ReferralStats>;
  targets: typeof KPI_TARGETS;
  targetStatus: Record<keyof KpiValues, KpiTargetStatus>;
  allTargetsMet: boolean;
  summaryMessage: string;
  alerts: KpiAlert[];
}

export interface AnalyticsSummaryResponse {
  generatedAt: string;
  windowDays: number;
  live: WeeklyKpiSnapshot;
  latestSnapshot: WeeklyKpiSnapshot | null;
  snapshots: WeeklyKpiSnapshot[];
  byReferral: Record<string, ReferralStats>;
  targets: typeof KPI_TARGETS;
  targetStatus: Record<keyof KpiValues, KpiTargetStatus>;
  allTargetsMet: boolean;
  summaryMessage: string;
  alerts: KpiAlert[];
}

interface PersistedKpiData {
  events: KpiEvent[];
  snapshots: WeeklyKpiSnapshot[];
}

interface FsPromisesLike {
  readFile(path: string, encoding: 'utf8'): Promise<string>;
  writeFile(path: string, data: string, encoding: 'utf8'): Promise<void>;
}

interface OsLike {
  tmpdir(): string;
}

interface PathLike {
  join(...parts: string[]): string;
}

const MEMORY_STORE_KEY = '__niKpiStore2027';
const MAX_EVENTS = 100000;
const MAX_SNAPSHOTS = 52;
const REDIS_EVENTS_KEY = 'ni:kpi:events';
const REDIS_SNAPSHOTS_KEY = 'ni:kpi:snapshots';

function getMemoryStore(): PersistedKpiData & { loadedFromDisk: boolean } {
  const g = globalThis as Record<string, unknown>;
  if (!g[MEMORY_STORE_KEY]) {
    g[MEMORY_STORE_KEY] = {
      events: [],
      snapshots: [],
      loadedFromDisk: false,
    };
  }
  return g[MEMORY_STORE_KEY] as PersistedKpiData & { loadedFromDisk: boolean };
}

function getRedisConfig(): { url: string; token: string } | null {
  const url = getEnv('UPSTASH_REDIS_REST_URL') || getEnv('KV_REST_API_URL');
  const token = getEnv('UPSTASH_REDIS_REST_TOKEN') || getEnv('KV_REST_API_TOKEN');
  if (!url || !token) return null;
  return { url: url.replace(/\/+$/, ''), token };
}

async function redisPipeline(commands: Array<Array<string | number>>): Promise<unknown[] | null> {
  const cfg = getRedisConfig();
  if (!cfg) return null;

  try {
    const response = await fetch(`${cfg.url}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands),
    });

    if (!response.ok) return null;
    const payload = (await response.json()) as Array<{ result?: unknown; error?: string }>;
    if (!Array.isArray(payload)) return null;
    return payload.map((item) => item?.result);
  } catch {
    return null;
  }
}

async function getFallbackFilePath(): Promise<{
  fs: FsPromisesLike;
  filePath: string;
} | null> {
  try {
    const fsSpec = 'node:fs/promises';
    const osSpec = 'node:os';
    const pathSpec = 'node:path';
    const fs = (await import(fsSpec)) as FsPromisesLike;
    const os = (await import(osSpec)) as OsLike;
    const path = (await import(pathSpec)) as PathLike;
    return {
      fs,
      filePath: path.join(os.tmpdir(), 'novo-imperio-kpi-store.json'),
    };
  } catch {
    return null;
  }
}

async function ensureLocalLoaded(): Promise<PersistedKpiData & { loadedFromDisk: boolean }> {
  const mem = getMemoryStore();
  if (mem.loadedFromDisk) return mem;
  mem.loadedFromDisk = true;

  const fileCtx = await getFallbackFilePath();
  if (!fileCtx) return mem;

  try {
    const raw = await fileCtx.fs.readFile(fileCtx.filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedKpiData>;
    if (Array.isArray(parsed.events)) {
      mem.events = parsed.events.slice(-MAX_EVENTS);
    }
    if (Array.isArray(parsed.snapshots)) {
      mem.snapshots = parsed.snapshots.slice(-MAX_SNAPSHOTS);
    }
  } catch {
    // First run or missing temp file - start empty
  }

  return mem;
}

async function persistLocalStore(data: PersistedKpiData): Promise<void> {
  const fileCtx = await getFallbackFilePath();
  if (!fileCtx) return;

  try {
    await fileCtx.fs.writeFile(
      fileCtx.filePath,
      JSON.stringify({
        events: data.events.slice(-MAX_EVENTS),
        snapshots: data.snapshots.slice(-MAX_SNAPSHOTS),
      }),
      'utf8',
    );
  } catch {
    // Ignore read-only filesystem errors while keeping in-memory store intact
  }
}

function parseJsonList<T>(rawList: unknown): T[] {
  if (!Array.isArray(rawList)) return [];
  const items: T[] = [];
  for (const entry of rawList) {
    if (typeof entry !== 'string') continue;
    try {
      items.push(JSON.parse(entry) as T);
    } catch {
      // Skip malformed entry
    }
  }
  return items;
}

export async function readAllKpiData(): Promise<PersistedKpiData> {
  const redisRes = await redisPipeline([
    ['LRANGE', REDIS_EVENTS_KEY, 0, -1],
    ['LRANGE', REDIS_SNAPSHOTS_KEY, 0, -1],
  ]);

  if (redisRes) {
    return {
      events: parseJsonList<KpiEvent>(redisRes[0]).slice(-MAX_EVENTS),
      snapshots: parseJsonList<WeeklyKpiSnapshot>(redisRes[1]).slice(-MAX_SNAPSHOTS),
    };
  }

  const local = await ensureLocalLoaded();
  return {
    events: [...local.events],
    snapshots: [...local.snapshots],
  };
}

export async function appendKpiEventsBatch(
  events: readonly KpiEvent[],
): Promise<{ appendedCount: number; duplicateCount: number }> {
  if (events.length === 0) {
    return { appendedCount: 0, duplicateCount: 0 };
  }

  const current = await readAllKpiData();
  const existingPaidOrderIds = new Set<string>();
  const chargeByOrderId = new Map<string, KpiEvent>();

  for (const existing of current.events) {
    if (existing.type === 'paid' && existing.orderId) {
      existingPaidOrderIds.add(existing.orderId);
    } else if (existing.type === 'charge_created' && existing.orderId) {
      chargeByOrderId.set(existing.orderId, existing);
    }
  }

  const toAppend: KpiEvent[] = [];
  let duplicateCount = 0;

  for (const rawEvent of events) {
    const normalized: KpiEvent = {
      ...rawEvent,
      timestamp: rawEvent.timestamp || new Date().toISOString(),
    };

    if (normalized.type === 'charge_created' && normalized.orderId) {
      chargeByOrderId.set(normalized.orderId, normalized);
    }

    if (normalized.type === 'paid' && normalized.orderId) {
      if (existingPaidOrderIds.has(normalized.orderId)) {
        duplicateCount += 1;
        continue;
      }
      existingPaidOrderIds.add(normalized.orderId);

      const matchingCharge = chargeByOrderId.get(normalized.orderId);
      if (matchingCharge) {
        normalized.sessionId = normalized.sessionId ?? matchingCharge.sessionId;
        normalized.leadHash = normalized.leadHash ?? matchingCharge.leadHash;
        normalized.paymentMethod = normalized.paymentMethod ?? matchingCharge.paymentMethod;
        normalized.quantity = normalized.quantity ?? matchingCharge.quantity;
        normalized.amountBrl = normalized.amountBrl ?? matchingCharge.amountBrl;
        normalized.referralCode = normalized.referralCode ?? matchingCharge.referralCode;
      }
    }

    toAppend.push(normalized);
  }

  if (toAppend.length === 0) {
    return { appendedCount: 0, duplicateCount };
  }

  const redisCfg = getRedisConfig();
  if (redisCfg) {
    const pushCmd: Array<string | number> = ['RPUSH', REDIS_EVENTS_KEY];
    for (const item of toAppend) {
      pushCmd.push(JSON.stringify(item));
    }
    const pushed = await redisPipeline([pushCmd, ['LTRIM', REDIS_EVENTS_KEY, -MAX_EVENTS, -1]]);
    if (pushed) {
      return { appendedCount: toAppend.length, duplicateCount };
    }
  }

  const local = await ensureLocalLoaded();
  local.events.push(...toAppend);
  if (local.events.length > MAX_EVENTS) {
    local.events = local.events.slice(-MAX_EVENTS);
  }
  await persistLocalStore(local);
  return { appendedCount: toAppend.length, duplicateCount };
}

export async function appendKpiEvent(
  event: KpiEvent,
): Promise<{ appended: boolean; duplicate?: boolean }> {
  const result = await appendKpiEventsBatch([event]);
  if (result.duplicateCount > 0 && result.appendedCount === 0) {
    return { appended: false, duplicate: true };
  }
  return { appended: result.appendedCount > 0 };
}

export async function saveSnapshot(snapshot: WeeklyKpiSnapshot): Promise<void> {
  const redisCfg = getRedisConfig();
  if (redisCfg) {
    const pushed = await redisPipeline([
      ['RPUSH', REDIS_SNAPSHOTS_KEY, JSON.stringify(snapshot)],
      ['LTRIM', REDIS_SNAPSHOTS_KEY, -MAX_SNAPSHOTS, -1],
    ]);
    if (pushed) {
      return;
    }
  }

  const local = await ensureLocalLoaded();
  local.snapshots.push(snapshot);
  if (local.snapshots.length > MAX_SNAPSHOTS) {
    local.snapshots = local.snapshots.slice(-MAX_SNAPSHOTS);
  }
  await persistLocalStore(local);
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

const KPI_LABELS: Record<keyof KpiValues, string> = {
  catalogInterestRate: 'Interesse no catalogo (ala_detail_view / checkout_opened)',
  checkoutStep2Rate: 'Avanco para Etapa 2 do checkout',
  chargeGenerationRate: 'Geracao de cobranca a partir da Etapa 2',
  pixConversionRate: 'Conversao de pedidos PIX gerados para pagos',
  avgCostumesPerOrder: 'Media de fantasias por pedido pago',
  quadraLeadConversionRate: 'Conversao de leads da Quadra em pedidos pagos',
};

export function computeKpiMetrics(
  events: readonly KpiEvent[],
  now: Date = new Date(),
  windowDays = 7,
): WeeklyKpiSnapshot {
  const nowMs = now.getTime();
  const safeWindowDays = Math.max(1, Math.min(90, Math.trunc(windowDays) || 7));
  const windowStartMs = nowMs - safeWindowDays * 86_400_000;

  const windowed = events.filter((event) => {
    const ts = Date.parse(event.timestamp);
    return Number.isFinite(ts) && ts >= windowStartMs && ts <= nowMs;
  });

  const pageViewSessions = new Set<string>();
  const interestedSessions = new Set<string>();
  const checkoutOpenedSessions = new Set<string>();
  const step2Sessions = new Set<string>();
  const chargeCreatedSessions = new Set<string>();
  const allUniqueSessions = new Set<string>();

  const pixChargeOrderIds = new Set<string>();
  const chargeByOrderId = new Map<string, KpiEvent>();
  const paidByOrderId = new Map<string, KpiEvent>();
  const unkeyedPaidEvents: KpiEvent[] = [];

  const quadraLeads: KpiEvent[] = [];
  const explicitConvertedSessions = new Set<string>();
  const explicitConvertedLeadHashes = new Set<string>();

  let pageViewsCount = 0;
  let alaDetailViewsCount = 0;
  let checkoutOpenedCount = 0;
  let step2Count = 0;
  let step3Count = 0;
  let chargesCreatedCount = 0;

  const referralAcc = new Map<
    string,
    {
      events: number;
      sessions: Set<string>;
      chargesCreated: number;
      paidOrders: Set<string>;
      costumesPaid: number;
      revenueBrl: number;
    }
  >();

  const touchReferral = (code: string | undefined, sessionId?: string) => {
    const key = code?.trim();
    if (!key) return null;
    let entry = referralAcc.get(key);
    if (!entry) {
      entry = {
        events: 0,
        sessions: new Set<string>(),
        chargesCreated: 0,
        paidOrders: new Set<string>(),
        costumesPaid: 0,
        revenueBrl: 0,
      };
      referralAcc.set(key, entry);
    }
    entry.events += 1;
    if (sessionId) entry.sessions.add(sessionId);
    return entry;
  };

  for (const ev of windowed) {
    const sid = ev.sessionId?.trim() || undefined;
    if (sid) allUniqueSessions.add(sid);

    const refEntry = touchReferral(ev.referralCode, sid);

    switch (ev.type) {
      case 'page_view': {
        pageViewsCount += 1;
        if (sid) pageViewSessions.add(sid);
        break;
      }
      case 'ala_detail_view': {
        alaDetailViewsCount += 1;
        if (sid) interestedSessions.add(sid);
        break;
      }
      case 'checkout_opened': {
        checkoutOpenedCount += 1;
        if (sid) {
          interestedSessions.add(sid);
          checkoutOpenedSessions.add(sid);
        }
        break;
      }
      case 'step_2': {
        step2Count += 1;
        if (sid) step2Sessions.add(sid);
        break;
      }
      case 'step_3': {
        step3Count += 1;
        break;
      }
      case 'charge_created': {
        chargesCreatedCount += 1;
        if (sid) chargeCreatedSessions.add(sid);
        if (ev.orderId) {
          chargeByOrderId.set(ev.orderId, ev);
          if (String(ev.paymentMethod ?? '').toUpperCase() === 'PIX') {
            pixChargeOrderIds.add(ev.orderId);
          }
        }
        if (refEntry) {
          refEntry.chargesCreated += 1;
        }
        break;
      }
      case 'paid': {
        if (ev.orderId) {
          if (!paidByOrderId.has(ev.orderId)) {
            paidByOrderId.set(ev.orderId, ev);
          }
        } else {
          unkeyedPaidEvents.push(ev);
        }
        break;
      }
      case 'quadra_lead_submitted': {
        quadraLeads.push(ev);
        break;
      }
      case 'quadra_lead_converted': {
        if (sid) explicitConvertedSessions.add(sid);
        if (ev.leadHash) explicitConvertedLeadHashes.add(ev.leadHash);
        break;
      }
    }
  }

  const paidOrdersList: KpiEvent[] = [...paidByOrderId.values(), ...unkeyedPaidEvents];
  const paidSessions = new Set<string>();
  const paidLeadHashes = new Set<string>();

  let totalCostumesPaid = 0;
  let totalRevenueBrl = 0;

  for (const paidEv of paidOrdersList) {
    const linkedCharge = paidEv.orderId ? chargeByOrderId.get(paidEv.orderId) : undefined;
    const sid = paidEv.sessionId ?? linkedCharge?.sessionId;
    const lHash = paidEv.leadHash ?? linkedCharge?.leadHash;
    const qty =
      typeof paidEv.quantity === 'number' && paidEv.quantity > 0
        ? paidEv.quantity
        : typeof linkedCharge?.quantity === 'number' && linkedCharge.quantity > 0
          ? linkedCharge.quantity
          : 1;
    const amount =
      typeof paidEv.amountBrl === 'number' && paidEv.amountBrl >= 0
        ? paidEv.amountBrl
        : typeof linkedCharge?.amountBrl === 'number' && linkedCharge.amountBrl >= 0
          ? linkedCharge.amountBrl
          : 0;
    const refCode = paidEv.referralCode ?? linkedCharge?.referralCode;

    if (sid) paidSessions.add(sid);
    if (lHash) paidLeadHashes.add(lHash);

    totalCostumesPaid += qty;
    totalRevenueBrl += amount;

    if (refCode) {
      const refEntry = touchReferral(refCode, sid);
      if (refEntry) {
        // Avoid double-counting the paid event in events count since touchReferral incremented it above
        refEntry.events = Math.max(0, refEntry.events - 1);
        refEntry.paidOrders.add(paidEv.orderId ?? `unkeyed_${refEntry.paidOrders.size}`);
        refEntry.costumesPaid += qty;
        refEntry.revenueBrl += amount;
      }
    }
  }

  // 1) catalogInterestRate: % of unique page_view sessions that fired ala_detail_view or checkout_opened
  let interestedFromPageView = 0;
  for (const sid of pageViewSessions) {
    if (interestedSessions.has(sid)) interestedFromPageView += 1;
  }
  const catalogInterestRate =
    pageViewSessions.size > 0 ? round2((interestedFromPageView / pageViewSessions.size) * 100) : 0;

  // 2) checkoutStep2Rate: % of unique checkout_opened sessions that reached step_2
  let step2FromCheckout = 0;
  for (const sid of checkoutOpenedSessions) {
    if (step2Sessions.has(sid)) step2FromCheckout += 1;
  }
  const checkoutStep2Rate =
    checkoutOpenedSessions.size > 0
      ? round2((step2FromCheckout / checkoutOpenedSessions.size) * 100)
      : 0;

  // 3) chargeGenerationRate: % of unique step_2 sessions that reached charge_created
  let chargeFromStep2 = 0;
  for (const sid of step2Sessions) {
    if (chargeCreatedSessions.has(sid)) chargeFromStep2 += 1;
  }
  const chargeGenerationRate =
    step2Sessions.size > 0 ? round2((chargeFromStep2 / step2Sessions.size) * 100) : 0;

  // 4) pixConversionRate: % of PIX charge_created orders that became paid
  let pixPaidCount = 0;
  for (const oid of pixChargeOrderIds) {
    if (paidByOrderId.has(oid)) pixPaidCount += 1;
  }
  const pixConversionRate =
    pixChargeOrderIds.size > 0 ? round2((pixPaidCount / pixChargeOrderIds.size) * 100) : 0;

  // 5) avgCostumesPerOrder: sum(quantity) across paid orders / paid order count
  const avgCostumesPerOrder =
    paidOrdersList.length > 0 ? round2(totalCostumesPaid / paidOrdersList.length) : 0;

  // 6) quadraLeadConversionRate: % of quadra_lead_submitted whose sessionId or leadHash appears in a paid order (or explicit quadra_lead_converted)
  const dedupedLeads = new Map<string, KpiEvent>();
  quadraLeads.forEach((lead, idx) => {
    const key = lead.leadHash?.trim() || lead.sessionId?.trim() || `idx_${idx}`;
    if (!dedupedLeads.has(key)) {
      dedupedLeads.set(key, lead);
    }
  });

  let quadraLeadsConverted = 0;
  for (const lead of dedupedLeads.values()) {
    const sid = lead.sessionId?.trim();
    const lHash = lead.leadHash?.trim();
    const convertedBySession = Boolean(
      sid && (paidSessions.has(sid) || explicitConvertedSessions.has(sid)),
    );
    const convertedByHash = Boolean(
      lHash && (paidLeadHashes.has(lHash) || explicitConvertedLeadHashes.has(lHash)),
    );
    if (convertedBySession || convertedByHash) {
      quadraLeadsConverted += 1;
    }
  }
  const quadraLeadConversionRate =
    dedupedLeads.size > 0 ? round2((quadraLeadsConverted / dedupedLeads.size) * 100) : 0;

  const kpis: KpiValues = {
    catalogInterestRate,
    checkoutStep2Rate,
    chargeGenerationRate,
    pixConversionRate,
    avgCostumesPerOrder,
    quadraLeadConversionRate,
  };

  const sampleSizes: KpiSampleSizes = {
    catalogInterestRate: pageViewSessions.size,
    checkoutStep2Rate: checkoutOpenedSessions.size,
    chargeGenerationRate: step2Sessions.size,
    pixConversionRate: pixChargeOrderIds.size,
    avgCostumesPerOrder: paidOrdersList.length,
    quadraLeadConversionRate: dedupedLeads.size,
  };

  const alerts: KpiAlert[] = [];
  const targetStatus = {} as Record<keyof KpiValues, KpiTargetStatus>;
  let metCount = 0;
  let evaluatedCount = 0;

  (Object.keys(KPI_TARGETS) as Array<keyof KpiValues>).forEach((kpi) => {
    const sampleSize = sampleSizes[kpi];
    const actual = kpis[kpi];
    const target = KPI_TARGETS[kpi];
    const met = sampleSize > 0 && actual >= target;

    targetStatus[kpi] = { actual, target, met, sampleSize };
    if (sampleSize > 0) {
      evaluatedCount += 1;
      if (met) {
        metCount += 1;
      } else {
        alerts.push({
          kpi,
          actual,
          target,
          sampleSize,
          message: `${KPI_LABELS[kpi]}: ${actual} abaixo da meta ${target} (amostra: ${sampleSize}).`,
        });
      }
    }
  });

  const totalKpisCount = Object.keys(KPI_TARGETS).length;
  const allTargetsMet = evaluatedCount === totalKpisCount && metCount === totalKpisCount;
  const summaryMessage = allTargetsMet
    ? 'Todas as 6 metas semanais foram batidas!'
    : evaluatedCount === 0
      ? 'Aguardando eventos suficientes para avaliar as 6 metas semanais.'
      : `${metCount} de ${totalKpisCount} metas batidas (${alerts.length} abaixo da meta).`;

  const byReferral: Record<string, ReferralStats> = {};
  for (const [code, acc] of referralAcc.entries()) {
    byReferral[code] = {
      events: acc.events,
      sessions: acc.sessions.size,
      chargesCreated: acc.chargesCreated,
      paidOrders: acc.paidOrders.size,
      costumesPaid: acc.costumesPaid,
      revenueBrl: round2(acc.revenueBrl),
    };
  }

  const averageTicketBrl =
    paidOrdersList.length > 0 ? round2(totalRevenueBrl / paidOrdersList.length) : 0;

  return {
    snapshotId: `snap_${now.toISOString().replace(/[:.]/g, '-')}`,
    generatedAt: now.toISOString(),
    windowStart: new Date(windowStartMs).toISOString(),
    windowEnd: now.toISOString(),
    windowDays: safeWindowDays,
    ...kpis,
    kpis,
    sampleSizes,
    counts: {
      pageViews: pageViewsCount,
      uniqueSessions: allUniqueSessions.size,
      alaDetailViews: alaDetailViewsCount,
      checkoutOpened: checkoutOpenedCount,
      step2: step2Count,
      step3: step3Count,
      chargesCreated: chargesCreatedCount,
      pixChargesCreated: pixChargeOrderIds.size,
      paidOrders: paidOrdersList.length,
      totalCostumesPaid,
      totalRevenueBrl: round2(totalRevenueBrl),
      averageTicketBrl,
      quadraLeadsSubmitted: dedupedLeads.size,
      quadraLeadsConverted,
    },
    byReferral,
    targets: KPI_TARGETS,
    targetStatus,
    allTargetsMet,
    summaryMessage,
    alerts,
  };
}

export async function getAnalyticsSummary(windowDays = 7): Promise<AnalyticsSummaryResponse> {
  const data = await readAllKpiData();
  const now = new Date();
  const live = computeKpiMetrics(data.events, now, windowDays);
  const snapshots = data.snapshots.slice(-MAX_SNAPSHOTS);
  const latestSnapshot = snapshots.length > 0 ? snapshots[snapshots.length - 1] : null;

  return {
    generatedAt: now.toISOString(),
    windowDays: live.windowDays,
    live,
    latestSnapshot,
    snapshots,
    byReferral: live.byReferral,
    targets: KPI_TARGETS,
    targetStatus: live.targetStatus,
    allTargetsMet: live.allTargetsMet,
    summaryMessage: live.summaryMessage,
    alerts: live.alerts,
  };
}
