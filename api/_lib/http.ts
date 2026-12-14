import { getEnv, isProduction } from './env.js';

/** Shared HTTP helpers for the serverless functions (Vercel Node runtime). */

export type HeaderMap = Record<string, string | string[] | undefined>;
export type QueryMap = Record<string, string | string[] | undefined>;

export interface ServerlessReq {
  method?: string;
  url?: string;
  headers?: HeaderMap;
  query?: QueryMap;
  body?: unknown;
  socket?: { remoteAddress?: string };
}

export interface ServerlessRes {
  status(code: number): ServerlessRes;
  json(payload: unknown): void;
  setHeader?(name: string, value: string | string[]): void;
  getHeader?(name: string): number | string | string[] | undefined;
}

export interface CookieOptions {
  httpOnly?: boolean;
  secure?: boolean;
  sameSite?: 'Strict' | 'Lax' | 'None';
  path?: string;
  maxAge?: number;
  expires?: Date;
  domain?: string;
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

export function noStorePrivate(res: ServerlessRes): void {
  res.setHeader?.('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader?.('Pragma', 'no-cache');
  res.setHeader?.('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  res.setHeader?.('Vary', 'Cookie');
}

function readAllHeaderValues(headers: HeaderMap | undefined, name: string): string[] {
  if (!headers) return [];
  const lower = name.toLowerCase();
  const values: string[] = [];
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== lower || value === undefined) continue;
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (typeof entry === 'string' && entry.length > 0) values.push(entry);
      }
    } else if (typeof value === 'string' && value.length > 0) {
      values.push(value);
    }
  }
  return values;
}

export function parseCookies(headers: HeaderMap | undefined): Record<string, string> {
  const result: Record<string, string> = Object.create(null) as Record<string, string>;
  const rawHeaders = readAllHeaderValues(headers, 'cookie');
  if (rawHeaders.length === 0) return result;

  const combined = rawHeaders.join('; ');
  for (const part of combined.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const rawName = part.slice(0, eqIndex).trim();
    if (
      !rawName ||
      rawName === '__proto__' ||
      rawName === 'constructor' ||
      rawName === 'prototype'
    ) {
      continue;
    }
    const rawValue = part.slice(eqIndex + 1).trim();
    try {
      result[rawName] = decodeURIComponent(rawValue);
    } catch {
      result[rawName] = rawValue;
    }
  }
  return result;
}

export function setCookie(
  res: ServerlessRes,
  name: string,
  value: string,
  options: CookieOptions = {},
): void {
  if (!res.setHeader) return;
  const parts: string[] = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path ?? '/'}`);
  if (typeof options.maxAge === 'number' && Number.isFinite(options.maxAge)) {
    parts.push(`Max-Age=${Math.max(0, Math.trunc(options.maxAge))}`);
  }
  if (options.expires instanceof Date && Number.isFinite(options.expires.getTime())) {
    parts.push(`Expires=${options.expires.toUTCString()}`);
  }
  if (options.domain) {
    parts.push(`Domain=${options.domain}`);
  }
  if (options.httpOnly) {
    parts.push('HttpOnly');
  }
  if (options.secure) {
    parts.push('Secure');
  }
  if (options.sameSite) {
    parts.push(`SameSite=${options.sameSite}`);
  }

  const serialized = parts.join('; ');
  const existing = res.getHeader?.('Set-Cookie');
  if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, serialized]);
  } else if (typeof existing === 'string' && existing.length > 0) {
    res.setHeader('Set-Cookie', [existing, serialized]);
  } else {
    res.setHeader('Set-Cookie', serialized);
  }
}

interface ParsedOrigin {
  origin: string;
  host: string;
  protocol: string;
}

function parseOriginLike(raw: string): ParsedOrigin | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.toLowerCase() === 'null') return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return {
      origin: parsed.origin.toLowerCase(),
      host: parsed.host.toLowerCase(),
      protocol: parsed.protocol.toLowerCase(),
    };
  } catch {
    return null;
  }
}

function firstCommaToken(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const first = raw.split(',')[0]?.trim().toLowerCase();
  return first && first.length > 0 ? first : undefined;
}

/**
 * Verifies same-origin browser metadata for state-changing admin endpoints.
 * Rejects Sec-Fetch-Site: cross-site (and same-site) and any Origin/Referer
 * diverging from Host/x-forwarded-host or PUBLIC_SITE_URL.
 */
export function isTrustedSameOrigin(req: ServerlessReq): boolean {
  const secFetchSite = readHeader(req.headers, 'sec-fetch-site')?.trim().toLowerCase();
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return false;
  }

  const originHeader = readHeader(req.headers, 'origin');
  const refererHeader = readHeader(req.headers, 'referer');

  if (originHeader === undefined && refererHeader === undefined) {
    return true;
  }

  const allowedHosts = new Set<string>();
  const allowedOrigins = new Set<string>();

  const forwardedHost = firstCommaToken(readHeader(req.headers, 'x-forwarded-host'));
  const hostHeader = firstCommaToken(readHeader(req.headers, 'host'));
  if (forwardedHost) allowedHosts.add(forwardedHost);
  if (hostHeader) allowedHosts.add(hostHeader);

  const publicSiteUrl = getEnv('PUBLIC_SITE_URL');
  if (publicSiteUrl) {
    const parsedPublic = parseOriginLike(publicSiteUrl);
    if (parsedPublic) {
      allowedOrigins.add(parsedPublic.origin);
      allowedHosts.add(parsedPublic.host);
    }
  }

  if (allowedHosts.size === 0 && allowedOrigins.size === 0) {
    return false;
  }

  const forwardedProto = firstCommaToken(readHeader(req.headers, 'x-forwarded-proto'));
  const requireHttps = forwardedProto === 'https' || (forwardedProto === undefined && isProduction());

  const matchesTrusted = (candidate: ParsedOrigin): boolean => {
    if (allowedOrigins.has(candidate.origin)) return true;
    if (!allowedHosts.has(candidate.host)) return false;
    if (requireHttps && candidate.protocol !== 'https:') {
      return false;
    }
    return true;
  };

  if (originHeader !== undefined) {
    const parsedOrigin = parseOriginLike(originHeader);
    if (!parsedOrigin || !matchesTrusted(parsedOrigin)) {
      return false;
    }
  }

  if (refererHeader !== undefined) {
    const parsedReferer = parseOriginLike(refererHeader);
    if (!parsedReferer || !matchesTrusted(parsedReferer)) {
      return false;
    }
  }

  return true;
}

const FORBIDDEN_QUERY_CREDENTIAL_KEYS = new Set([
  'token',
  'key',
  'adminkey',
  'apikey',
  'accesskey',
]);

/**
 * Returns true if the request attempts to pass credentials via URL query parameters
 * (?token=, ?key=, ?adminKey=, ?apiKey=, ?accessKey=), which must always be rejected.
 */
export function rejectQueryCredentials(req: ServerlessReq): boolean {
  if (req.query) {
    for (const [key, value] of Object.entries(req.query)) {
      if (value === undefined) continue;
      if (FORBIDDEN_QUERY_CREDENTIAL_KEYS.has(key.trim().toLowerCase())) {
        return true;
      }
    }
  }

  if (typeof req.url === 'string' && req.url.includes('?')) {
    const queryString = req.url.slice(req.url.indexOf('?') + 1);
    const params = new URLSearchParams(queryString);
    for (const key of params.keys()) {
      if (FORBIDDEN_QUERY_CREDENTIAL_KEYS.has(key.trim().toLowerCase())) {
        return true;
      }
    }
  }

  return false;
}
