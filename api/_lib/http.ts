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

export function clientIp(req: ServerlessReq): string {
  const forwarded = readHeader(req.headers, 'x-forwarded-for');
  const first = forwarded?.split(',')[0]?.trim();
  return first || readHeader(req.headers, 'x-real-ip') || req.socket?.remoteAddress || 'unknown';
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
