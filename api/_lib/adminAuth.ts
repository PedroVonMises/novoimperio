import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { getEnv, isProduction } from './env.js';
import {
  parseCookies,
  setCookie,
  type ServerlessReq,
  type ServerlessRes,
} from './http.js';
import { hasRedisConfig, redisCommand } from './redis.js';

export const ADMIN_SESSION_TTL_SECONDS = 7200; // 2 hours
export const ADMIN_AUTH_FAIL_WINDOW_SECONDS = 15 * 60; // 15 minutes
export const ADMIN_AUTH_MAX_FAILURES = 5;
export const ADMIN_AUTH_MAX_TOTAL_ATTEMPTS = 20;

const MIN_PRODUCTION_ADMIN_KEY_LENGTH = 16;
const REVOKED_MEMORY_KEY = '__niAdminRevokedSessions2027';
const FAIL_MEMORY_KEY = '__niAdminAuthFailures2027';
const DEFAULT_OPERATOR_NAME = 'Equipe Novo Imperio';
const CPF_ENC_PREFIX = 'enc:v1:';

export interface AdminSessionPayload {
  jti: string;
  operator: string;
  iat: number;
  exp: number;
}

export type AdminConfigStatus =
  | { configured: true; adminKey: string }
  | { configured: false; reason: string };

interface MemoryFailWindow {
  count: number;
  resetAtMs: number;
}

function getRevokedMemoryMap(): Map<string, number> {
  const g = globalThis as Record<string, unknown>;
  if (!g[REVOKED_MEMORY_KEY]) {
    g[REVOKED_MEMORY_KEY] = new Map<string, number>();
  }
  return g[REVOKED_MEMORY_KEY] as Map<string, number>;
}

function getFailMemoryMap(): Map<string, MemoryFailWindow> {
  const g = globalThis as Record<string, unknown>;
  if (!g[FAIL_MEMORY_KEY]) {
    g[FAIL_MEMORY_KEY] = new Map<string, MemoryFailWindow>();
  }
  return g[FAIL_MEMORY_KEY] as Map<string, MemoryFailWindow>;
}

export function resetAdminAuthStateForTests(): void {
  getRevokedMemoryMap().clear();
  getFailMemoryMap().clear();
}

function revokedRedisKey(jti: string): string {
  return `ni:admin:revoked:${jti}`;
}

function failRedisKey(ip: string): string {
  const safeIp = ip.replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, 80) || 'unknown';
  return `ni:admin:auth_fail:${safeIp}`;
}

function sha256Digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

/**
 * Fail-closed check for ADMIN_API_KEY configuration.
 * In production, requires at least 16 characters.
 */
export function getAdminConfigStatus(): AdminConfigStatus {
  const adminKey = getEnv('ADMIN_API_KEY')?.trim();
  if (!adminKey) {
    return {
      configured: false,
      reason: 'Painel administrativo desativado: configure ADMIN_API_KEY no servidor.',
    };
  }
  if (isProduction() && adminKey.length < MIN_PRODUCTION_ADMIN_KEY_LENGTH) {
    return {
      configured: false,
      reason:
        'Painel administrativo desativado: ADMIN_API_KEY precisa ter pelo menos 16 caracteres em producao.',
    };
  }
  return { configured: true, adminKey };
}

/**
 * Constant-time verification of accessKey using SHA-256 digests + timingSafeEqual.
 * Prevents leaking secret length or prefix via timing side channels.
 */
export function verifyAdminAccessKey(candidate: string | undefined): boolean {
  if (typeof candidate !== 'string') return false;
  const trimmedCandidate = candidate.trim();
  if (trimmedCandidate.length === 0) return false;

  const config = getAdminConfigStatus();
  if (!config.configured) return false;

  const candidateDigest = sha256Digest(trimmedCandidate);
  const expectedDigest = sha256Digest(config.adminKey);
  return timingSafeEqual(candidateDigest, expectedDigest);
}

