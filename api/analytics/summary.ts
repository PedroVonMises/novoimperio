import { getEnv } from '../_lib/env.js';
import {
  clientIp,
  failInternal,
  noStore,
  readBearer,
  readHeader,
  readQuery,
  safeEqual,
  type ServerlessReq,
  type ServerlessRes,
} from '../_lib/http.js';
import { getAnalyticsSummary } from '../_lib/kpiStore.js';
import { checkRateLimit } from '../_lib/rateLimit.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  noStore(res);

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  const rl = await checkRateLimit('analytics_summary', clientIp(req), 30, 60);
  if (!rl.allowed) {
    res.status(429).json({ error: 'Muitas consultas administrativas. Aguarde um momento.' });
    return;
  }

  // Fail closed: admin endpoint must never be publicly accessible if ADMIN_API_KEY is unset
  const adminKey = getEnv('ADMIN_API_KEY');
  if (!adminKey) {
    res.status(503).json({
      error: 'Endpoint administrativo desativado: configure ADMIN_API_KEY no servidor.',
    });
    return;
  }

  const xAdminKey = readHeader(req.headers, 'x-admin-key')?.trim();
  const bearerToken = readBearer(req.headers);
  if (!safeEqual(xAdminKey, adminKey) && !safeEqual(bearerToken, adminKey)) {
    res.status(401).json({ error: 'Chave administrativa invalida.' });
    return;
  }

  const windowParam = readQuery(req.query, 'windowDays');
  const parsedWindow = Number(windowParam ?? 7);
  const windowDays =
    Number.isFinite(parsedWindow) && parsedWindow >= 1
      ? Math.min(90, Math.trunc(parsedWindow))
      : 7;

  try {
    const summary = await getAnalyticsSummary(windowDays);
    res.status(200).json(summary);
  } catch (error) {
    failInternal(res, 'analytics/summary', error, 'Erro ao consultar resumo KPI.');
  }
}
