import { getEnv } from '../env.js';
import { readHeader, safeEqual } from '../http.js';
import type {
  ChargeStatusOutput,
  CreateChargeInput,
  CreateChargeOutput,
  PaymentProvider,
  PaymentStatus,
} from './types.js';

function getAsaasBaseUrl(): string {
  return getEnv('ASAAS_ENV') === 'production'
    ? 'https://api.asaas.com/v3'
    : 'https://sandbox.asaas.com/api/v3';
}

function getAsaasApiKey(): string {
  const key = getEnv('ASAAS_API_KEY');
  if (!key) {
    throw new Error('ASAAS_API_KEY não configurada no servidor.');
  }
  return key;
}

function createTimeoutSignal(ms: number): AbortSignal | undefined {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  return undefined;
}

async function asaasRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${getAsaasBaseUrl()}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'novo-imperio-oficial/1.0',
      access_token: getAsaasApiKey(),
      ...(init.headers ?? {}),
    },
    signal: init.signal ?? createTimeoutSignal(15_000),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Asaas API error (${response.status}): ${errorText}`);
  }

  return (await response.json()) as T;
}

function mapAsaasStatus(status: string): PaymentStatus {
  switch (status) {
    case 'RECEIVED':
    case 'CONFIRMED':
    case 'RECEIVED_IN_CASH':
      return 'PAID';
    case 'OVERDUE':
      return 'OVERDUE';
    case 'REFUNDED':
    case 'DELETED':
      return 'CANCELLED';
    default:
      return 'PENDING';
  }
}

function futureDueDateIso(daysAhead: number): string {
  const date = new Date(Date.now() + daysAhead * 86_400_000);
  return date.toISOString().slice(0, 10);
}

/**
 * Builds the Asaas v3 POST /payments payload.
 * Per Asaas v3 docs: installment charges must pass `installmentCount` + `totalValue`
 * (NOT `value` or `installmentValue`), so Asaas splits the total cleanly and handles cent rounding.
 */
export function buildAsaasChargePayload(
  customerId: string,
  input: CreateChargeInput,
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    customer: customerId,
    billingType: input.method,
    dueDate: futureDueDateIso(input.method === 'BOLETO' ? 3 : 1),
    description: `${input.protocol} — ${input.description}`,
    externalReference: input.orderId,
  };

  if (input.method === 'CREDIT_CARD' && input.installments > 1) {
    base.installmentCount = input.installments;
    base.totalValue = input.amountBrl;
  } else {
    base.value = input.amountBrl;
  }

  return base;
}

/**
 * Primary Payment Provider — Asaas v3 API
 * Explicitly supports cultural non-profit associations (CNPJ 399-9), Checkout Transparente,
 * Pix QR Code + Copia e Cola, Credit Card (up to 3x), Boleto Bancário, and WhatsApp billing.
 */
export const asaasProvider: PaymentProvider = {
  name: 'asaas',

  async createCharge(input: CreateChargeInput): Promise<CreateChargeOutput> {
    // 1. Reuse or create customer by CPF
    const existing = await asaasRequest<{ data: Array<{ id: string }> }>(
      `/customers?cpfCnpj=${encodeURIComponent(input.buyer.cpf)}`,
    );

    let customerId = existing.data[0]?.id;
    if (!customerId) {
      const createdCustomer = await asaasRequest<{ id: string }>('/customers', {
        method: 'POST',
        body: JSON.stringify({
          name: input.buyer.name,
          cpfCnpj: input.buyer.cpf,
          mobilePhone: input.buyer.whatsapp,
          email: input.buyer.email,
          notificationDisabled: false,
        }),
      });
      customerId = createdCustomer.id;
    }

    // 2. Create payment charge in Asaas
    const chargePayload = buildAsaasChargePayload(customerId, input);

    const payment = await asaasRequest<{
      id: string;
      status: string;
      invoiceUrl?: string;
    }>('/payments', {
      method: 'POST',
      body: JSON.stringify(chargePayload),
    });

    let pixPayload: string | undefined;
    let pixQrCodeBase64: string | undefined;
    let boletoLine: string | undefined;

    if (input.method === 'PIX') {
      const qr = await asaasRequest<{ encodedImage: string; payload: string }>(
        `/payments/${payment.id}/pixQrCode`,
      );
      pixPayload = qr.payload;
      pixQrCodeBase64 = qr.encodedImage;
    } else if (input.method === 'BOLETO') {
      const ident = await asaasRequest<{ identificationField: string }>(
        `/payments/${payment.id}/identificationField`,
      );
      boletoLine = ident.identificationField;
    }

    return {
      orderId: input.orderId,
      protocol: input.protocol,
      provider: 'asaas',
      providerChargeId: payment.id,
      method: input.method,
      amountBrl: input.amountBrl,
      status: mapAsaasStatus(payment.status),
      pixPayload,
      pixQrCodeBase64,
      boletoLine,
      checkoutUrl: payment.invoiceUrl,
      expiresInMinutes: 30,
    };
  },

  async getChargeStatus(providerChargeId: string): Promise<ChargeStatusOutput> {
    const payment = await asaasRequest<{
      id: string;
      status: string;
      paymentDate?: string;
    }>(`/payments/${encodeURIComponent(providerChargeId)}`);

    return {
      providerChargeId: payment.id,
      status: mapAsaasStatus(payment.status),
      paidAt: payment.paymentDate,
    };
  },

  verifyWebhook(headers: Record<string, string | string[] | undefined>): boolean {
    const expectedToken = getEnv('ASAAS_WEBHOOK_TOKEN');
    if (!expectedToken) return false;
    const token = readHeader(headers, 'asaas-access-token');
    return safeEqual(token, expectedToken);
  },
};
