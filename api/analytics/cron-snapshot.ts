import { getEnv } from '../_lib/env.js';
import {
  clientIp,
  failInternal,
  noStore,
  readBearer,
  safeEqual,
  type ServerlessReq,
  type ServerlessRes,
} from '../_lib/http.js';
import { computeKpiMetrics, readWindowKpiData, saveSnapshot } from '../_lib/kpiStore.js';
import { checkRateLimit } from '../_lib/rateLimit.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  noStore(res);

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  const rl = await checkRateLimit('analytics_cron', clientIp(req), 10, 60);
  if (!rl.allowed) {
    res.status(429).json({ error: 'Muitas requisicoes de snapshot. Aguarde um momento.' });
    return;
  }

  // Fail closed: cron endpoint requires CRON_SECRET to prevent unauthenticated trigger/disclosure
  const cronSecret = getEnv('CRON_SECRET');
  if (!cronSecret) {
    res.status(503).json({
      error: 'Endpoint de cron desativado: configure CRON_SECRET no servidor.',
    });
    return;
  }

  const token = readBearer(req.headers);
  if (!safeEqual(token, cronSecret)) {
    res.status(401).json({ error: 'Token CRON_SECRET invalido.' });
    return;
  }

  try {
    const data = await readWindowKpiData(7);
    const snapshot = computeKpiMetrics(data.events, new Date(), 7);
    await saveSnapshot(snapshot);
    res.status(200).json({ ok: true, snapshot });
  } catch (error) {
    failInternal(res, 'analytics/cron-snapshot', error, 'Erro ao gerar snapshot KPI.');
  }
}
