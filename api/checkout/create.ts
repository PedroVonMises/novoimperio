import {
  assertDurableStorageReady,
  DurableStorageUnavailableError,
} from '../_lib/orderStore.js';
import {
  buildOrderId,
  formatOrderDescription,
  generateProtocol,
  generateStatusToken,
  resolveCheckoutCart,
  sanitizeReferralCode,
  validateBrazilianCpf,
} from '../_lib/catalog.js';
import { getPaymentProvider } from '../_lib/gateways/index.js';
import type { PaymentMethod } from '../_lib/gateways/types.js';
import {
  clientIp,
  failInternal,
  noStore,
  parseJsonBody,
  readHeader,
  type ServerlessReq,
  type ServerlessRes,
} from '../_lib/http.js';
import { appendKpiEvent } from '../_lib/kpiStore.js';
import {
  acquireIdempotencyLock,
  getIdempotentCheckout,
  releaseIdempotencyLock,
  saveIdempotentCheckout,
  saveOrderRecord,
} from '../_lib/orderStore.js';
import { checkRateLimit } from '../_lib/rateLimit.js';

function sanitizeTrackingToken(raw: unknown, maxLen = 64): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw
    .trim()
    .replace(/[^A-Za-z0-9_.:-]/g, '')
    .slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : undefined;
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
  idempotencyKey?: unknown;
  buyer?: {
    name?: unknown;
    cpf?: unknown;
    whatsapp?: unknown;
    email?: unknown;
  };
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  noStore(res);

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  // Rate limit checkout creation: max 15 requests per IP every 5 minutes
  const rl = await checkRateLimit('checkout_create', clientIp(req), 15, 300);
  if (!rl.allowed) {
    res.status(429).json({
      error: 'Muitas tentativas de pagamento em pouco tempo. Aguarde alguns minutos e tente novamente.',
    });
    return;
  }

  const parsed = parseJsonBody(req.body);
  if (!parsed) {
    res.status(400).json({ error: 'Corpo da requisicao invalido.' });
    return;
  }
  const body = parsed as CheckoutCreateBody;

  const idempotencyKey = sanitizeTrackingToken(
    readHeader(req.headers, 'idempotency-key') ?? body.idempotencyKey,
    64,
  );

  let lockAcquired = false;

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

    if (buyerName.length < 3 || buyerWhatsapp.length < 10) {
      res.status(400).json({ error: 'Dados do desfilante incompletos (nome, CPF e WhatsApp).' });
      return;
    }

    if (!validateBrazilianCpf(buyerCpf)) {
      res.status(400).json({
        error: 'CPF invalido. Confira os 11 digitos informados e tente novamente.',
      });
      return;
    }

    // Idempotency replay: avoid duplicate charges on double-clicks or network retries
    if (idempotencyKey) {
      const cachedResponse = await getIdempotentCheckout(idempotencyKey);
      if (cachedResponse) {
        res.status(200).json(cachedResponse);
        return;
      }

      lockAcquired = await acquireIdempotencyLock(idempotencyKey);
      if (!lockAcquired) {
        res.status(409).json({
          error: 'Sua cobranca ja esta sendo gerada. Aguarde alguns segundos.',
        });
        return;
      }
    }

    // Fail fast in production if durable storage is unavailable — prevents orphan charges
    assertDurableStorageReady();

    const protocol = generateProtocol();
    const statusToken = generateStatusToken();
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

    const now = new Date().toISOString();
    await saveOrderRecord({
      orderId: charge.orderId,
      protocol: charge.protocol,
      statusToken,
      provider: charge.provider,
      providerChargeId: charge.providerChargeId,
      method,
      status: charge.status,
      amountBrl: charge.amountBrl,
      items,
      referralCode,
      sessionId,
      leadHash,
      description,
      createdAt: now,
      updatedAt: now,
    });

    await appendKpiEvent({
      type: 'charge_created',
      timestamp: now,
      sessionId,
      leadHash,
      orderId: charge.orderId,
      paymentMethod: method,
      quantity: totalQuantity,
      amountBrl: charge.amountBrl,
      referralCode,
    });

    const responsePayload: Record<string, unknown> = {
      ...charge,
      statusToken,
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
    };

    if (idempotencyKey) {
      await saveIdempotentCheckout(idempotencyKey, responsePayload);
    }

    res.status(200).json(responsePayload);
  } catch (error) {
    if (error instanceof DurableStorageUnavailableError) {
      console.error('[checkout/create]', error.message);
      res.status(503).json({
        error: 'Sistema de pedidos temporariamente indisponivel. Tente novamente ou fale no WhatsApp oficial.',
      });
      return;
    }
    failInternal(
      res,
      'checkout/create',
      error,
      'Nao foi possivel gerar a cobranca agora. Tente novamente em instantes ou fale no WhatsApp oficial.',
    );
  } finally {
    if (idempotencyKey && lockAcquired) {
      await releaseIdempotencyLock(idempotencyKey);
    }
  }
}
