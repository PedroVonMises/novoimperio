import { getEnv } from '../env.js';
import type {
  ChargeStatusOutput,
  CreateChargeInput,
  CreateChargeOutput,
  PaymentProvider,
} from './types.js';

/**
 * Optional Swappable Adapter — InfinitePay Integrated Checkout API
 * Activate by setting PAYMENT_PROVIDER=infinitepay + INFINITEPAY_HANDLE
 * ONLY after verifying that InfinitePay approves Novo Império's CNPJ (399-9).
 * Offers 0.00% Pix and 2.69%–3.15% Credit Card (hosted redirect checkout).
 */
export const infinitePayProvider: PaymentProvider = {
  name: 'infinitepay',

  async createCharge(input: CreateChargeInput): Promise<CreateChargeOutput> {
    const handle = getEnv('INFINITEPAY_HANDLE');
    const siteUrl = getEnv('PUBLIC_SITE_URL') || 'https://novoimperio.org.example';

    if (!handle) {
      throw new Error('INFINITEPAY_HANDLE não configurado no servidor.');
    }

    const response = await fetch(
      'https://api.infinitepay.io/invoices/public/checkout/links',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handle,
          order_nsu: input.orderId,
          redirect_url: `${siteUrl}/?pedido=${encodeURIComponent(input.protocol)}`,
          webhook_url: `${siteUrl}/api/webhooks/payment`,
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

  async getChargeStatus(providerChargeId: string): Promise<ChargeStatusOutput> {
    const handle = getEnv('INFINITEPAY_HANDLE');
    if (!handle) {
      throw new Error('INFINITEPAY_HANDLE não configurado no servidor.');
    }

    const response = await fetch(
      'https://api.infinitepay.io/invoices/public/checkout/payment_check',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          handle,
          order_nsu: providerChargeId,
        }),
      },
    );

    if (!response.ok) {
      return { providerChargeId, status: 'PENDING' };
    }

    const data = (await response.json()) as { paid?: boolean };
    return {
      providerChargeId,
      status: data.paid ? 'PAID' : 'PENDING',
    };
  },

  verifyWebhook(_headers, body): boolean {
    return Boolean(body && typeof body === 'object' && 'order_nsu' in body);
  },
};
