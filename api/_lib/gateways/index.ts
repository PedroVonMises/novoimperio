import { getEnv } from '../env.js';
import { asaasProvider } from './asaas.js';
import { infinitePayProvider } from './infinitepay.js';
import type { PaymentProvider } from './types.js';

export function getPaymentProvider(): PaymentProvider {
  const configured = (getEnv('PAYMENT_PROVIDER') || 'asaas').toLowerCase();
  if (configured === 'infinitepay') {
    return infinitePayProvider;
  }
  return asaasProvider;
}
