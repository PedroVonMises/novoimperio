import { requireAdminSession } from '../_lib/adminGuard.js';
import { serializeOrderRecord } from '../_lib/adminOrders.js';
import { listAudit } from '../_lib/auditLog.js';
import { setDelivered, type ActionResult } from '../_lib/delivery.js';
import {
  failInternal,
  parseJsonBody,
  readQuery,
  type ServerlessReq,
  type ServerlessRes,
} from '../_lib/http.js';
import { resolveOrderStock, retryOrderStock } from '../_lib/stockOps.js';

const MAX_ORDER_ID_LENGTH = 128;

const ORDER_ACTIONS = new Map<
  unknown,
  (orderId: string, operator: string) => Promise<ActionResult>
>([
  ['deliver', (orderId, operator) => setDelivered(orderId, true, operator)],
  ['undo_delivery', (orderId, operator) => setDelivered(orderId, false, operator)],
  ['retry_stock', retryOrderStock],
  ['resolve_stock', resolveOrderStock],
]);

/**
 * Operações do painel em uma rota só: o plano gratuito da Vercel aceita 12 funções, e esta é a 12ª.
 *
 * GET  ?view=history
 * POST { action, orderId }, com uma ação de ORDER_ACTIONS
 */
export default async function handler(req: ServerlessReq, res: ServerlessRes): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  const session = await requireAdminSession(req, res, {
    bucket: 'admin_operations',
    maxPerMinute: 60,
  });
  if (!session) return;

  try {
    if (req.method === 'GET') {
      if (readQuery(req.query, 'view') === 'history') {
        res.status(200).json({ entries: await listAudit() });
        return;
      }
      res.status(400).json({ error: 'Consulta desconhecida.' });
      return;
    }

    const body = parseJsonBody(req.body);
    const orderAction = ORDER_ACTIONS.get(body?.action);
    if (orderAction) {
      const orderId = typeof body?.orderId === 'string' ? body.orderId.trim() : '';
      if (!orderId || orderId.length > MAX_ORDER_ID_LENGTH) {
        res.status(400).json({ error: 'orderId obrigatorio.' });
        return;
      }
      const result = await orderAction(orderId, session.operator);
      if (!result.ok) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json({ order: serializeOrderRecord(result.order) });
      return;
    }
    res.status(400).json({ error: 'Acao desconhecida.' });
  } catch (error) {
    failInternal(res, 'admin/operations', error, 'Nao foi possivel concluir a operacao.');
  }
}
