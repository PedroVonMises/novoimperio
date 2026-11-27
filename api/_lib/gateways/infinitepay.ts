import { getEnv } from '../env.js';
import { readBearer, readHeader, readQuery, safeEqual } from '../http.js';
import type {
  ChargeStatusContext,
  ChargeStatusOutput,
  CreateChargeInput,
  CreateChargeOutput,
  PaymentProvider,
} from './types.js';

function createTimeoutSignal(ms: number): AbortSignal | undefined {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

/**
 * Optional Swappable Adapter — InfinitePay Integrated Checkout API
 * Activate by setting PAYMENT_PROVIDER=infinitepay + INFINITEPAY_HANDLE
 * ONLY after verifying that InfinitePay approves Novo Império's CNPJ (399-9).
 *
 * Security note: InfinitePay webhooks do not carry an HMAC signature, so:
 * 1) We keep INFINITEPAY_WEBHOOK_TOKEN out of webhook_url and require it via x-webhook-token
 *    header (or Bearer/query fallback when proxied).
 * 2) The webhook handler ALWAYS re-verifies payment status server-to-server via `payment_check`
 *    before marking any order PAID.
 */
export const infinitePayProvider: PaymentProvider = {
  name: 'infinitepay',

  async createCharge(input: CreateChargeInput): Promise<CreateChargeOutput> {
    const handle = getEnv('INFINITEPAY_HANDLE');
    const siteUrl = (getEnv('PUBLIC_SITE_URL') || 'https://novoimperio.org.br').replace(/\/+$/, '');
    

    if (!handle) {
      throw new Error('INFINITEPAY_HANDLE não configurado no servidor.');
    }

    // Token is validated via x-webhook-token header (or Bearer/query fallback when proxied), NOT embedded in URL.
    // Set INFINITEPAY_WEBHOOK_URL when routing callbacks through an authenticating proxy that injects x-webhook-token.
    const webhookUrl =
      getEnv('INFINITEPAY_WEBHOOK_URL')?.trim() || `${siteUrl}/api/webhooks/payment`;

    const response = await fetch(
      'https://api.infinitepay.io/invoices/public/checkout/links',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handle,
          order_nsu: input.orderId,
          redirect_url: `${siteUrl}/?pedido=${encodeURIComponent(input.protocol)}`,
          webhook_url: webhookUrl,
          items: [
            {
              quantity: 1,
              price: Math.round(input.amountBrl * 100),
              description: `${input.protocol} — ${input.description}`,
            },
          ],
          customer: {
            name: input.buyer.name,
            email: input.buyer.email,
            phone_number: `+55${input.buyer.whatsapp}`,
          },
        }),
        signal: createTimeoutSignal(15_000),
      },
    );

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`InfinitePay API error (${response.status}): ${errorText}`);
    }

    const data = (await response.json()) as { url: string; slug?: string };

    return {
      orderId: input.orderId,
      protocol: input.protocol,
      provider: 'infinitepay',
      providerChargeId: data.slug ?? input.orderId,
      method: input.method,
      amountBrl: input.amountBrl,
      status: 'PENDING',
      checkoutUrl: data.url,
      expiresInMinutes: 30,
    };
  },

  async getChargeStatus(
    providerChargeId: string,
    context?: ChargeStatusContext,
  ): Promise<ChargeStatusOutput> {
    const handle = getEnv('INFINITEPAY_HANDLE');
    if (!handle) {
      throw new Error('INFINITEPAY_HANDLE não configurado no servidor.');
    }

    const body: Record<string, string> = {
      handle,
      order_nsu: context?.orderId || providerChargeId,
    };
    if (context?.transactionNsu) {
      body.transaction_nsu = context.transactionNsu;
    }
    if (context?.slug) {
      body.slug = context.slug;
    } else if (context?.providerChargeId && context.providerChargeId !== body.order_nsu) {
      body.slug = context.providerChargeId;
    }

    const response = await fetch(
      'https://api.infinitepay.io/invoices/public/checkout/payment_check',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: createTimeoutSignal(10_000),
      },
    );

    if (!response.ok) {
      return { providerChargeId, status: 'PENDING' };
    }

    const data = (await response.json()) as { paid?: boolean };
    return {
      providerChargeId,
      status: data.paid === true ? 'PAID' : 'PENDING',
    };
  },

  verifyWebhook(headers, body, query): boolean {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return false;
    }
    const record = body as Record<string, unknown>;
    if (typeof record.order_nsu !== 'string' || record.order_nsu.trim().length === 0) {
      return false;
    }

    // Require shared webhook token — in production, fail if not configured
    const expectedToken = getEnv('INFINITEPAY_WEBHOOK_TOKEN');
    if (!expectedToken) {
      // Webhook token is required for security; without it anyone could forge callbacks
      return false;
    }
    const provided =
      readHeader(headers, 'x-webhook-token')?.trim() ||
      readBearer(headers) ||
      readQuery(query, 'token');
    if (!safeEqual(provided, expectedToken)) {
      return false;
    }

    return true;
  },
};