/**
 * Validates and normalizes the operator display name.
 * When ADMIN_ALLOWED_OPERATORS (CSV) is configured, enforces case-insensitive membership.
 */
export function resolveAdminOperator(
  rawOperator: unknown,
): { ok: true; operator: string } | { ok: false; error: string } {
  const cleaned =
    typeof rawOperator === 'string'
      ? rawOperator
          .replace(/[\u0000-\u001F\u007F]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 64)
      : '';

  const allowlistRaw = getEnv('ADMIN_ALLOWED_OPERATORS');
  if (allowlistRaw) {
    const allowedEntries = allowlistRaw
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);

    if (allowedEntries.length > 0) {
      if (!cleaned) {
        return {
          ok: false,
          error: 'Informe o identificador do operador autorizado.',
        };
      }
      const lowerCandidate = cleaned.toLowerCase();
      const matched = allowedEntries.find((entry) => entry.toLowerCase() === lowerCandidate);
      if (!matched) {
        return {
          ok: false,
          error: 'Operador nao autorizado para acesso ao painel administrativo.',
        };
      }
      return { ok: true, operator: matched };
    }
  }

  return { ok: true, operator: cleaned || DEFAULT_OPERATOR_NAME };
}

export function getAdminSessionCookieName(): string {
  return isProduction() ? '__Host-ni_admin_session' : 'ni_admin_session';
}

function getSessionHmacKey(): Buffer | null {
  const config = getAdminConfigStatus();
  if (!config.configured) return null;

  const explicitSecret = getEnv('ADMIN_SESSION_SECRET')?.trim();
  if (explicitSecret) {
    return createHash('sha256')
      .update(`ni-admin-session:v1:explicit:${explicitSecret}`, 'utf8')
      .digest();
  }

  // Domain-separated key derivation from ADMIN_API_KEY when ADMIN_SESSION_SECRET is unset
  return createHash('sha256')
    .update(`ni-admin-session:v1:derived:${config.adminKey}`, 'utf8')
    .digest();
}

function signSessionPayload(encodedPayload: string, key: Buffer): string {
  return createHmac('sha256', key).update(encodedPayload, 'utf8').digest('base64url');
}

