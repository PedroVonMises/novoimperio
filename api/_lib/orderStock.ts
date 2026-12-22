import { MAX_COSTUMES_PER_ORDER } from '../../shared/costumeCatalog.js';
import { cancelAsaasCharge } from './gateways/asaas.js';
import {
  confirmReservation,
  getAllStock,
  releaseReservation,
  RESERVATION_TTL_SECONDS,
  reserveStock,
  restockConfirmedReservation,
} from './inventoryStore.js';
import {
  acquireIdempotencyLock,
  getOrderRecord,
  listAllOrderRecords,
  patchOrderRecord,
  releaseIdempotencyLock,
  updateOrderStatus,
  type OrderRecord,
} from './orderStore.js';

const MAX_CHARGES_CLOSED_PER_RUN = 5;

function describeError(error: unknown): unknown {
  return error instanceof Error ? error.message : error;
}

function unitsBySize(order: OrderRecord): Map<string, number> {
  const units = new Map<string, number>();
  for (const item of order.items) {
    const key = `${item.alaId}:${item.size}`;
    units.set(key, (units.get(key) ?? 0) + item.quantity);
  }
  return units;
}

/**
 * Baixa do estoque as unidades de um pedido pago e registra no pedido quando isso não foi possível.
 * Pode ser chamada de novo a cada aviso de pagamento: a baixa acontece uma vez só.
 */
export async function settlePaidOrderStock(order: OrderRecord): Promise<void> {
  if (!order.reservationId) return;

  // Webhook e consulta de status chegam juntos; sem a trava, os dois refariam a mesma retenção.
  const lockKey = `settle:${order.orderId}`;
  if (!(await acquireIdempotencyLock(lockKey))) return;

  try {
    const current = (await getOrderRecord(order.orderId)) ?? order;
    if (current.stockResolvedAt) return;
    let reservationId = current.reservationId ?? order.reservationId;
    let result = await confirmReservation(reservationId);

    if (result.missing) {
      // A retenção foi devolvida no cancelamento, e o pagamento chegou depois.
      const reserved = await reserveStock(current.items);
      if (reserved.ok && reserved.reservationId) {
        reservationId = reserved.reservationId;
        result = await confirmReservation(reservationId);
      } else {
        result = { ok: false, shortage: reserved.shortage, error: reserved.error };
      }
    }

    const stockIssue = result.ok ? undefined : result.shortage ? 'SHORTAGE' : 'UNCONFIRMED';
    if (stockIssue) {
      console.error('[order-stock] Pedido pago sem baixa de estoque', {
        orderId: current.orderId,
        stockIssue,
        error: result.error,
      });
    }
    if (stockIssue !== current.stockIssue || reservationId !== current.reservationId) {
      await patchOrderRecord(current.orderId, { stockIssue, reservationId });
    }
    if (result.ok) await closeUnfulfillableCharges(current);
  } catch (error) {
    console.error('[order-stock] Falha ao baixar estoque:', describeError(error));
  } finally {
    await releaseIdempotencyLock(lockKey);
  }
}

/** Devolve as unidades de um pedido cancelado ou estornado e registra no pedido se falhar. */
export async function returnOrderStock(order: OrderRecord): Promise<boolean> {
  // Fantasia já entregue não volta sozinha ao estoque: depende de devolução física.
  if (!order.reservationId || order.deliveredAt) return true;

  let returned = false;
  try {
    // Retenção já confirmada não é liberada: as unidades saíram do estoque e precisam voltar.
    returned =
      (await releaseReservation(order.reservationId)).ok ||
      (await restockConfirmedReservation(order.reservationId)).ok;
  } catch (error) {
    console.error('[order-stock] Falha ao devolver estoque:', describeError(error));
  }

  if (returned === Boolean(order.stockReturnPending)) {
    await patchOrderRecord(order.orderId, { stockReturnPending: returned ? undefined : true });
  }
  return returned;
}

/**
 * Encerra cobranças do Asaas com retenção vencida cujas unidades já foram pagas por outras pessoas.
 * Falhas são só registradas: um pagamento que ainda chegar vira `stockIssue`.
 */
async function closeUnfulfillableCharges(paidOrder: OrderRecord): Promise<void> {
  const unsold = new Map(
    (await getAllStock()).map((item) => [`${item.alaId}:${item.size}`, item.quantity]),
  );
  const lacks = (order: OrderRecord): boolean =>
    [...unitsBySize(order)].some(([key, units]) => (unsold.get(key) ?? Infinity) < units);

  const runningLow = [...unitsBySize(paidOrder).keys()].some(
    (key) => (unsold.get(key) ?? Infinity) < MAX_COSTUMES_PER_ORDER,
  );
  if (!runningLow) return;

  const expiredBefore = Date.now() - RESERVATION_TTL_SECONDS * 1000;
  const candidates = (await listAllOrderRecords())
    .filter(
      (order) =>
        (order.status === 'PENDING' || order.status === 'OVERDUE') &&
        order.provider === 'asaas' &&
        Boolean(order.providerChargeId) &&
        Date.parse(order.createdAt) <= expiredBefore &&
        lacks(order),
    )
    .slice(0, MAX_CHARGES_CLOSED_PER_RUN);

  await Promise.all(
    candidates.map(async (order) => {
      try {
        if (!(await cancelAsaasCharge(order.providerChargeId, order.method))) return;
        const cancelled = await updateOrderStatus({ orderId: order.orderId }, 'CANCELLED');
        if (cancelled?.status !== 'CANCELLED') return;
        await patchOrderRecord(order.orderId, { cancelReason: 'SOLD_OUT' });
        await returnOrderStock(cancelled);
      } catch (error) {
        console.error('[order-stock] Falha ao encerrar cobrança sem estoque:', {
          orderId: order.orderId,
          error: describeError(error),
        });
      }
    }),
  );
}
