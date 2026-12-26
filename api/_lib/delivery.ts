import { recordAudit } from './auditLog.js';
import { returnOrderStock } from './orderStock.js';
import {
  acquireIdempotencyLock,
  getOrderRecord,
  openDispute,
  patchOrderRecord,
  releaseIdempotencyLock,
  type OrderRecord,
} from './orderStore.js';

export type ActionResult =
  | { ok: true; order: OrderRecord }
  | { ok: false; status: number; error: string };

export const refuse = (status: number, error: string): ActionResult => ({ ok: false, status, error });

/**
 * Marca ou desfaz a retirada. A trava impede que dois aparelhos entreguem o mesmo pedido.
 * Com contestação ou estorno parcial em aberto, a entrega exige `despiteDispute`.
 */
export async function setDelivered(
  orderId: string,
  delivered: boolean,
  operator: string,
  despiteDispute = false,
): Promise<ActionResult> {
  const lockKey = `deliver:${orderId}`;
  if (!(await acquireIdempotencyLock(lockKey))) {
    return refuse(409, 'Este pedido esta sendo atualizado em outro aparelho. Tente de novo.');
  }

  try {
    const order = await getOrderRecord(orderId);
    if (!order) return refuse(404, 'Pedido nao encontrado.');
    if (delivered && order.deliveredAt) {
      return refuse(409, `Este pedido ja foi entregue por ${order.deliveredBy ?? 'outra pessoa'}.`);
    }
    if (delivered && order.status !== 'PAID') {
      return refuse(409, 'So pedidos pagos podem ser entregues.');
    }
    const disputed = delivered && openDispute(order) !== undefined;
    if (disputed && !despiteDispute) {
      return refuse(409, 'O pagamento foi contestado ou estornado em parte. Confirme antes de entregar.');
    }
    if (!delivered && !order.deliveredAt) return { ok: true, order };

    const updated = await patchOrderRecord(orderId, {
      deliveredAt: delivered ? new Date().toISOString() : undefined,
      deliveredBy: delivered ? operator : undefined,
    });
    if (!updated) return refuse(404, 'Pedido nao encontrado.');

    // O estorno não devolveu as unidades porque a fantasia constava como entregue.
    if (!delivered && updated.status === 'CANCELLED') await returnOrderStock(updated);

    const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
    await recordAudit({
      operator,
      action: delivered ? 'ORDER_DELIVERED' : 'DELIVERY_UNDONE',
      protocol: order.protocol,
      detail:
        `${units} ${units === 1 ? 'fantasia' : 'fantasias'}` +
        (disputed ? ', com pagamento contestado ou estornado em parte' : ''),
    });
    return { ok: true, order: updated };
  } finally {
    await releaseIdempotencyLock(lockKey);
  }
}
