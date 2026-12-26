import { getPaymentProvider } from '../_lib/gateways/index.js';
import type { PaymentStatus } from '../_lib/gateways/types.js';
import {
  clientIp,
  failInternal,
  noStore,
  parseJsonBody,
  type ServerlessReq,
  type ServerlessRes,
} from '../_lib/http.js';
import { appendKpiEvent } from '../_lib/kpiStore.js';
import { returnOrderStock, settlePaidOrderStock } from '../_lib/orderStock.js';
import { getOrderRecord, patchOrderRecord, updateOrderStatus } from '../_lib/orderStore.js';
import { clearChargeback, hasOpenChargeback, recordDisputeEvent } from '../_lib/paymentDispute.js';
import { checkRateLimit } from '../_lib/rateLimit.js';

export function mapWebhookStatus(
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

  // InfinitePay: never infer PAID solely from order_nsu/transaction_nsu presence;
  // handler also re-verifies server-to-server via payment_check before settling.
  const rawStatus = String(payload.status ?? '').toUpperCase();
  if (rawStatus === 'CANCELLED' || rawStatus === 'CANCELED' || rawStatus === 'REFUNDED') {
    return 'CANCELLED';
  }
  if (rawStatus === 'OVERDUE') return 'OVERDUE';
  if (rawStatus === 'PENDING') return 'PENDING';
  if (rawStatus === 'PAID' || rawStatus === 'SETTLED' || Number(payload.paid_amount ?? 0) > 0) {
    return 'PAID';
  }
  return 'PENDING';
}

export function extractWebhookDetails(
  providerName: 'asaas' | 'infinitepay',
  payload: Record<string, unknown>,
): {
  orderId?: string;
  providerChargeId?: string;
  transactionNsu?: string;
  slug?: string;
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

  const slug =
    typeof payload.invoice_slug === 'string'
      ? payload.invoice_slug
      : typeof payload.slug === 'string'
        ? payload.slug
        : undefined;

  const transactionNsu =
    typeof payload.transaction_nsu === 'string' ? payload.transaction_nsu : undefined;

  const providerChargeId = slug ?? transactionNsu ?? orderId;

  const paidAt =
    typeof payload.paid_at === 'string'
      ? payload.paid_at
      : status === 'PAID'
        ? new Date().toISOString()
        : undefined;

  return { orderId, providerChargeId, transactionNsu, slug, status, paidAt };
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  noStore(res);

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  // Rate limit webhooks: max 120 requests per validated IP per minute (allows burst from gateway retries)
  const rl = await checkRateLimit('webhook_payment', clientIp(req), 120, 60);
  if (!rl.allowed) {
    res.status(429).json({ error: 'Muitos webhooks recebidos. Tente novamente mais tarde.' });
    return;
  }

  const recordPayload = parseJsonBody(req.body);
  if (!recordPayload) {
    res.status(400).json({ error: 'JSON invalido no webhook.' });
    return;
  }

  try {
    const provider = getPaymentProvider();
    if (!provider.verifyWebhook(req.headers ?? {}, recordPayload, req.query)) {
      res.status(401).json({ error: 'Assinatura de webhook invalida.' });
      return;
    }

    const details = extractWebhookDetails(provider.name, recordPayload);
    const existing =
      (details.orderId ? await getOrderRecord(details.orderId) : undefined) ??
      (details.providerChargeId ? await getOrderRecord(details.providerChargeId) : undefined);

    if (!existing) {
      // Unknown order: acknowledge without mutating state or counting unverified revenue
      res.status(200).json({
        received: true,
        matched: false,
        provider: provider.name,
        status: 'IGNORED',
      });
      return;
    }

    let verifiedStatus: PaymentStatus = details.status;
    let verifiedPaidAt = details.paidAt;

    // InfinitePay webhooks are unsigned: ALWAYS confirm real status via server-to-server payment_check
    if (provider.name === 'infinitepay') {
      const checked = await provider.getChargeStatus(existing.providerChargeId, {
        orderId: existing.orderId,
        providerChargeId: existing.providerChargeId,
        transactionNsu: details.transactionNsu,
        slug: details.slug,
      });
      verifiedStatus = checked.status === 'PAID' ? 'PAID' : verifiedStatus === 'PAID' ? 'PENDING' : verifiedStatus;
      verifiedPaidAt = checked.paidAt ?? (verifiedStatus === 'PAID' ? verifiedPaidAt : undefined);
    }

    if (provider.name === 'asaas') {
      await recordDisputeEvent(existing.orderId, details.providerChargeId, recordPayload);
    }

    // Um aviso antigo pode chegar depois do cancelamento, do estorno ou da contestação: só vale o
    // status atual da cobrança.
    const chargeback = hasOpenChargeback(existing, details.providerChargeId);
    if (
      provider.name === 'asaas' &&
      (existing.status === 'CANCELLED' || chargeback) &&
      verifiedStatus === 'PAID'
    ) {
      const checked = await provider.getChargeStatus(
        details.providerChargeId ?? existing.providerChargeId,
      );
      verifiedStatus = checked.status;
      if (chargeback && verifiedStatus === 'PAID') {
        await clearChargeback(existing.orderId, details.providerChargeId);
      }
    }

    const updated =
      (await updateOrderStatus(
        { orderId: existing.orderId, providerChargeId: details.providerChargeId },
        verifiedStatus,
        verifiedPaidAt,
      )) ?? existing;

    if (updated.status === 'PAID' && verifiedStatus === 'PAID') {
      if (existing.status !== 'PAID') {
        console.info('[webhook/payment] Pagamento confirmado', {
          orderId: updated.orderId,
          protocol: updated.protocol,
          method: updated.method,
          provider: provider.name,
        });
      }
      const totalQuantity = updated.items.reduce((sum, item) => sum + item.quantity, 0);
      await appendKpiEvent({
        type: 'paid',
        timestamp: updated.paidAt ?? new Date().toISOString(),
        sessionId: updated.sessionId,
        leadHash: updated.leadHash,
        orderId: updated.orderId,
        paymentMethod: updated.method,
        quantity: totalQuantity > 0 ? totalQuantity : undefined,
        amountBrl: updated.amountBrl > 0 ? updated.amountBrl : undefined,
        referralCode: updated.referralCode,
      });

      await settlePaidOrderStock(updated);
    } else if (verifiedStatus === 'CANCELLED') {
      if (updated.chargeCancelPending) {
        await patchOrderRecord(updated.orderId, { chargeCancelPending: undefined });
      }
      await returnOrderStock(updated);
    }

    res.status(200).json({
      received: true,
      matched: true,
      provider: provider.name,
      orderId: updated.orderId,
      status: updated.status,
      paidAt: updated.paidAt,
    });
  } catch (error) {
    failInternal(res, 'webhooks/payment', error, 'Erro ao processar webhook de pagamento.');
  }
}
