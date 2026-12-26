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
// Pedido salvo neste aparelho (rodapé "Meu comprovante" e retorno por ?pedido=)
// ============================================================================

const CHECKOUT_SESSION_PREFIX = 'ni_checkout_';
/** Uma semana depois do desfile de 30/01/2027: a retirada da fantasia já terminou. */
const SAVED_ORDERS_EXPIRE_AT_MS = Date.parse('2027-02-07T00:00:00-03:00');
/** Compra feita perto ou depois do prazo ainda precisa sobreviver ao pagamento. */
const MIN_RETENTION_MS = 60 * 60 * 1000;

/** Item como foi cobrado. O catálogo pode mudar depois da compra; o comprovante não. */
export interface StoredCheckoutItem {
  alaId: string;
  alaCode: string;
  alaTitle: string;
  size: CostumeSize;
  unitPriceBrl: number;
  participantName?: string;
}

/** Nunca inclua CPF nem e-mail: o registro fica semanas no aparelho. */
export interface StoredCheckoutData {
  orderId: string;
  protocol: string;
  statusToken: string;
  status: 'PENDING' | 'PAID';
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
  items: StoredCheckoutItem[];
  pixPayload?: string;
  pixQrCodeBase64?: string;
  checkoutUrl?: string;
  timestamp: number;
}

function isStoredCheckout(value: unknown): value is StoredCheckoutData {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Partial<StoredCheckoutData>;
  return (
    typeof data.orderId === 'string' &&
    typeof data.protocol === 'string' &&
    typeof data.statusToken === 'string' &&
    typeof data.amountBrl === 'number' &&
    typeof data.timestamp === 'number' &&
    (data.status === 'PENDING' || data.status === 'PAID') &&
    (data.method === 'PIX' || data.method === 'CREDIT_CARD') &&
    Array.isArray(data.items) &&
    data.items.length > 0 &&
    data.items.every(
      (item) =>
        typeof item?.alaTitle === 'string' &&
        typeof item.alaCode === 'string' &&
        typeof item.size === 'string' &&
        typeof item.unitPriceBrl === 'number',
    )
  );
}

export function storeCheckoutSession(data: StoredCheckoutData): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      `${CHECKOUT_SESSION_PREFIX}${data.protocol}`,
      JSON.stringify(data),
    );
  } catch {
    // Ignore storage errors (private browsing, quota, etc.)
  }
}

/** Lê um pedido salvo. Registro vencido ou ilegível é apagado. */
export function getCheckoutSession(protocol: string): StoredCheckoutData | null {
  if (typeof window === 'undefined' || !protocol) return null;
  try {
    const raw = window.localStorage.getItem(`${CHECKOUT_SESSION_PREFIX}${protocol}`);
    if (!raw) return null;
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
    if (
      !isStoredCheckout(data) ||
      Date.now() >= Math.max(SAVED_ORDERS_EXPIRE_AT_MS, data.timestamp + MIN_RETENTION_MS)
    ) {
      clearCheckoutSession(protocol);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

/** Pedidos salvos neste aparelho, do mais recente para o mais antigo. */
export function listCheckoutSessions(): StoredCheckoutData[] {
  if (typeof window === 'undefined') return [];
  try {
    return Object.keys(window.localStorage)
      .filter((key) => key.startsWith(CHECKOUT_SESSION_PREFIX))
      .map((key) => getCheckoutSession(key.slice(CHECKOUT_SESSION_PREFIX.length)))
      .filter((order): order is StoredCheckoutData => order !== null)
      .sort((a, b) => b.timestamp - a.timestamp);
  } catch {
    return [];
  }
}

/** Marca o pedido salvo como pago e descarta os dados de cobrança, que não servem mais. */
export function markCheckoutSessionPaid(protocol: string): void {
  const saved = getCheckoutSession(protocol);
  if (!saved || saved.status === 'PAID') return;
  storeCheckoutSession({
    ...saved,
    status: 'PAID',
    pixPayload: undefined,
    pixQrCodeBase64: undefined,
    checkoutUrl: undefined,
  });
}

export function clearCheckoutSession(protocol: string): void {
  if (typeof window === 'undefined' || !protocol) return;
  try {
    window.localStorage.removeItem(`${CHECKOUT_SESSION_PREFIX}${protocol}`);
  } catch {
    // Ignore storage errors
  }
}
