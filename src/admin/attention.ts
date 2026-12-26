import type { AdminOrderDto } from './types';

/** Mesmo prazo em que o estoque fica guardado para quem ainda não pagou. */
const PENDING_GRACE_MS = 30 * 60_000;

export interface AttentionGroups {
  disputed: AdminOrderDto[];
  stock: AdminOrderDto[];
  cancelIncomplete: AdminOrderDto[];
  deliveredThenCancelled: AdminOrderDto[];
  overdue: AdminOrderDto[];
  pending: AdminOrderDto[];
}

export function groupOrdersNeedingAttention(
  orders: readonly AdminOrderDto[],
  nowMs: number,
): AttentionGroups {
  const oldestFirst = [...orders].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const cancelled = oldestFirst.filter((order) => order.status === 'CANCELLED');
  return {
    disputed: oldestFirst.filter((order) => order.status === 'PAID' && order.paymentDispute),
    stock: oldestFirst.filter(
      (order) => order.status === 'PAID' && Boolean(order.stockIssue || order.paidAfterCancel),
    ),
    cancelIncomplete: cancelled.filter(
      (order) => order.chargeCancelPending || order.stockReturnPending,
    ),
    deliveredThenCancelled: cancelled.filter((order) => order.deliveredAt),
    overdue: oldestFirst.filter((order) => order.status === 'OVERDUE'),
    pending: oldestFirst.filter(
      (order) =>
        order.status === 'PENDING' && nowMs - Date.parse(order.createdAt) > PENDING_GRACE_MS,
    ),
  };
}

/** Quantos pedidos aparecem na tela "Precisa de atenção", sem contar duas vezes o mesmo. */
export function countOrdersNeedingAttention(groups: AttentionGroups): number {
  return new Set(
    Object.values(groups).flatMap((group: AdminOrderDto[]) => group.map((order) => order.orderId)),
  ).size;
}

/** Link de conversa com quem comprou, ou null se o telefone não for um número brasileiro com DDD. */
export function buyerWhatsappUrl(phone: string | undefined, message: string): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  const local = digits.length > 11 && digits.startsWith('55') ? digits.slice(2) : digits;
  if (local.length !== 10 && local.length !== 11) return null;
  return `https://wa.me/55${local}?text=${encodeURIComponent(message)}`;
}
