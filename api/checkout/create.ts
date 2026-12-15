import {
  acquireIdempotencyLock,
  assertDurableStorageReady,
  DurableStorageUnavailableError,
  generateIdempotencyFingerprint,
  getIdempotentCheckout,
  releaseIdempotencyLock,
  saveIdempotentCheckout,
  saveOrderRecord,
  updateOrderStatus,
  type StoredOrderBuyer,
} from '../_lib/orderStore.js';
import { encryptCpfForStorage } from '../_lib/adminAuth.js';
import {
  confirmReservation,
  releaseReservation,
  reserveStock,
} from '../_lib/inventoryStore.js';
import { isMagicLinkAla } from '../../shared/costumeCatalog.js';
import {
  buildOrderId,
  formatOrderDescription,
  generateProtocol,
  generateStatusToken,
  resolveCheckoutCart,
  sanitizeReferralCode,
  validateBrazilianCpf,
} from '../_lib/catalog.js';
import { isValidAmigosMagicToken, readMagicTokenFromRequest } from '../_lib/magicLink.js';
import { getPaymentProvider } from '../_lib/gateways/index.js';
import type { CreateChargeOutput, PaymentMethod } from '../_lib/gateways/types.js';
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
  couponCode?: unknown;
  referralCode?: unknown;
  sessionId?: unknown;
  leadHash?: unknown;
  idempotencyKey?: unknown;
  magicToken?: unknown;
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

  // Rate limit checkout creation: max 15 requests per validated IP every 5 minutes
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

  const buyerName = String(body.buyer?.name ?? '').trim();
  const buyerCpf = String(body.buyer?.cpf ?? '').replace(/\D/g, '');
  const buyerWhatsapp = String(body.buyer?.whatsapp ?? '').replace(/\D/g, '');
  const buyerEmail =
    typeof body.buyer?.email === 'string' && body.buyer.email.trim().length > 0
      ? body.buyer.email.trim()
      : undefined;

  const rawMethod = body.paymentMethod;
  if (
    rawMethod !== undefined &&
    rawMethod !== null &&
    rawMethod !== '' &&
    rawMethod !== 'PIX' &&
    rawMethod !== 'CREDIT_CARD' &&
    rawMethod !== 'CASH'
  ) {
    res.status(400).json({
      error:
        'Metodo de pagamento nao suportado. Escolha Pix, Cartao de Credito/Debito ou Dinheiro (na retirada).',
    });
    return;
  }

  const method: PaymentMethod =
    rawMethod === 'CREDIT_CARD' || rawMethod === 'CASH' ? rawMethod : 'PIX';

  let idempotencyKey: string | undefined;
  let lockAcquired = false;
  let reservationId: string | undefined;
  let persistedOrderId: string | undefined;
  let chargeSucceeded = false;

  try {
    const rawRequestedItems = Array.isArray(body.items) ? body.items : [{ alaId: body.alaId }];
    const requestsMagicLinkAla = rawRequestedItems.some(
      (entry) =>
        Boolean(entry) &&
        typeof entry === 'object' &&
        typeof (entry as { alaId?: unknown }).alaId === 'string' &&
        isMagicLinkAla((entry as { alaId: string }).alaId.trim()),
    );
    const providedMagicToken = readMagicTokenFromRequest(req, body);
    const magicLinkAuthorized = isValidAmigosMagicToken(providedMagicToken);

    if (requestsMagicLinkAla && !magicLinkAuthorized) {
      res.status(403).json({
        error:
          'A Ala Amigos do Império está disponível exclusivamente através do link oficial enviado pela equipe no WhatsApp.',
      });
      return;
    }

    // Authoritative server-side cart resolution & total calculation (never trusts client price)
    const cartResult = resolveCheckoutCart(body, { allowMagicLink: magicLinkAuthorized });
    if (!cartResult.ok) {
      res.status(400).json({ error: cartResult.error });
      return;
    }

    const { items, totalQuantity, subtotalBrl, discountBrl, couponCode, amountBrl } = cartResult.cart;
    const referralCode = sanitizeReferralCode(body.referralCode);
    const sessionId = sanitizeTrackingToken(body.sessionId, 64);
    const leadHash = sanitizeTrackingToken(body.leadHash, 64);

    const rawInstallments = Number(body.installments ?? 1);
    const installments =
      method === 'CREDIT_CARD' && Number.isFinite(rawInstallments)
        ? Math.min(3, Math.max(1, Math.trunc(rawInstallments)))
        : 1;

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

    // Fail fast in production if durable storage is unavailable — prevents orphan charges or locks
    assertDurableStorageReady();

    // Always compute buyer + cart + payment payload fingerprint
    const payloadFingerprint = generateIdempotencyFingerprint(
      { name: buyerName, cpf: buyerCpf, whatsapp: buyerWhatsapp, email: buyerEmail },
      items.map((i) => ({
        alaId: i.alaId,
        size: i.size,
        quantity: i.quantity,
        participantName: i.participantName,
      })),
      method,
      installments,
      couponCode,
    );

    const explicitKey = sanitizeTrackingToken(
      readHeader(req.headers, 'idempotency-key') ??
        (typeof body.idempotencyKey === 'string' ? body.idempotencyKey : undefined),
      64,
    );
    idempotencyKey = explicitKey ?? payloadFingerprint;

    // Fast-path idempotency replay (verifies fingerprint when explicit key is reused)
    const initialLookup = await getIdempotentCheckout(idempotencyKey, payloadFingerprint);
    if (initialLookup.status === 'conflict') {
      res.status(409).json({
        error: 'Chave de idempotencia ja utilizada com dados de pedido diferentes.',
      });
      return;
    }
    if (initialLookup.status === 'hit') {
      res.status(200).json(initialLookup.payload);
      return;
    }

    // Fail-closed lock acquisition (Redis SET NX or local lock)
    lockAcquired = await acquireIdempotencyLock(idempotencyKey);
    if (!lockAcquired) {
      res.status(409).json({
        error: 'Sua cobranca ja esta sendo gerada. Aguarde alguns segundos.',
      });
      return;
    }

    // Double-check cache after lock acquisition in case a concurrent request just finished
    const postLockLookup = await getIdempotentCheckout(idempotencyKey, payloadFingerprint);
    if (postLockLookup.status === 'conflict') {
      res.status(409).json({
        error: 'Chave de idempotencia ja utilizada com dados de pedido diferentes.',
      });
      return;
    }
    if (postLockLookup.status === 'hit') {
      res.status(200).json(postLockLookup.payload);
      return;
    }

    // Atomic server-side stock reservation validated against shared/costumeCatalog.ts
    const stockItems = items.map((i) => ({ alaId: i.alaId, size: i.size, quantity: i.quantity }));
    const reservation = await reserveStock(stockItems);
    if (!reservation.ok || !reservation.reservationId) {
      res.status(409).json({
        error: reservation.error || 'Estoque indisponível para um ou mais itens.',
      });
      return;
    }
    reservationId = reservation.reservationId;

    const protocol = generateProtocol();
    const statusToken = generateStatusToken();
    const orderId = buildOrderId(protocol, referralCode);
    const description = formatOrderDescription(items, referralCode, couponCode);
    const now = new Date().toISOString();
    const storedBuyer: StoredOrderBuyer = {
      name: buyerName,
      cpf: encryptCpfForStorage(buyerCpf),
      whatsapp: buyerWhatsapp,
      ...(buyerEmail ? { email: buyerEmail } : {}),
    };

    let charge: CreateChargeOutput;

    if (method === 'CASH') {
      const cashChargeId = `cash_${protocol}`;
      const cashOrderRecord = {
        orderId,
        protocol,
        statusToken,
        provider: 'quadra' as const,
        providerChargeId: cashChargeId,
        method,
        status: 'RESERVED' as const,
        amountBrl,
        subtotalBrl,
        discountBrl,
        couponCode,
        items,
        buyer: storedBuyer,
        referralCode,
        sessionId,
        leadHash,
        description,
        createdAt: now,
        reservationId,
        updatedAt: now,
      };

      await saveOrderRecord(cashOrderRecord);
      persistedOrderId = orderId;

      const confirmed = await confirmReservation(reservationId);
      if (!confirmed.ok) {
        throw new Error(confirmed.error || 'Falha ao confirmar reserva em dinheiro.');
      }
      chargeSucceeded = true;

      charge = {
        orderId,
        protocol,
        provider: 'quadra',
        providerChargeId: cashChargeId,
        method: 'CASH',
        amountBrl,
        status: 'RESERVED',
        expiresInMinutes: 0,
      };
    } else {
      const provider = getPaymentProvider();

      // TRANSACTIONAL CHECKOUT: persist PENDING order record BEFORE charging the gateway
      const initialOrderRecord = {
        orderId,
        protocol,
        statusToken,
        provider: provider.name,
        providerChargeId: '',
        method,
        status: 'PENDING' as const,
        amountBrl,
        subtotalBrl,
        discountBrl,
        couponCode,
        items,
        buyer: storedBuyer,
        referralCode,
        sessionId,
        leadHash,
        description,
        createdAt: now,
        reservationId,
        updatedAt: now,
      };

      await saveOrderRecord(initialOrderRecord);
      persistedOrderId = orderId;

      charge = await provider.createCharge({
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
      chargeSucceeded = true;

      const updatedAt = new Date().toISOString();
      const paidAt = charge.status === 'PAID' ? updatedAt : undefined;
      const updatedOrder = {
        ...initialOrderRecord,
        provider: charge.provider,
        providerChargeId: charge.providerChargeId,
        status: charge.status,
        amountBrl: charge.amountBrl,
        paidAt,
        updatedAt,
      };

      await saveOrderRecord(updatedOrder);

      // If gateway settled synchronously (e.g. instant capture), record paid KPI and confirm stock
      if (charge.status === 'PAID') {
        await appendKpiEvent({
          type: 'paid',
          timestamp: paidAt ?? updatedAt,
          sessionId,
          leadHash,
          orderId: charge.orderId,
          paymentMethod: method,
          quantity: totalQuantity,
          amountBrl: charge.amountBrl,
          referralCode,
        });
        await confirmReservation(reservationId).catch((e) =>
          console.error('[checkout/create] Failed to confirm reservation:', e),
        );
      }
    }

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
      subtotalBrl,
      discountBrl,
      couponCode,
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
        couponCode: couponCode ?? null,
        discountBrl,
        subtotalBrl,
        itemizedSummary: description,
        items,
      },
    };

    await saveIdempotentCheckout(idempotencyKey, responsePayload, payloadFingerprint);

    res.status(200).json(responsePayload);
  } catch (error) {
    // Release inventory reservation and cancel uncommitted order if gateway creation failed
    if (!chargeSucceeded && reservationId) {
      await releaseReservation(reservationId).catch((e) =>
        console.error('[checkout/create] Failed to release reservation:', e),
      );
    }
    if (!chargeSucceeded && persistedOrderId) {
      await updateOrderStatus({ orderId: persistedOrderId }, 'CANCELLED').catch((e) =>
        console.error('[checkout/create] Failed to mark uncommitted order cancelled:', e),
      );
    }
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
