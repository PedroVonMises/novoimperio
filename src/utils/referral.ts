import type { CostumeSize } from '../../shared/costumeCatalog';

export type FunnelEventName =
  | 'page_view'
  | 'ala_detail_view'
  | 'checkout_opened'
  | 'step_2'
  | 'step_3'
  | 'charge_created'
  | 'paid'
  | 'quadra_lead_submitted';

export type CheckoutEventName = FunnelEventName;

/** Only navigation/intent events are dispatched by the browser; financial events are recorded server-side. */
const BROWSER_DISPATCHABLE_EVENTS = new Set<FunnelEventName>([
  'page_view',
  'ala_detail_view',
  'checkout_opened',
  'step_2',
  'step_3',
  'quadra_lead_submitted',
]);

export interface PromoParams {
  alaId?: string;
  refCode?: string;
}

export interface CheckoutAnalyticsEvent {
  event: FunnelEventName;
  timestamp: string;
  sessionId: string;
  referralCode?: string;
  leadHash?: string;
  payload: Record<string, unknown>;
}

declare global {
  interface Window {
    __niAnalytics?: CheckoutAnalyticsEvent[];
  }
}

const REF_STORAGE_KEY = 'ni_referral_code';
const SESSION_STORAGE_KEY = 'ni_session_id';
const LEAD_HASH_STORAGE_KEY = 'ni_quadra_lead_hash';

let memorySessionId: string | null = null;
let memoryLeadHash: string | undefined;

function sanitizeParam(raw: string | null, maxLength = 64): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return undefined;
  return cleaned.slice(0, maxLength);
}

function createAnonymousId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ni-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function fnv1aHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Generates and caches an anonymous session ID in sessionStorage under 'ni_session_id'.
 */
export function getAnalyticsSessionId(): string {
  if (typeof window === 'undefined') {
    return 'server';
  }

  try {
    const existing = sanitizeParam(window.sessionStorage.getItem(SESSION_STORAGE_KEY), 64);
    if (existing) {
      memorySessionId = existing;
      return existing;
    }
  } catch {
    // sessionStorage unavailable
  }

  if (!memorySessionId) {
    memorySessionId = createAnonymousId();
  }

  try {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, memorySessionId);
  } catch {
    // Ignore storage restrictions
  }

  return memorySessionId;
}

/**
 * Hashes phone digits with a non-reversible FNV-1a hex string stored in sessionStorage
 * under 'ni_quadra_lead_hash' so Quadra leads can match paid orders without storing raw PII.
 */
export function setQuadraLeadHash(phoneDigits: string): string {
  const digits = phoneDigits.replace(/\D/g, '');
  const hash = `ql_${fnv1aHex(`novoimperio-2027:${digits}`)}`;
  memoryLeadHash = hash;

  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.setItem(LEAD_HASH_STORAGE_KEY, hash);
    } catch {
      // Ignore storage restrictions
    }
  }

  return hash;
}

/**
 * Retrieves the cached non-reversible Quadra lead hash if present.
 */
export function getQuadraLeadHash(): string | undefined {
  if (typeof window === 'undefined') {
    return memoryLeadHash;
  }

  try {
    const stored = sanitizeParam(window.sessionStorage.getItem(LEAD_HASH_STORAGE_KEY), 64);
    if (stored) {
      memoryLeadHash = stored;
      return stored;
    }
  } catch {
    // Ignore storage restrictions
  }

  return memoryLeadHash;
}

/**
 * Parses ?ala=<id>&ref=<code> from window.location.search.
 * Persists ref in sessionStorage so attribution survives navigation within the tab.
 */
export function parsePromoParams(): PromoParams {
  if (typeof window === 'undefined') {
    return {};
  }

  const searchParams = new URLSearchParams(window.location.search);
  const alaId = sanitizeParam(searchParams.get('ala'), 64);
  const urlRefCode = sanitizeParam(searchParams.get('ref'), 48);

  let refCode = urlRefCode;
  try {
    if (urlRefCode) {
      window.sessionStorage.setItem(REF_STORAGE_KEY, urlRefCode);
    } else {
      refCode = sanitizeParam(window.sessionStorage.getItem(REF_STORAGE_KEY), 48);
    }
  } catch {
    // sessionStorage may be unavailable in strict privacy contexts
  }

  return { alaId, refCode };
}

/**
 * Logs structured funnel events to window.__niAnalytics (and console in DEV only),
 * and dispatches browser-allowed events non-blockingly to /api/analytics/event.
 */