export function createAdminSession(operator: string): {
  token: string;
  session: AdminSessionPayload;
  expiresAt: string;
} {
  const key = getSessionHmacKey();
  if (!key) {
    throw new Error('ADMIN_API_KEY nao configurada para emissao de sessao.');
  }

  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + ADMIN_SESSION_TTL_SECONDS;
  const session: AdminSessionPayload = {
    jti: randomBytes(16).toString('hex'),
    operator,
    iat,
    exp,
  };

  const encodedPayload = Buffer.from(JSON.stringify(session), 'utf8').toString('base64url');
  const signature = signSessionPayload(encodedPayload, key);
  return {
    token: `${encodedPayload}.${signature}`,
    session,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

export function setAdminSessionCookie(res: ServerlessRes, token: string): void {
  setCookie(res, getAdminSessionCookieName(), token, {
    httpOnly: true,
    secure: isProduction(),
    sameSite: 'Strict',
    path: '/',
    maxAge: ADMIN_SESSION_TTL_SECONDS,
  });
}

export function clearAdminSessionCookie(res: ServerlessRes): void {
  setCookie(res, getAdminSessionCookieName(), '', {
    httpOnly: true,
    secure: isProduction(),
    sameSite: 'Strict',
    path: '/',
    maxAge: 0,
  });
}

function pruneExpiredRevocations(map: Map<string, number>, nowMs: number): void {
  if (map.size <= 1000) return;
  for (const [jti, expMs] of map.entries()) {
    if (expMs <= nowMs) map.delete(jti);
  }
}

export async function revokeAdminSession(session: AdminSessionPayload): Promise<void> {
  const nowSec = Math.floor(Date.now() / 1000);
  const remainingSec = Math.max(1, session.exp - nowSec);
  const expMs = Date.now() + remainingSec * 1000;

  const mem = getRevokedMemoryMap();
  pruneExpiredRevocations(mem, Date.now());
  mem.set(session.jti, expMs);

  if (hasRedisConfig()) {
    await redisCommand(['SET', revokedRedisKey(session.jti), '1', 'EX', remainingSec]);
  }
}

export async function isSessionRevoked(jti: string): Promise<boolean> {
  if (!jti) return true;

  const nowMs = Date.now();
  const mem = getRevokedMemoryMap();
  const localExp = mem.get(jti);
  if (localExp !== undefined) {
    if (localExp > nowMs) return true;
    mem.delete(jti);
  }

  if (hasRedisConfig()) {
    const res = await redisCommand(['GET', revokedRedisKey(jti)]);
    if (!res.ok) {
      // Fail closed in production if revocation store cannot be checked
      return isProduction();
    }
    return res.result !== null && res.result !== undefined;
  }

  return false;
}

export async function verifyAdminSessionToken(
  token: string | undefined,
): Promise<AdminSessionPayload | null> {
  if (typeof token !== 'string' || token.length === 0) return null;

  const key = getSessionHmacKey();
  if (!key) return null;

  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf('.')) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!encodedPayload || !providedSig) return null;

  const expectedSigBuf = createHmac('sha256', key).update(encodedPayload, 'utf8').digest();
  let providedSigBuf: Buffer;
  try {
    providedSigBuf = Buffer.from(providedSig, 'base64url');
  } catch {
    return null;
  }

  if (providedSigBuf.length !== expectedSigBuf.length) return null;
  if (!timingSafeEqual(providedSigBuf, expectedSigBuf)) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const candidate = parsed as Partial<AdminSessionPayload>;
  if (
    typeof candidate.jti !== 'string' ||
    candidate.jti.length === 0 ||
    typeof candidate.operator !== 'string' ||
    candidate.operator.length === 0 ||
    typeof candidate.iat !== 'number' ||
    !Number.isFinite(candidate.iat) ||
    typeof candidate.exp !== 'number' ||
    !Number.isFinite(candidate.exp)
  ) {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (candidate.exp <= nowSec || candidate.exp - candidate.iat > ADMIN_SESSION_TTL_SECONDS + 60) {
    return null;
  }

  if (await isSessionRevoked(candidate.jti)) {
    return null;
  }

  return {
    jti: candidate.jti,
    operator: candidate.operator,
    iat: candidate.iat,
    exp: candidate.exp,
  };
}

export async function readAdminSessionFromRequest(
  req: ServerlessReq,
): Promise<AdminSessionPayload | null> {
  const cookies = parseCookies(req.headers);
  const token = cookies[getAdminSessionCookieName()];
  return verifyAdminSessionToken(token);
}

/**
 * Checks whether an IP is currently locked out due to failed admin login attempts
 * (max 5 failures per 15-minute window).
 */
export async function checkAdminLoginFailureLockout(
  ip: string,
): Promise<{ locked: false } | { locked: true; retryAfterSeconds: number }> {
  const nowMs = Date.now();

  if (hasRedisConfig()) {
    const key = failRedisKey(ip);
    const countRes = await redisCommand(['GET', key]);
    if (countRes.ok && countRes.result !== null && countRes.result !== undefined) {
      const count = Number(countRes.result);
      if (Number.isFinite(count) && count >= ADMIN_AUTH_MAX_FAILURES) {
        const ttlRes = await redisCommand(['TTL', key]);
        const ttl =
          ttlRes.ok && typeof ttlRes.result === 'number' && ttlRes.result > 0
            ? Math.ceil(ttlRes.result)
            : ADMIN_AUTH_FAIL_WINDOW_SECONDS;
        return { locked: true, retryAfterSeconds: ttl };
      }
      return { locked: false };
    }
  }

  const map = getFailMemoryMap();
  const entry = map.get(ip);
  if (!entry || entry.resetAtMs <= nowMs) {
    if (entry) map.delete(ip);
    return { locked: false };
  }

  if (entry.count >= ADMIN_AUTH_MAX_FAILURES) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAtMs - nowMs) / 1000)),
    };
  }

  return { locked: false };
}

