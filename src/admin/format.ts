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

/** Forma de pagamento com parcelas. Pedidos antigos não guardavam as parcelas. */
export function formatPaymentMethod(method: AdminPaymentMethod, installments?: number): string {
  const label = METHOD_LABEL[method];
  return method === 'CREDIT_CARD' && installments ? `${label} ${installments}x` : label;
}

const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatDateTime(iso: string | undefined): string {
  if (!iso) return '—';
  // O Asaas informa só o dia do pagamento. Passar por Date mostraria a véspera às 21:00.
  const dateOnly = DATE_ONLY_RE.exec(iso);
  if (dateOnly) return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : DATE_TIME.format(date);
}

/** Dia do calendário (AAAA-MM-DD), sem conversão de fuso. */
export function formatDay(day: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('pt-BR', { ...options, timeZone: 'UTC' });
}
