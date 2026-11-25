export type PaymentMethod = 'PIX' | 'CREDIT_CARD' | 'BOLETO';

export type PaymentStatus = 'PENDING' | 'PAID' | 'OVERDUE' | 'CANCELLED';

export interface CreateChargeInput {
  orderId: string;
  protocol: string;
  description: string;
  amountBrl: number;
  method: PaymentMethod;
  installments: number;
  buyer: {
    name: string;
    cpf: string;
    whatsapp: string;
    email?: string;
  };
}

export interface CreateChargeOutput {
  orderId: string;
  protocol: string;
  provider: 'asaas' | 'infinitepay';
  providerChargeId: string;
  method: PaymentMethod;
  amountBrl: number;
  status: PaymentStatus;
  pixPayload?: string;
  pixQrCodeBase64?: string;
  boletoLine?: string;
  checkoutUrl?: string;
  expiresInMinutes: number;
}

export interface ChargeStatusContext {
  orderId?: string;
  providerChargeId?: string;
  transactionNsu?: string;
  slug?: string;
}

export interface ChargeStatusOutput {
  providerChargeId: string;
  status: PaymentStatus;
  paidAt?: string;
}

export interface PaymentProvider {
  readonly name: 'asaas' | 'infinitepay';
  createCharge(input: CreateChargeInput): Promise<CreateChargeOutput>;
  getChargeStatus(
    providerChargeId: string,
    context?: ChargeStatusContext,
  ): Promise<ChargeStatusOutput>;
  verifyWebhook(
    headers: Record<string, string | string[] | undefined>,
    body: unknown,
    query?: Record<string, string | string[] | undefined>,
  ): boolean;
}
