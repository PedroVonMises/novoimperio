export type CheckoutEventName =
  | 'checkout_opened'
  | 'step_2'
  | 'step_3'
  | 'charge_created'
  | 'paid';

export interface PromoParams {
  alaId?: string;
  refCode?: string;
}

export interface CheckoutAnalyticsEvent {
  event: CheckoutEventName;
  timestamp: string;
  payload: Record<string, unknown>;
}

declare global {
  interface Window {
    __niAnalytics?: CheckoutAnalyticsEvent[];
  }
}

const REF_STORAGE_KEY = 'ni_referral_code';

function sanitizeParam(raw: string | null, maxLength = 64): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/\s+/g, '');
  if (!cleaned) return undefined;
  return cleaned.slice(0, maxLength);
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
 * Logs structured checkout funnel events to console and window.__niAnalytics.
 */
export function trackCheckoutEvent(
  eventName: CheckoutEventName,
  payload: Record<string, unknown> = {},
): void {
  if (typeof window === 'undefined') return;

  const entry: CheckoutAnalyticsEvent = {
    event: eventName,
    timestamp: new Date().toISOString(),
    payload,
  };

  if (!Array.isArray(window.__niAnalytics)) {
    window.__niAnalytics = [];
  }
  window.__niAnalytics.push(entry);

  console.info('[NI Checkout Funnel]', eventName, entry);
}
