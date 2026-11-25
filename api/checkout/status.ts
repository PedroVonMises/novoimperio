import { getPaymentProvider } from '../_lib/gateways/index.js';
import {
  failInternal,
  noStore,
  readHeader,
  readQuery,
  safeEqual,
  type ServerlessReq,
  type ServerlessRes,
} from '../_lib/http.js';
import { appendKpiEvent } from '../_lib/kpiStore.js';
import { getOrderRecord, updateOrderStatus } from '../_lib/orderStore.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  noStore(res);

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  const orderIdParam = readQuery(req.query, 'orderId');
  const paymentIdParam =
    readQuery(req.query, 'paymentId') ??
    readQuery(req.query, 'chargeId') ??
    readQuery(req.query, 'providerChargeId');
  const tokenParam =
    readQuery(req.query, 'token') ?? readHeader(req.headers, 'x-order-token')?.trim();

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

    if (stored.status === 'PAID') {
      res.status(200).json({
        orderId: stored.orderId,
        protocol: stored.protocol,
        provider: stored.provider,
        status: stored.status,
        paidAt: stored.paidAt,
        amountBrl: stored.amountBrl,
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
    }

    res.status(200).json({
      orderId: updated.orderId,
      protocol: updated.protocol,
      provider: updated.provider,
      status: updated.status,
      paidAt: updated.paidAt,
      amountBrl: updated.amountBrl,
      updatedAt: updated.updatedAt,
    });
  } catch (error) {
    failInternal(res, 'checkout/status', error, 'Erro ao consultar status do pagamento.');
  }
}
