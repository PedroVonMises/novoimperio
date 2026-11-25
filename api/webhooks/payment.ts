import { updateOrderStatus } from '../_lib/catalog.js';
import { getPaymentProvider } from '../_lib/gateways/index.js';
import type { PaymentStatus } from '../_lib/gateways/types.js';
import { appendKpiEvent } from '../_lib/kpiStore.js';

interface ServerlessReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ServerlessRes {
  status(code: number): ServerlessRes;
  json(payload: unknown): void;
}

function mapWebhookStatus(
  providerName: 'asaas' | 'infinitepay',
  payload: Record<string, unknown>,
): PaymentStatus {
  if (providerName === 'asaas') {
    const payment =
      payload.payment && typeof payload.payment === 'object'
        ? (payload.payment as Record<string, unknown>)
        : undefined;
    const rawStatus = String(payment?.status ?? '').toUpperCase();
    const rawEvent = String(payload.event ?? '').toUpperCase();

    if (
      rawStatus === 'RECEIVED' ||
      rawStatus === 'CONFIRMED' ||
      rawStatus === 'RECEIVED_IN_CASH' ||
      rawEvent === 'PAYMENT_RECEIVED' ||
      rawEvent === 'PAYMENT_CONFIRMED'
    ) {
      return 'PAID';
    }
    if (rawStatus === 'OVERDUE' || rawEvent === 'PAYMENT_OVERDUE') {
      return 'OVERDUE';
    }
    if (
      rawStatus === 'REFUNDED' ||
      rawStatus === 'DELETED' ||
      rawEvent === 'PAYMENT_REFUNDED' ||
      rawEvent === 'PAYMENT_DELETED'
    ) {
      return 'CANCELLED';
    }
    return 'PENDING';
  }

  // InfinitePay webhook indicates confirmed payment when paid_amount > 0 or transaction_nsu/order_nsu is sent
  const rawStatus = String(payload.status ?? '').toUpperCase();
  if (rawStatus === 'CANCELLED' || rawStatus === 'CANCELED') return 'CANCELLED';
  if (rawStatus === 'OVERDUE') return 'OVERDUE';
  if (rawStatus === 'PENDING') return 'PENDING';
  if (
    rawStatus === 'PAID' ||
    Number(payload.paid_amount ?? 0) > 0 ||
    typeof payload.transaction_nsu === 'string' ||
    typeof payload.order_nsu === 'string'
  ) {
    return 'PAID';
  }
  return 'PENDING';
}

function extractWebhookDetails(
  providerName: 'asaas' | 'infinitepay',
  payload: Record<string, unknown>,
): {
  orderId?: string;
  providerChargeId?: string;
  status: PaymentStatus;
  paidAt?: string;
} {
  const status = mapWebhookStatus(providerName, payload);

  if (providerName === 'asaas') {
    const payment =
      payload.payment && typeof payload.payment === 'object'
        ? (payload.payment as Record<string, unknown>)
        : undefined;

    const orderId =
      typeof payment?.externalReference === 'string'
        ? payment.externalReference
        : typeof payload.externalReference === 'string'
          ? payload.externalReference
          : typeof payload.orderId === 'string'
            ? payload.orderId
            : undefined;

    const providerChargeId =
      typeof payment?.id === 'string'
        ? payment.id
        : typeof payload.paymentId === 'string'
          ? payload.paymentId
          : typeof payload.chargeId === 'string'
            ? payload.chargeId
            : undefined;

    const paidAt =
      typeof payment?.paymentDate === 'string'
        ? payment.paymentDate
        : typeof payment?.confirmedDate === 'string'
          ? payment.confirmedDate
          : status === 'PAID'
            ? new Date().toISOString()
            : undefined;

    return { orderId, providerChargeId, status, paidAt };
  }

  const orderId =
    typeof payload.order_nsu === 'string'
      ? payload.order_nsu
      : typeof payload.orderId === 'string'
        ? payload.orderId
        : undefined;

  const providerChargeId =
    typeof payload.invoice_slug === 'string'
      ? payload.invoice_slug
      : typeof payload.slug === 'string'
        ? payload.slug
        : typeof payload.transaction_nsu === 'string'
          ? payload.transaction_nsu
          : orderId;

  const paidAt =
    typeof payload.paid_at === 'string'
      ? payload.paid_at
      : status === 'PAID'
        ? new Date().toISOString()
        : undefined;

  return { orderId, providerChargeId, status, paidAt };
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  let payload: unknown;
  try {
    payload = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  } catch {
    res.status(400).json({ error: 'JSON invalido no webhook.' });
    return;
  }

  const provider = getPaymentProvider();
  if (!provider.verifyWebhook(req.headers, payload)) {
    res.status(401).json({ error: 'Assinatura de webhook invalida.' });
    return;
  }

  const recordPayload =
    payload && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : {};

  const details = extractWebhookDetails(provider.name, recordPayload);
  const updated = updateOrderStatus(
    { orderId: details.orderId, providerChargeId: details.providerChargeId },
    details.status,
    details.paidAt,
  );

  if (details.status === 'PAID') {
    const resolvedOrderId = updated?.orderId ?? details.orderId ?? details.providerChargeId;
    const totalQuantity =
      updated && updated.items.length > 0
        ? updated.items.reduce((sum, item) => sum + item.quantity, 0)
        : undefined;
    const resolvedAmountBrl =
      updated && updated.amountBrl > 0 ? updated.amountBrl : undefined;

    await appendKpiEvent({
      type: 'paid',
      timestamp: updated?.paidAt ?? details.paidAt ?? new Date().toISOString(),
      orderId: resolvedOrderId,
      quantity: totalQuantity,
      amountBrl: resolvedAmountBrl,
      referralCode: updated?.referralCode,
    });
  }

  res.status(200).json({
    received: true,
    provider: provider.name,
    orderId: updated?.orderId ?? details.orderId,
    paymentId: updated?.providerChargeId ?? details.providerChargeId,
    status: details.status,
    paidAt: updated?.paidAt ?? details.paidAt,
  });
}
