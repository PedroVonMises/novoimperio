import { getPaymentProvider } from '../_lib/gateways/index.js';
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
import { appendKpiEvent } from '../_lib/kpiStore.js';
import { getOrderRecord, updateOrderStatus } from '../_lib/orderStore.js';
import { confirmReservation, releaseReservation } from '../_lib/inventoryStore.js';
import { checkRateLimit } from '../_lib/rateLimit.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  noStore(res);

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  // Rate limit status checks: max 60 requests per validated IP per minute
  const rl = await checkRateLimit('checkout_status', clientIp(req), 60, 60);
  if (!rl.allowed) {
    res.status(429).json({
      error: 'Muitas consultas de status. Aguarde um momento e tente novamente.',
    });
    return;
  }

  const orderIdParam = readQuery(req.query, 'orderId');
  const paymentIdParam =
    readQuery(req.query, 'paymentId') ??
    readQuery(req.query, 'chargeId') ??
    readQuery(req.query, 'providerChargeId');

  // Security: NEVER accept status token in URL query string (prevents log/history/Referer leakage)
  if (readQuery(req.query, 'token')) {
    res.status(401).json({
      error: 'Token de consulta nao deve ser enviado na URL. Use o cabecalho x-order-token.',
    });
    return;
  }

  const tokenParam =
    readHeader(req.headers, 'x-order-token')?.trim() || readBearer(req.headers);

  const primaryLookup = orderIdParam ?? paymentIdParam;
  if (!primaryLookup) {
    res.status(400).json({ error: 'orderId ou paymentId obrigatorio.' });
    return;
  }

  if (!tokenParam) {
    res.status(401).json({ error: 'Token de consulta obrigatorio.' });
    return;
  }

  try {
    // Always resolve against our durable store first: never probe the gateway with arbitrary IDs
    const stored =
      (orderIdParam ? await getOrderRecord(orderIdParam) : undefined) ??
      (paymentIdParam ? await getOrderRecord(paymentIdParam) : undefined);

    if (!stored) {
      res.status(404).json({ error: 'Pedido nao encontrado.' });
      return;
    }

    if (!safeEqual(tokenParam, stored.statusToken)) {
      res.status(401).json({ error: 'Token de consulta invalido.' });
      return;
    }

    if (
      stored.status === 'PAID' ||
      stored.status === 'CANCELLED' ||
      stored.status === 'RESERVED' ||
      stored.provider === 'quadra'
    ) {
      res.status(200).json({
        orderId: stored.orderId,
        protocol: stored.protocol,
        provider: stored.provider,
        method: stored.method,
        status: stored.status,
        paidAt: stored.paidAt,
        amountBrl: stored.amountBrl,
        subtotalBrl: stored.subtotalBrl,
        discountBrl: stored.discountBrl,
        couponCode: stored.couponCode,
        updatedAt: stored.updatedAt,
      });
      return;
    }

    const provider = getPaymentProvider();
    const gatewayStatus = await provider.getChargeStatus(stored.providerChargeId, {
      orderId: stored.orderId,
      providerChargeId: stored.providerChargeId,
    });

    const updated =
      (await updateOrderStatus(
        { orderId: stored.orderId, providerChargeId: stored.providerChargeId },
        gatewayStatus.status,
        gatewayStatus.paidAt,
      )) ?? stored;

    if (gatewayStatus.status === 'PAID') {
      console.info('[checkout/status] Pagamento confirmado via consulta direta', {
        orderId: updated.orderId,
        protocol: updated.protocol,
        method: updated.method,
      });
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

      if (updated.reservationId) {
        await confirmReservation(updated.reservationId).catch((e) =>
          console.error('[checkout/status] Failed to confirm reservation:', e),
        );
      }
    } else if (gatewayStatus.status === 'CANCELLED' && updated.reservationId) {
      await releaseReservation(updated.reservationId).catch((e) =>
        console.error('[checkout/status] Failed to release reservation:', e),
      );
    }

    res.status(200).json({
      orderId: updated.orderId,
      protocol: updated.protocol,
      provider: updated.provider,
      method: updated.method,
      status: updated.status,
      paidAt: updated.paidAt,
      amountBrl: updated.amountBrl,
      subtotalBrl: updated.subtotalBrl,
      discountBrl: updated.discountBrl,
      couponCode: updated.couponCode,
      updatedAt: updated.updatedAt,
    });
  } catch (error) {
    failInternal(res, 'checkout/status', error, 'Erro ao consultar status do pagamento.');
  }
}
