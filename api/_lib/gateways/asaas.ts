import { getEnv } from '../env.js';
import { readHeader, safeEqual } from '../http.js';
import type {
  ChargeStatusOutput,
  CreateChargeInput,
  CreateChargeOutput,
  PaymentMethod,
  PaymentProvider,
  PaymentStatus,
} from './types.js';

function isAsaasProduction(): boolean {
  return getEnv('ASAAS_ENV')?.trim().toLowerCase() === 'production';
}

function getAsaasBaseUrl(): string {
  return isAsaasProduction()
    ? 'https://api.asaas.com/v3'
    : 'https://sandbox.asaas.com/api/v3';
}

function getAsaasApiKey(): string {
  const key = getEnv('ASAAS_API_KEY')?.trim();
  if (!key) {
    throw new Error('ASAAS_API_KEY não configurada no servidor.');
  }
  const prod = isAsaasProduction();
  if (prod && key.startsWith('$aact_hmlg')) {
    throw new Error('ASAAS_API_KEY de sandbox ($aact_hmlg) incompatível com ASAAS_ENV=production.');
  }
  if (!prod && key.startsWith('$aact_prod')) {
    throw new Error('ASAAS_API_KEY de produção ($aact_prod) incompatível com ASAAS_ENV=sandbox.');
  }
  return key;
}

/** Normalizes a Brazilian mobile number to 10-11 digits (DDD + number) expected by Asaas. */
export function normalizeAsaasMobilePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    return digits.slice(2);
  }
  return digits;
}

function sanitizeOptionalEmail(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return undefined;
  }
  return trimmed;
}

function waitMs(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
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
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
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
  const fullDesc = `${input.protocol} — ${input.description}`;
  const description = fullDesc.length > 500 ? `${fullDesc.slice(0, 497)}...` : fullDesc;

  const base: Record<string, unknown> = {
    customer: customerId,
    billingType: input.method,
    dueDate: futureDueDateIso(1),
    description,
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
 * Cancels (deletes) a pending Asaas charge so its Pix/boleto can no longer be paid.
 * Used by the admin panel when the diretoria cancels an unpaid order.
 */
export async function cancelAsaasCharge(
  providerChargeId: string,
  method: PaymentMethod,
): Promise<boolean> {
  const id = providerChargeId.trim();
  if (!id) return false;
  let path = `/payments/${encodeURIComponent(id)}`;

  // Compra em 2 ou 3 vezes: excluir uma cobrança não encerra as outras parcelas.
  if (method === 'CREDIT_CARD') {
    const { installment } = await asaasRequest<{ installment?: string | null }>(path);
    if (installment) path = `/installments/${encodeURIComponent(installment)}`;
  }

  const result = await asaasRequest<{ deleted?: boolean }>(path, { method: 'DELETE' });
  return result.deleted === true;
}

/**
 * Primary Payment Provider — Asaas v3 API
 * Explicitly supports cultural non-profit associations (CNPJ 399-9), Checkout Transparente,
 * Pix QR Code + Copia e Cola, Credit Card/Debit (up to 3x), and WhatsApp billing.
 */
export const asaasProvider: PaymentProvider = {
  name: 'asaas',

  async createCharge(input: CreateChargeInput): Promise<CreateChargeOutput> {
    // 1. Reuse or create customer by CPF
    const existing = await asaasRequest<{ data?: Array<{ id: string }> }>(
      `/customers?cpfCnpj=${encodeURIComponent(input.buyer.cpf)}`,
    );

    let customerId = existing.data?.[0]?.id;
    if (!customerId) {
      const mobilePhone = normalizeAsaasMobilePhone(input.buyer.whatsapp);
      const email = sanitizeOptionalEmail(input.buyer.email);
      const createdCustomer = await asaasRequest<{ id: string }>('/customers', {
        method: 'POST',
        body: JSON.stringify({
          name: input.buyer.name,
          cpfCnpj: input.buyer.cpf,
          mobilePhone,
          ...(email ? { email } : {}),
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

    if (input.method === 'PIX') {
      const retryDelayMs = getEnv('VITEST') === 'true' ? 10 : 300;
      const fetchPixQr = () =>
        asaasRequest<{ encodedImage: string; payload: string }>(
          `/payments/${payment.id}/pixQrCode`,
        );

      try {
        const qr = await fetchPixQr();
        pixPayload = qr.payload;
        pixQrCodeBase64 = qr.encodedImage;
      } catch {
        await waitMs(retryDelayMs);
        try {
          const qr = await fetchPixQr();
          pixPayload = qr.payload;
          pixQrCodeBase64 = qr.encodedImage;
        } catch (err) {
          if (payment.invoiceUrl) {
            console.error('[asaas] pixQrCode fallback to invoiceUrl:', err);
          } else {
            throw err;
          }
        }
      }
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
      checkoutUrl: payment.invoiceUrl,
      expiresInMinutes: 30,
    };
  },

  async getChargeStatus(providerChargeId: string): Promise<ChargeStatusOutput> {
    const payment = await asaasRequest<{
      id: string;
      status: string;
      deleted?: boolean;
      paymentDate?: string | null;
      confirmedDate?: string | null;
    }>(`/payments/${encodeURIComponent(providerChargeId)}`);

    return {
      providerChargeId: payment.id,
      // Cobrança excluída continua com o status antigo e apenas `deleted: true`.
      status: payment.deleted === true ? 'CANCELLED' : mapAsaasStatus(payment.status),
      paidAt: payment.paymentDate ?? payment.confirmedDate ?? undefined,
    };
  },

  verifyWebhook(headers: Record<string, string | string[] | undefined>): boolean {
    const expectedToken = getEnv('ASAAS_WEBHOOK_TOKEN')?.trim();
    if (!expectedToken) return false;
    const token = readHeader(headers, 'asaas-access-token')?.trim();
    return safeEqual(token, expectedToken);
  },
};
