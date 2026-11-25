import { getOrderRecord, updateOrderStatus } from '../_lib/catalog.js';
import { getPaymentProvider } from '../_lib/gateways/index.js';

interface ServerlessReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface ServerlessRes {
  status(code: number): ServerlessRes;
  json(payload: unknown): void;
}

function readQueryString(
  query: Record<string, string | string[] | undefined> | undefined,
  key: string,
): string | undefined {
  const raw = query?.[key];
  const value = Array.isArray(raw) ? raw[0] : raw;
  const trimmed = typeof value === 'string' ? value.trim() : '';
  return trimmed.length > 0 ? trimmed : undefined;
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  const orderIdParam = readQueryString(req.query, 'orderId');
  const paymentIdParam =
    readQueryString(req.query, 'paymentId') ??
    readQueryString(req.query, 'chargeId') ??
    readQueryString(req.query, 'providerChargeId');

  const primaryLookup = orderIdParam ?? paymentIdParam;
  if (!primaryLookup) {
    res.status(400).json({ error: 'orderId ou paymentId obrigatorio.' });
    return;
  }

  try {
    const cached =
      (orderIdParam ? getOrderRecord(orderIdParam) : undefined) ??
      (paymentIdParam ? getOrderRecord(paymentIdParam) : undefined);

    if (cached && cached.status === 'PAID') {
      res.status(200).json({
        orderId: cached.orderId,
        protocol: cached.protocol !== cached.orderId ? cached.protocol : undefined,
        paymentId: cached.providerChargeId,
        providerChargeId: cached.providerChargeId,
        provider: cached.provider,
        status: cached.status,
        paidAt: cached.paidAt,
        amountBrl: cached.amountBrl || undefined,
        referralCode: cached.referralCode,
        items: cached.items.length > 0 ? cached.items : undefined,
        updatedAt: cached.updatedAt,
      });
      return;
    }

    const provider = getPaymentProvider();
    const gatewayLookupId =
      paymentIdParam ??
      (cached?.providerChargeId || undefined) ??
      orderIdParam!;

    const gatewayStatus = await provider.getChargeStatus(gatewayLookupId);
    const resolvedOrderId = cached?.orderId ?? orderIdParam ?? gatewayStatus.providerChargeId;

    const updated = cached
      ? updateOrderStatus(
          { orderId: resolvedOrderId, providerChargeId: gatewayStatus.providerChargeId },
          gatewayStatus.status,
          gatewayStatus.paidAt,
        )
      : undefined;

    res.status(200).json({
      orderId: resolvedOrderId,
      protocol: cached && cached.protocol !== cached.orderId ? cached.protocol : undefined,
      paymentId: gatewayStatus.providerChargeId,
      providerChargeId: gatewayStatus.providerChargeId,
      provider: provider.name,
      status: gatewayStatus.status,
      paidAt: gatewayStatus.paidAt ?? updated?.paidAt,
      amountBrl: cached?.amountBrl || undefined,
      referralCode: cached?.referralCode,
      items: cached && cached.items.length > 0 ? cached.items : undefined,
      updatedAt: updated?.updatedAt ?? new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro ao consultar pagamento.';
    res.status(500).json({ error: message });
  }
}
