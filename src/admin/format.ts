import type { AdminOrderProvider, AdminOrderStatus, AdminPaymentMethod } from './types';

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

const DATE_TIME = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

export const STATUS_LABEL: Record<AdminOrderStatus, string> = {
  PAID: 'Pago',
  PENDING: 'Pendente',
  OVERDUE: 'Vencido',
  CANCELLED: 'Cancelado',
};

export const METHOD_LABEL: Record<AdminPaymentMethod, string> = {
  PIX: 'Pix',
  CREDIT_CARD: 'Cartão',
};

export const PROVIDER_LABEL: Record<AdminOrderProvider, string> = {
  asaas: 'Asaas',
  infinitepay: 'InfinitePay',
};

export function formatBrl(value: number): string {
  return BRL.format(Number.isFinite(value) ? value : 0);
}

export function formatDateTime(iso: string | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : DATE_TIME.format(date);
}
