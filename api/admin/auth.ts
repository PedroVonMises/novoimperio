import {
  ADMIN_AUTH_FAIL_WINDOW_SECONDS,
  ADMIN_AUTH_MAX_TOTAL_ATTEMPTS,
  checkAdminLoginFailureLockout,
  clearAdminSessionCookie,
  createAdminSession,
  getAdminConfigStatus,
  readAdminSessionFromRequest,
  recordAdminLoginFailure,
  resolveAdminOperator,
  revokeAdminSession,
  setAdminSessionCookie,
  verifyAdminAccessKey,
} from '../_lib/adminAuth.js';
import {
  clientIp,
  isTrustedSameOrigin,
  noStorePrivate,
  parseJsonBody,
  rejectQueryCredentials,
  type ServerlessReq,
  type ServerlessRes,
} from '../_lib/http.js';
import { recordAudit } from '../_lib/auditLog.js';
import { checkRateLimit } from '../_lib/rateLimit.js';

interface AdminLoginBody {
  accessKey?: unknown;
  operator?: unknown;
}

export default async function handler(req: ServerlessReq, res: ServerlessRes): Promise<void> {
  noStorePrivate(res);

  if (req.method !== 'GET' && req.method !== 'POST' && req.method !== 'DELETE') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  if (rejectQueryCredentials(req)) {
    res.status(401).json({
      authenticated: false,
      error: 'Credenciais na URL nao sao permitidas.',
    });
    return;
  }

  const config = getAdminConfigStatus();
  if (!config.configured) {
    res.status(503).json({
      authenticated: false,
      error: config.reason,
    });
    return;
  }

  if (req.method === 'GET') {
    const session = await readAdminSessionFromRequest(req);
    if (!session) {
      res.status(401).json({
        authenticated: false,
        error: 'Sessao administrativa nao autenticada ou expirada.',
      });
      return;
    }

    res.status(200).json({
      authenticated: true,
      operator: session.operator,
      expiresAt: new Date(session.exp * 1000).toISOString(),
    });
    return;
  }

  if (req.method === 'DELETE') {
    if (!isTrustedSameOrigin(req)) {
      res.status(403).json({
        authenticated: false,
        error: 'Origem da requisicao nao autorizada.',
      });
      return;
    }

    const session = await readAdminSessionFromRequest(req);
    if (session) {
      await revokeAdminSession(session);
    }
    clearAdminSessionCookie(res);
    res.status(200).json({ authenticated: false });
    return;
  }

  // POST: authenticate and issue HttpOnly session cookie
  if (!isTrustedSameOrigin(req)) {
    res.status(403).json({
      authenticated: false,
      error: 'Origem da requisicao nao autorizada.',
    });
    return;
  }

  const ip = clientIp(req);

  const totalRl = await checkRateLimit(
    'admin_auth_total',
    ip,
    ADMIN_AUTH_MAX_TOTAL_ATTEMPTS,
    ADMIN_AUTH_FAIL_WINDOW_SECONDS,
  );
  if (!totalRl.allowed) {
    const retryAfterSeconds = Math.max(1, Math.ceil((totalRl.resetAtMs - Date.now()) / 1000));
    res.setHeader?.('Retry-After', String(retryAfterSeconds));
    res.status(429).json({
      error: 'Muitas tentativas de autenticacao. Aguarde antes de tentar novamente.',
      retryAfterSeconds,
    });
    return;
  }

  const lockout = await checkAdminLoginFailureLockout(ip);
  if (lockout.locked) {
    res.setHeader?.('Retry-After', String(lockout.retryAfterSeconds));
    res.status(429).json({
      error: 'Acesso temporariamente bloqueado por excesso de tentativas invalidas.',
      retryAfterSeconds: lockout.retryAfterSeconds,
    });
    return;
  }

  const parsed = parseJsonBody(req.body);
  if (!parsed) {
    await recordAdminLoginFailure(ip);
    res.status(400).json({
      authenticated: false,
      error: 'Corpo da requisicao invalido.',
    });
    return;
  }

  const body = parsed as AdminLoginBody;
  const accessKey = typeof body.accessKey === 'string' ? body.accessKey : undefined;

  if (!verifyAdminAccessKey(accessKey)) {
    await recordAdminLoginFailure(ip);
    res.status(401).json({
      authenticated: false,
      error: 'Chave administrativa invalida.',
    });
    return;
  }

  const operatorResult = resolveAdminOperator(body.operator);
  if (!operatorResult.ok) {
    await recordAdminLoginFailure(ip);
    res.status(403).json({
      authenticated: false,
      error: operatorResult.error,
    });
    return;
  }

  const { token, session, expiresAt } = createAdminSession(operatorResult.operator);
  setAdminSessionCookie(res, token);
  await recordAudit({ operator: session.operator, action: 'LOGIN' });

  res.status(200).json({
    authenticated: true,
    operator: session.operator,
    expiresAt,
  });
}
