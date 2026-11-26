/** Shared HTTP helpers for the serverless functions (Vercel Node runtime). */

export type HeaderMap = Record<string, string | string[] | undefined>;
export type QueryMap = Record<string, string | string[] | undefined>;

export interface ServerlessReq {
  method?: string;
  headers?: HeaderMap;
  query?: QueryMap;
  body?: unknown;
  socket?: { remoteAddress?: string };
}

export interface ServerlessRes {
  status(code: number): ServerlessRes;
  json(payload: unknown): void;
  setHeader?(name: string, value: string): void;
}

export function readHeader(headers: HeaderMap | undefined, name: string): string | undefined {
  if (!headers) return undefined;
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) {
      return Array.isArray(value) ? value[0] : value;
    }
  }
  return undefined;
}

export function readQuery(query: QueryMap | undefined, key: string): string | undefined {
  const raw = query?.[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > 0 ? trimmed : undefined;
}

export function readBearer(headers: HeaderMap | undefined): string | undefined {
  const auth = readHeader(headers, 'authorization') ?? '';
  return auth.startsWith('Bearer ') ? auth.slice(7).trim() || undefined : undefined;
}

/** Constant-time string comparison (avoids leaking secret length/prefix through timing). */
export function safeEqual(a: string | undefined, b: string | undefined): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

export function parseJsonBody(body: unknown): Record<string, unknown> | null {
  try {
    const parsed = typeof body === 'string' ? JSON.parse(body) : body;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

const IPV4_REGEX =
  /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;
const IPV6_REGEX = /^[0-9a-fA-F:]{2,39}$/;

/** Validates and normalizes an IPv4/IPv6 string (rejecting spoofed garbage or header injection). */
export function normalizeClientIp(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  let candidate = raw.trim();
  if (!candidate || candidate.length > 64) return undefined;

  if (candidate.startsWith('[')) {
    const closeIdx = candidate.indexOf(']');
    if (closeIdx <= 1) return undefined;
    candidate = candidate.slice(1, closeIdx);
  } else if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(candidate)) {
    candidate = candidate.slice(0, candidate.lastIndexOf(':'));
  }

  if (candidate.toLowerCase().startsWith('::ffff:')) {
    candidate = candidate.slice(7);
  }

  if (IPV4_REGEX.test(candidate)) {
    return candidate;
  }

  if (
    candidate.includes(':') &&
    IPV6_REGEX.test(candidate) &&
    !candidate.includes(':::') &&
    (candidate.match(/::/g)?.length ?? 0) <= 1
  ) {
    return candidate.toLowerCase();
  }

  return undefined;
}

function extractRightmostValidIp(headerValue: string | undefined): string | undefined {
  if (!headerValue) return undefined;
  const parts = headerValue.split(',');
  for (let i = parts.length - 1; i >= 0; i--) {
    const valid = normalizeClientIp(parts[i]);
    if (valid) return valid;
  }
  return undefined;
}

export function clientIp(req: ServerlessReq): string {
  // Prefer platform-set proxy headers (Vercel overwrites x-vercel-forwarded-for & x-real-ip)
  return (
    extractRightmostValidIp(readHeader(req.headers, 'x-vercel-forwarded-for')) ??
    normalizeClientIp(readHeader(req.headers, 'x-real-ip')) ??
    extractRightmostValidIp(readHeader(req.headers, 'x-forwarded-for')) ??
    normalizeClientIp(req.socket?.remoteAddress) ??
    'unknown'
  );
}

/**
 * Logs the real error server-side and answers with a generic message, so upstream
 * gateway responses (which may contain account details) never reach the browser.
 */
export function failInternal(res: ServerlessRes, context: string, error: unknown, publicMessage: string): void {
  console.error(`[${context}]`, error instanceof Error ? error.message : error);
  res.status(500).json({ error: publicMessage });
}

export function noStore(res: ServerlessRes): void {
  res.setHeader?.('Cache-Control', 'no-store');
}
