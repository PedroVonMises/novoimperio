import { recordAudit } from './auditLog.js';
import { refuse, type ActionResult } from './delivery.js';
import { settlePaidOrderStock } from './orderStock.js';
import {
  acquireIdempotencyLock,
  getOrderRecord,
  patchOrderRecord,
  releaseIdempotencyLock,
} from './orderStore.js';

/** Tenta de novo a baixa de um pedido pago, por exemplo depois de repor o estoque. */
export async function retryOrderStock(orderId: string, operator: string): Promise<ActionResult> {
  const order = await getOrderRecord(orderId);
  if (!order) return refuse(404, 'Pedido nao encontrado.');
  if (order.status !== 'PAID' || !order.stockIssue) return { ok: true, order };

  await settlePaidOrderStock(order);
  const updated = (await getOrderRecord(orderId)) ?? order;
  if (updated.stockIssue) {
    return refuse(409, 'A baixa ainda nao foi possivel. Confira se ha unidades desse tamanho.');
  }
  await recordAudit({ operator, action: 'STOCK_SETTLED', protocol: order.protocol });
  return { ok: true, order: updated };
}

/** A diretoria resolveu fora do sistema; `settlePaidOrderStock` não volta a avisar. */
export async function resolveOrderStock(orderId: string, operator: string): Promise<ActionResult> {
  const lockKey = `settle:${orderId}`;
  if (!(await acquireIdempotencyLock(lockKey))) {
    return refuse(409, 'Este pedido esta sendo atualizado. Tente de novo.');
  }
  try {
    const order = await getOrderRecord(orderId);
    if (!order) return refuse(404, 'Pedido nao encontrado.');
    if (order.status !== 'PAID' || (!order.stockIssue && !order.paidAfterCancel)) {
      return { ok: true, order };
    }
    const updated = await patchOrderRecord(orderId, {
      stockIssue: undefined,
      paidAfterCancel: undefined,
      stockResolvedAt: new Date().toISOString(),
    });
    if (!updated) return refuse(404, 'Pedido nao encontrado.');
    await recordAudit({ operator, action: 'STOCK_RESOLVED', protocol: order.protocol });
    return { ok: true, order: updated };
  } finally {
    await releaseIdempotencyLock(lockKey);
  }
}