export function trackCheckoutEvent(
  eventName: FunnelEventName,
  payload: Record<string, unknown> = {},
): void {
  if (typeof window === 'undefined') return;

  const sessionId = getAnalyticsSessionId();
  const referralCode =
    typeof payload.referralCode === 'string' && payload.referralCode.trim()
      ? payload.referralCode.trim()
      : parsePromoParams().refCode;
  const leadHash = getQuadraLeadHash();
  const timestamp = new Date().toISOString();

  const entry: CheckoutAnalyticsEvent = {
    event: eventName,
    timestamp,
    sessionId,
    referralCode,
    leadHash,
    payload,
  };

  if (!Array.isArray(window.__niAnalytics)) {
    window.__niAnalytics = [];
  }
  window.__niAnalytics.push(entry);

  const viteEnv = (
    import.meta as unknown as {
      env?: { DEV?: boolean; PROD?: boolean; VITE_ENABLE_ANALYTICS_API?: string };
    }
  ).env;

  if (viteEnv?.DEV) {
    console.info('[NI Checkout Funnel]', eventName, entry);
  }

  if (!BROWSER_DISPATCHABLE_EVENTS.has(eventName)) {
    return;
  }

  const shouldDispatch =
    Boolean(viteEnv?.PROD) || viteEnv?.VITE_ENABLE_ANALYTICS_API === 'true';

  if (!shouldDispatch) return;

  const body = JSON.stringify({
    ...payload,
    event: eventName,
    type: eventName,
    sessionId,
    referralCode,
    leadHash,
    timestamp,
  });

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([body], { type: 'application/json' });
      const queued = navigator.sendBeacon('/api/analytics/event', blob);
      if (queued) return;
    }
  } catch {
    // Fall through to keepalive fetch
  }

  try {
    void fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {
      // Non-blocking analytics should never disrupt UX
    });
  } catch {
    // Ignore dispatch errors
  }
}

// ============================================================================
// Checkout recovery (InfinitePay redirect via ?pedido= + sessionStorage)
// ============================================================================

const CHECKOUT_SESSION_PREFIX = 'ni_checkout_';
const CHECKOUT_SESSION_TTL_MS = 60 * 60 * 1000; // 60 minutes (covers Pix/Card redirect)

export interface StoredCheckoutItem {
  alaId: string;
  size: CostumeSize;
  participantName: string;
}

export interface StoredCheckoutData {
  orderId: string;
  protocol: string;
  statusToken: string;
  provider?: 'asaas' | 'infinitepay' | 'demo';
  method: 'PIX' | 'CREDIT_CARD';
  amountBrl: number;
  subtotalBrl?: number;
  discountBrl?: number;
  couponCode?: string;
  installments?: number;
  buyerName?: string;
  buyerWhatsapp?: string;
  referralCode?: string;
  items?: StoredCheckoutItem[];
  pixPayload?: string;
  pixQrCodeBase64?: string;
  checkoutUrl?: string;
  timestamp: number;
}

/**
 * Stores checkout data in sessionStorage keyed by protocol.
 * Called when checkout/create succeeds so ?pedido= redirects can recover Pix/Cartão state.
 */
export function storeCheckoutSession(data: StoredCheckoutData): void {
  if (typeof window === 'undefined') return;
  try {
    const key = `${CHECKOUT_SESSION_PREFIX}${data.protocol}`;
    window.sessionStorage.setItem(key, JSON.stringify(data));
    const indexKey = `${CHECKOUT_SESSION_PREFIX}index`;
    const existingIndex = JSON.parse(
      window.sessionStorage.getItem(indexKey) || '{}',
    ) as Record<string, string>;
    existingIndex[data.protocol] = data.orderId;
    window.sessionStorage.setItem(indexKey, JSON.stringify(existingIndex));
  } catch {
    // Ignore storage errors (private browsing, quota, etc.)
  }
}

/**
 * Retrieves checkout data by protocol from sessionStorage.
 * Used for ?pedido= redirect recovery.
 */
export function getCheckoutSession(protocol: string): StoredCheckoutData | null {
  if (typeof window === 'undefined' || !protocol) return null;
  try {
    const key = `${CHECKOUT_SESSION_PREFIX}${protocol}`;
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const data = JSON.parse(raw) as StoredCheckoutData;
    if (Date.now() - data.timestamp > CHECKOUT_SESSION_TTL_MS) {
      window.sessionStorage.removeItem(key);
      return null;
    }
    // Sessions saved before a payment method was discontinued cannot be resumed
    if (data.method !== 'PIX' && data.method !== 'CREDIT_CARD') {
      window.sessionStorage.removeItem(key);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

/**
 * Clears checkout session data for a protocol.
 * Called after the user finishes/closes a confirmed PAID order.
 */
export function clearCheckoutSession(protocol: string): void {
  if (typeof window === 'undefined' || !protocol) return;
  try {
    const key = `${CHECKOUT_SESSION_PREFIX}${protocol}`;
    window.sessionStorage.removeItem(key);
    const indexKey = `${CHECKOUT_SESSION_PREFIX}index`;
    const existingIndex = JSON.parse(
      window.sessionStorage.getItem(indexKey) || '{}',
    ) as Record<string, string>;
    delete existingIndex[protocol];
    window.sessionStorage.setItem(indexKey, JSON.stringify(existingIndex));
  } catch {
    // Ignore storage errors
  }
}
