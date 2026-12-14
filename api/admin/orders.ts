import {
  getAdminConfigStatus,
  readAdminSessionFromRequest,
} from '../_lib/adminAuth.js';
import { buildAdminOrdersReport } from '../_lib/adminOrders.js';
import {
  clientIp,
  failInternal,
  noStorePrivate,
  readQuery,
  rejectQueryCredentials,
  type ServerlessReq,
  type ServerlessRes,
} from '../_lib/http.js';
import { checkRateLimit } from '../_lib/rateLimit.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes): Promise<void> {
  noStorePrivate(res);

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  if (rejectQueryCredentials(req)) {
    res.status(401).json({ error: 'Credenciais na URL nao sao permitidas.' });
    return;
  }

  const rl = await checkRateLimit('admin_orders', clientIp(req), 60, 60);
  if (!rl.allowed) {
    const retryAfterSeconds = Math.max(1, Math.ceil((rl.resetAtMs - Date.now()) / 1000));
    res.setHeader?.('Retry-After', String(retryAfterSeconds));
    res.status(429).json({
      error: 'Muitas consultas administrativas. Aguarde um momento.',
      retryAfterSeconds,
    });
    return;
  }

  const config = getAdminConfigStatus();
  if (!config.configured) {
    res.status(503).json({ error: config.reason });
    return;
  }

  const session = await readAdminSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Sessao administrativa invalida ou expirada.' });
    return;
  }

  try {
    const report = await buildAdminOrdersReport({
      status: readQuery(req.query, 'status'),
      method: readQuery(req.query, 'method'),
      alaId: readQuery(req.query, 'alaId'),
      search: readQuery(req.query, 'search'),
      from: readQuery(req.query, 'from'),
      to: readQuery(req.query, 'to'),
      sort: readQuery(req.query, 'sort'),
    });

    res.status(200).json(report);
  } catch (error) {
    failInternal(res, 'admin/orders', error, 'Erro ao consultar pedidos administrativos.');
  }
}
