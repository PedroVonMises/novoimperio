import {
  buildOrderId,
  formatOrderDescription,
  resolveCheckoutCart,
  sanitizeReferralCode,
  saveOrderRecord,
} from '../_lib/catalog.js';
import { getPaymentProvider } from '../_lib/gateways/index.js';
import type { PaymentMethod } from '../_lib/gateways/types.js';
import { appendKpiEvent } from '../_lib/kpiStore.js';

function sanitizeTrackingToken(raw: unknown, maxLen = 64): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw
    .trim()
    .replace(/[^A-Za-z0-9_.:-]/g, '')
    .slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : undefined;
}

interface ServerlessReq {
  method?: string;
  body?: unknown;
}

interface ServerlessRes {
  status(code: number): ServerlessRes;
  json(payload: unknown): void;
}

interface CheckoutCreateBody {
  alaId?: unknown;
  size?: unknown;
  quantity?: unknown;
  items?: unknown;
  paymentMethod?: unknown;
  installments?: unknown;
  referralCode?: unknown;
  sessionId?: unknown;
  leadHash?: unknown;
  buyer?: {
    name?: unknown;
    cpf?: unknown;
    whatsapp?: unknown;
    email?: unknown;
  };
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  let body: CheckoutCreateBody;
  try {
    const parsed = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      res.status(400).json({ error: 'Corpo da requisicao invalido.' });
      return;
    }
    body = parsed as CheckoutCreateBody;
  } catch {
    res.status(400).json({ error: 'JSON invalido na requisicao.' });
    return;
  }

  try {
    // Authoritative server-side cart resolution & total calculation (never trusts client price)
    const cartResult = resolveCheckoutCart(body);
    if (!cartResult.ok) {
      res.status(400).json({ error: cartResult.error });
      return;
    }

    const { items, totalQuantity, amountBrl } = cartResult.cart;
    const referralCode = sanitizeReferralCode(body.referralCode);
    const sessionId = sanitizeTrackingToken(body.sessionId, 64);
    const leadHash = sanitizeTrackingToken(body.leadHash, 64);

    const method: PaymentMethod =
      body.paymentMethod === 'CREDIT_CARD' || body.paymentMethod === 'BOLETO'
        ? body.paymentMethod
        : 'PIX';

    const rawInstallments = Number(body.installments ?? 1);
    const installments =
      method === 'CREDIT_CARD' && Number.isFinite(rawInstallments)
        ? Math.min(3, Math.max(1, Math.trunc(rawInstallments)))
        : 1;

    const buyerName = String(body.buyer?.name ?? '').trim();
    const buyerCpf = String(body.buyer?.cpf ?? '').replace(/\D/g, '');
    const buyerWhatsapp = String(body.buyer?.whatsapp ?? '').replace(/\D/g, '');
    const buyerEmail =
      typeof body.buyer?.email === 'string' && body.buyer.email.trim().length > 0
        ? body.buyer.email.trim()
        : undefined;

    if (buyerName.length < 3 || buyerCpf.length !== 11 || buyerWhatsapp.length < 10) {
      res.status(400).json({ error: 'Dados do desfilante incompletos (nome, CPF e WhatsApp).' });
      return;
    }

    const protocol = `NI2027-${Math.floor(1000 + Math.random() * 9000)}`;
    const orderId = buildOrderId(protocol, referralCode);
    const description = formatOrderDescription(items, referralCode);

    const provider = getPaymentProvider();
    const charge = await provider.createCharge({
      orderId,
      protocol,
      description,
      amountBrl,
      method,
      installments,
      buyer: {
        name: buyerName,
        cpf: buyerCpf,
        whatsapp: buyerWhatsapp,
        email: buyerEmail,
      },
    });

    saveOrderRecord({
      orderId: charge.orderId,
      protocol: charge.protocol,
      provider: charge.provider,
      providerChargeId: charge.providerChargeId,
      status: charge.status,
      amountBrl: charge.amountBrl,
      items,
      referralCode,
      description,
      updatedAt: new Date().toISOString(),
    });

    await appendKpiEvent({
      type: 'charge_created',
      timestamp: new Date().toISOString(),
      sessionId,
      leadHash,
      orderId: charge.orderId,
      paymentMethod: method,
      quantity: totalQuantity,
      amountBrl: charge.amountBrl,
      referralCode,
    });

    res.status(200).json({
      ...charge,
      paymentId: charge.providerChargeId,
      externalReference: orderId,
      description,
      items,
      totalQuantity,
      referralCode,
      metadata: {
        orderId: charge.orderId,
        protocol: charge.protocol,
        referralCode: referralCode ?? null,
        itemizedSummary: description,
        items,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro interno ao gerar cobranca.';
    res.status(500).json({ error: message });
  }
}