/**
 * Records a failed admin authentication attempt for an IP (15-minute window).
 */
export async function recordAdminLoginFailure(ip: string): Promise<void> {
  const nowMs = Date.now();

  if (hasRedisConfig()) {
    const key = failRedisKey(ip);
    const incrRes = await redisCommand(['INCR', key]);
    if (incrRes.ok) {
      const count = Number(incrRes.result);
      if (count === 1) {
        await redisCommand(['EXPIRE', key, ADMIN_AUTH_FAIL_WINDOW_SECONDS]);
      }
      return;
    }
  }

  const map = getFailMemoryMap();
  if (map.size > 5000) {
    for (const [k, v] of map.entries()) {
      if (v.resetAtMs <= nowMs) map.delete(k);
    }
  }

  const existing = map.get(ip);
  if (!existing || existing.resetAtMs <= nowMs) {
    map.set(ip, {
      count: 1,
      resetAtMs: nowMs + ADMIN_AUTH_FAIL_WINDOW_SECONDS * 1000,
    });
    return;
  }

  existing.count += 1;
}

// =============================================================================
// Transparent AES-256-GCM at-rest encryption & formatting for buyer CPF
// =============================================================================

function resolvePiiEncryptionKey(): Buffer | null {
  const raw = getEnv('ORDER_PII_ENCRYPTION_KEY')?.trim();
  if (!raw) return null;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, 'hex');
  }
  return createHash('sha256').update(raw, 'utf8').digest();
}

/**
 * Encrypts buyer CPF digits using AES-256-GCM (enc:v1:<iv>:<tag>:<ciphertext>) when
 * ORDER_PII_ENCRYPTION_KEY is configured; otherwise returns plain digits for backwards compatibility.
 */
export function encryptCpfForStorage(rawCpf: string): string {
  const digits = rawCpf.replace(/\D/g, '');
  if (!digits) return '';

  const key = resolvePiiEncryptionKey();
  if (!key) return digits;

  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(digits, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${CPF_ENC_PREFIX}${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

/**
 * Decrypts a stored buyer CPF (supports both enc:v1 AES-256-GCM envelopes and legacy plaintext digits).
 */
export function decryptCpfFromStorage(stored: string | undefined): string {
  if (typeof stored !== 'string' || stored.trim().length === 0) return '';
  const trimmed = stored.trim();

  if (!trimmed.startsWith(CPF_ENC_PREFIX)) {
    return trimmed.replace(/\D/g, '');
  }

  const parts = trimmed.split(':');
  if (parts.length !== 5) return '';

  const key = resolvePiiEncryptionKey();
  if (!key) return '';

  try {
    const iv = Buffer.from(parts[2], 'base64url');
    const tag = Buffer.from(parts[3], 'base64url');
    const ciphertext = Buffer.from(parts[4], 'base64url');
    if (iv.length !== 12 || tag.length !== 16) return '';

    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    return decrypted.replace(/\D/g, '');
  } catch {
    return '';
  }
}

/** Formats 11 CPF digits as 000.000.000-00. */
export function formatCpf(rawCpf: string): string {
  const digits = rawCpf.replace(/\D/g, '');
  if (digits.length !== 11) return digits;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

/** Masks the first 6 CPF digits while keeping the last 5 visible: ***.***.000-00. */
export function maskCpf(rawCpf: string): string {
  const digits = rawCpf.replace(/\D/g, '');
  if (digits.length !== 11) return '';
  return `***.***.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}
