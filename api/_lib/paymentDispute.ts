import { recordAudit } from './auditLog.js';
import { refuse, type ActionResult } from './delivery.js';
import {
  changeOrder,
  getOrderRecord,
  openDispute,
  type OrderRecord,
  type PaymentDispute,
} from './orderStore.js';

/** Avisos do Asaas que contestam ou devolvem parte de um pagamento sem desfazer o pedido. */
const DISPUTE_EVENTS = new Map<string, PaymentDispute['kind']>([
  ['PAYMENT_CHARGEBACK_REQUESTED', 'CHARGEBACK_REQUESTED'],
  ['PAYMENT_CHARGEBACK_DISPUTE', 'CHARGEBACK_DISPUTE'],
  ['PAYMENT_PARTIALLY_REFUNDED', 'PARTIAL_REFUND'],
]);

/** A escola venceu a contestação; falta só o repasse da operadora do cartão. */
const DISPUTE_WON_EVENT = 'PAYMENT_AWAITING_CHARGEBACK_REVERSAL';

const isChargeback = (dispute: PaymentDispute | undefined): boolean =>
  dispute !== undefined && dispute.kind !== 'PARTIAL_REFUND';

function readRefundedBrl(payment: Record<string, unknown> | undefined): number | undefined {
  if (!Array.isArray(payment?.refunds)) return undefined;
  const total = (payment.refunds as unknown[]).reduce<number>((sum, entry) => {
    const refund = (entry ?? {}) as { value?: unknown; status?: unknown };
    return typeof refund.value === 'number' && refund.status !== 'CANCELLED'
      ? sum + refund.value
      : sum;
  }, 0);
  return total > 0 ? Math.round(total * 100) / 100 : undefined;
}

/** Contestação aberta desta mesma cobrança. No parcelado, cada parcela é uma cobrança. */
export function hasOpenChargeback(order: OrderRecord, chargeId: string | undefined): boolean {
  const dispute = openDispute(order);
  return isChargeback(dispute) && dispute?.chargeId === chargeId;
}

export async function clearChargeback(orderId: string, chargeId: string | undefined): Promise<void> {
  await changeOrder(orderId, (current) =>
    isChargeback(current.paymentDispute) && current.paymentDispute?.chargeId === chargeId
      ? { ...current, paymentDispute: undefined, updatedAt: new Date().toISOString() }
      : current,
  );
}

/** Registra no pedido a contestação ou o estorno parcial. Aviso repetido não muda nada. */
export async function recordDisputeEvent(
  orderId: string,
  chargeId: string | undefined,
  payload: Record<string, unknown>,
): Promise<void> {
  const event = String(payload.event ?? '').toUpperCase();
  if (event === DISPUTE_WON_EVENT) return clearChargeback(orderId, chargeId);

  const kind = DISPUTE_EVENTS.get(event);
  if (!kind) return;
  const refundedBrl =
    kind === 'PARTIAL_REFUND'
      ? readRefundedBrl(payload.payment as Record<string, unknown> | undefined)
      : undefined;

  await changeOrder(orderId, (current) => {
    const known = current.paymentDispute;
    const repeated =
      known?.kind === kind && known.chargeId === chargeId && known.refundedBrl === refundedBrl;
    // Uma contestação aberta pesa mais que um estorno parcial.
    const outranked = kind === 'PARTIAL_REFUND' && isChargeback(openDispute(current));
    if (repeated || outranked) return current;
    const now = new Date().toISOString();
    return {
      ...current,
      paymentDispute: { kind, chargeId, refundedBrl, since: now },
      updatedAt: now,
    };
  });
}

/** A diretoria já tratou o caso no Asaas; o mesmo aviso, se repetido, não volta a marcar. */
export async function resolvePaymentDispute(
  orderId: string,
  operator: string,
): Promise<ActionResult> {
  const order = await getOrderRecord(orderId);
  if (!order) return refuse(404, 'Pedido nao encontrado.');
  if (!openDispute(order)) return { ok: true, order };

  const updated = await changeOrder(orderId, (current) => {
    const dispute = openDispute(current);
    if (!dispute) return current;
    const now = new Date().toISOString();
    return { ...current, paymentDispute: { ...dispute, resolvedAt: now }, updatedAt: now };
  });
  if (!updated) return refuse(404, 'Pedido nao encontrado.');
  await recordAudit({ operator, action: 'DISPUTE_RESOLVED', protocol: order.protocol });
  return { ok: true, order: updated };
}
