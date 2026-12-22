/**
 * Regra única de busca, filtro e ordenação de pedidos, usada pelo painel e por
 * `api/_lib/adminOrders.ts`. Pura: sem DOM e sem acesso a dados.
 */

export type OrdersSort = 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';

export interface FilterableOrder {
  orderId: string;
  protocol: string;
  method: string;
  status: string;
  amountBrl: number;
  couponCode?: string;
  referralCode?: string;
  description: string;
  createdAt: string;
  buyer: { name: string; cpf: string; whatsapp?: string; email?: string };
  items: ReadonlyArray<{
    alaId: string;
    code: string;
    title: string;
    size: string;
    participantName?: string;
  }>;
}

export interface OrderFilters {
  status?: string;
  method?: string;
  alaId?: string;
  search?: string;
  sort?: OrdersSort;
}

const MIN_SEARCH_DIGITS = 3;

export function normalizeSearchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function onlyDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

/** Cada palavra precisa aparecer em algum campo; só números procuram também no CPF e no WhatsApp. */
export function matchesOrderSearch(order: FilterableOrder, search: string): boolean {
  const query = normalizeSearchText(search);
  if (!query) return true;

  const digits = onlyDigits(query);
  if (digits.length >= MIN_SEARCH_DIGITS && !/[a-z]/.test(query)) {
    if (onlyDigits(order.buyer.cpf).includes(digits)) return true;
    if (onlyDigits(order.buyer.whatsapp ?? '').includes(digits)) return true;
  }

  const haystack = normalizeSearchText(
    [
      order.protocol,
      order.orderId,
      order.buyer.name,
      order.buyer.email,
      order.couponCode,
      order.referralCode,
      order.description,
      ...order.items.flatMap((item) => [
        item.alaId,
        item.code,
        item.title,
        item.size,
        item.participantName,
      ]),
    ].join('\n'),
  );
  return query.split(/\s+/).every((word) => haystack.includes(word));
}

function timeOf(order: FilterableOrder): number {
  const parsed = Date.parse(order.createdAt);
  return Number.isFinite(parsed) ? parsed : 0;
}

function compareOrders(sort: OrdersSort): (a: FilterableOrder, b: FilterableOrder) => number {
  const newest = (a: FilterableOrder, b: FilterableOrder): number =>
    timeOf(b) - timeOf(a) || b.orderId.localeCompare(a.orderId);
  switch (sort) {
    case 'oldest':
      return (a, b) => newest(b, a);
    case 'amount_desc':
      return (a, b) => b.amountBrl - a.amountBrl || newest(a, b);
    case 'amount_asc':
      return (a, b) => a.amountBrl - b.amountBrl || newest(a, b);
    default:
      return newest;
  }
}

export function filterAndSortOrders<T extends FilterableOrder>(
  orders: readonly T[],
  filters: OrderFilters,
): T[] {
  return orders
    .filter(
      (order) =>
        (!filters.status || order.status === filters.status) &&
        (!filters.method || order.method === filters.method) &&
        (!filters.alaId || order.items.some((item) => item.alaId === filters.alaId)) &&
        matchesOrderSearch(order, filters.search ?? ''),
    )
    .sort(compareOrders(filters.sort ?? 'newest'));
}
