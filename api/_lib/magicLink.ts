/**
 * Server-side validation for the exclusive Ala Amigos do Império magic link.
 * NEVER import this module from frontend (src/) code so the default token stays server-only.
 */

import { getEnv } from './env.js';
import { readHeader, safeEqual, type ServerlessReq } from './http.js';

export const DEFAULT_AMIGOS_MAGIC_TOKEN = 'ni70-amigos-imperio-2027-oficial';

export function getExpectedAmigosMagicToken(): string {
  const configured = getEnv('AMIGOS_MAGIC_LINK_TOKEN')?.trim();
  return configured && configured.length > 0 ? configured : DEFAULT_AMIGOS_MAGIC_TOKEN;
}

export function isValidAmigosMagicToken(provided: unknown): boolean {
  if (typeof provided !== 'string') return false;
  const trimmed = provided.trim();
  if (!trimmed) return false;
  return safeEqual(trimmed, getExpectedAmigosMagicToken());
}

/**
 * Extracts the magic-link token from x-magic-token header first, or optional JSON body.
 * Never reads from URL query string on API endpoints to prevent log/Referer leakage.
 */
export function readMagicTokenFromRequest(
  req: ServerlessReq,
  body?: { magicToken?: unknown } | null,
): string | undefined {
  const fromHeader = readHeader(req.headers, 'x-magic-token')?.trim();
  if (fromHeader) return fromHeader;
  if (body && typeof body.magicToken === 'string') {
    const fromBody = body.magicToken.trim();
    if (fromBody) return fromBody;
  }
  return undefined;
}
