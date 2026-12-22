import {
  getAdminConfigStatus,
  readAdminSessionFromRequest,
  type AdminSessionPayload,
} from './adminAuth.js';
import {
  clientIp,
  isTrustedSameOrigin,
  noStorePrivate,
  rejectQueryCredentials,
  type ServerlessReq,
  type ServerlessRes,
} from './http.js';
import { checkRateLimit } from './rateLimit.js';

/**
 * Exige sessão administrativa válida (e mesma origem em escritas).
 * Quando recusa, já respondeu à requisição e devolve null.
 */
export async function requireAdminSession(
  req: ServerlessReq,
  res: ServerlessRes,
  options: { bucket: string; maxPerMinute: number },
): Promise<AdminSessionPayload | null> {
  noStorePrivate(res);

  if (rejectQueryCredentials(req)) {
    res.status(401).json({ error: 'Credenciais na URL nao sao permitidas.' });
    return null;
  }

  const rl = await checkRateLimit(options.bucket, clientIp(req), options.maxPerMinute, 60);
  if (!rl.allowed) {
    const retryAfterSeconds = Math.max(1, Math.ceil((rl.resetAtMs - Date.now()) / 1000));
    res.setHeader?.('Retry-After', String(retryAfterSeconds));
    res.status(429).json({ error: 'Muitas acoes em sequencia. Aguarde um momento.', retryAfterSeconds });
    return null;
  }

  const config = getAdminConfigStatus();
  if (!config.configured) {
    res.status(503).json({ error: config.reason });
    return null;
  }

  if (req.method !== 'GET' && !isTrustedSameOrigin(req)) {
    res.status(403).json({ error: 'Origem da requisicao nao autorizada.' });
    return null;
  }

  const session = await readAdminSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Sessao administrativa invalida ou expirada.' });
    return null;
  }
  return session;
}
