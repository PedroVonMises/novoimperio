import {
  COSTUME_CATALOG_PRICING,
  type CostumeAlaId,
  type CostumePricingEntry,
} from '../../shared/costumeCatalog.js';
import { filterAndSortOrders, type OrdersSort } from '../../shared/orderFilters.js';
import { decryptCpfFromStorage, formatCpf, maskCpf } from './adminAuth.js';
import type { PaymentMethod, PaymentStatus } from './gateways/types.js';
import { getAllStock } from './inventoryStore.js';
import {
  listOrderRecords,
  openDispute,
  type OrderRecord,
  type PaymentDispute,
  type StoredCartItem,
} from './orderStore.js';
import { hasRedisConfig } from './redis.js';
import { computeReconciledStockSnapshot } from './stockSnapshot.js';

export interface AdminOrdersFilters {
  status?: string;
  method?: string;
  alaId?: string;
  search?: string;
  from?: string;
  to?: string;
  sort?: string;
}

export interface AdminOrderBuyerDto {
  name: string;
  cpf: string;
  cpfFormatted: string;
  cpfMasked: string;
  whatsapp?: string;
  email?: string;
}

export interface AdminOrderDto {
  orderId: string;
  protocol: string;
  provider: 'asaas' | 'infinitepay';
  providerChargeId: string;
  method: PaymentMethod;
  installments?: number;
  status: PaymentStatus;
  amountBrl: number;
  subtotalBrl: number;
  discountBrl: number;
  couponCode?: string;
  totalQuantity: number;
  items: StoredCartItem[];
  buyer: AdminOrderBuyerDto;
  referralCode?: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
  stockIssue?: OrderRecord['stockIssue'];
  paidAfterCancel?: boolean;
  chargeCancelPending?: boolean;
  stockReturnPending?: boolean;
  cancelReason?: OrderRecord['cancelReason'];
  /** Só enquanto estiver em aberto. */
  paymentDispute?: Pick<PaymentDispute, 'kind' | 'refundedBrl' | 'since'>;
  deliveredAt?: string;
  deliveredBy?: string;
}

export interface AdminOrdersSummaryDto {
  totalOrders: number;
  filteredOrders: number;
  cancelledFilteredOrders: number;
  activeOrders: number;
  paidOrders: number;
  pendingOrders: number;
  overdueOrders: number;
  cancelledOrders: number;
  totalCostumesActive: number;
  paidCostumes: number;
  pendingCostumes: number;
  confirmedRevenueBrl: number;
  pendingRevenueBrl: number;
  cancelledAmountBrl: number;
  totalDiscountBrl: number;
  couponsUsedCount: number;
  averageTicketBrl: number;
  conversionPaidRate: number;
}

export interface AdminPaymentMethodBreakdownDto {
  method: PaymentMethod;
  label: string;
  orderCount: number;
  costumeCount: number;
  confirmedRevenueBrl: number;
  expectedRevenueBrl: number;
  totalRevenueBrl: number;
  sharePercent: number;
}

export interface AdminStatusBreakdownDto {
  status: PaymentStatus;
  label: string;
  orderCount: number;
  costumeCount: number;
  amountBrl: number;
  sharePercent: number;
}

export interface AdminAlaBreakdownDto {
  alaId: string;
  code: string;
  title: string;
  unitPriceBrl: number;
  isActive: boolean;
  paidUnits: number;
  pendingUnits: number;
  cancelledUnits: number;
  confirmedRevenueBrl: number;
  stockAvailable: number;
  stockReserved: number;
  stockTotalRemaining: number;
  stockBySize: Record<string, number>;
  sizeBreakdown: Record<string, number>;
}

export interface AdminDailySaleDto {
  date: string;
  orderCount: number;
  costumeCount: number;
  confirmedRevenueBrl: number;
  pendingRevenueBrl: number;
}

export interface AdminOrdersResponseDto {
  generatedAt: string;
  storageMode: 'redis' | 'local';
  /** false quando faltam pedidos no relatório (lista cortada ou registro ilegível). */
  dataComplete: boolean;
  summary: AdminOrdersSummaryDto;
  byPaymentMethod: AdminPaymentMethodBreakdownDto[];
  byStatus: AdminStatusBreakdownDto[];
  byAla: AdminAlaBreakdownDto[];
  dailySales: AdminDailySaleDto[];
  orders: AdminOrderDto[];
  cancelledOrders: AdminOrderDto[];
}

const VALID_METHODS: readonly PaymentMethod[] = ['PIX', 'CREDIT_CARD'];
const VALID_STATUSES: readonly PaymentStatus[] = [
  'PAID',
  'PENDING',
  'OVERDUE',
  'CANCELLED',
];

// Cancelled orders are excluded from financial/operational aggregates (revenue KPIs,
// payment-method breakdown, daily sales, ala performance, average ticket, conversion)
// and kept in a separate list, while still appearing in byStatus ("Por Status do Pedido").

const METHOD_LABELS: Record<PaymentMethod, string> = {
  PIX: 'Pix',
  CREDIT_CARD: 'Cartão de Crédito',
};

const STATUS_LABELS: Record<PaymentStatus, string> = {
  PAID: 'Pago',
  PENDING: 'Pendente',
  OVERDUE: 'Vencido',
  CANCELLED: 'Cancelado',
};

const SAO_PAULO_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function roundPercent(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

export function toSaoPauloDateKey(isoTimestamp: string): string {
  // O Asaas informa só o dia, já no fuso do Brasil. Converter mudaria para a véspera.
  if (ISO_DATE_RE.test(isoTimestamp)) return isoTimestamp;
  const parsed = Date.parse(isoTimestamp);
  if (!Number.isFinite(parsed)) {
    return ISO_DATE_RE.test(isoTimestamp.slice(0, 10)) ? isoTimestamp.slice(0, 10) : '';
  }
  return SAO_PAULO_DATE_FORMATTER.format(new Date(parsed));
}

function serializeBuyer(record: OrderRecord): AdminOrderBuyerDto {
  if (!record.buyer) {
    return {
      name: 'Nao registrado',
      cpf: '',
      cpfFormatted: 'Nao registrado',
      cpfMasked: 'Nao registrado',
    };
  }

  const decryptedCpf = decryptCpfFromStorage(record.buyer.cpf);
  const hasValidCpf = decryptedCpf.length === 11;

  return {
    name: record.buyer.name?.trim() || 'Nao registrado',
    cpf: decryptedCpf,
    cpfFormatted: hasValidCpf ? formatCpf(decryptedCpf) : 'Nao registrado',
    cpfMasked: hasValidCpf ? maskCpf(decryptedCpf) : 'Nao registrado',
    ...(record.buyer.whatsapp ? { whatsapp: record.buyer.whatsapp } : {}),
    ...(record.buyer.email ? { email: record.buyer.email } : {}),
  };
}

/**
 * Serializes a stored OrderRecord into AdminOrderDto.
 * Decrypts buyer.cpf, handles legacy records without buyer, and NEVER exposes statusToken.
 */
export function serializeOrderRecord(record: OrderRecord): AdminOrderDto {
  const items: StoredCartItem[] = Array.isArray(record.items) ? record.items : [];
  const totalQuantity = items.reduce((sum, item) => sum + Math.max(0, Number(item.quantity) || 0), 0);
  const itemsSubtotal = items.reduce(
    (sum, item) => sum + (Number.isFinite(item.subtotalBrl) ? item.subtotalBrl : 0),
    0,
  );
  const amountBrl = roundMoney(Number.isFinite(record.amountBrl) ? record.amountBrl : 0);
  const subtotalBrl = roundMoney(
    typeof record.subtotalBrl === 'number' && Number.isFinite(record.subtotalBrl)
      ? record.subtotalBrl
      : itemsSubtotal > 0
        ? itemsSubtotal
        : amountBrl,
  );
  const discountBrl = roundMoney(
    typeof record.discountBrl === 'number' && Number.isFinite(record.discountBrl)
      ? Math.max(0, record.discountBrl)
      : Math.max(0, subtotalBrl - amountBrl),
  );

  const dispute = openDispute(record);

  return {
    orderId: record.orderId,
    protocol: record.protocol,
    provider: record.provider,
    providerChargeId: record.providerChargeId,
    method: record.method,
    ...(record.installments ? { installments: record.installments } : {}),
    status: record.status,
    amountBrl,
    subtotalBrl,
    discountBrl,
    ...(record.couponCode ? { couponCode: record.couponCode } : {}),
    totalQuantity,
    items,
    buyer: serializeBuyer(record),
    ...(record.referralCode ? { referralCode: record.referralCode } : {}),
    description: record.description,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    ...(record.paidAt ? { paidAt: record.paidAt } : {}),
    ...(record.stockIssue ? { stockIssue: record.stockIssue } : {}),
    ...(record.paidAfterCancel ? { paidAfterCancel: true } : {}),
    ...(record.chargeCancelPending ? { chargeCancelPending: true } : {}),
    ...(record.stockReturnPending ? { stockReturnPending: true } : {}),
    ...(record.cancelReason ? { cancelReason: record.cancelReason } : {}),
    ...(dispute
      ? {
          paymentDispute: {
            kind: dispute.kind,
            refundedBrl: dispute.refundedBrl,
            since: dispute.since,
          },
        }
      : {}),
    ...(record.deliveredAt ? { deliveredAt: record.deliveredAt } : {}),
    ...(record.deliveredBy ? { deliveredBy: record.deliveredBy } : {}),
  };
}

function parseSort(raw: string | undefined): OrdersSort {
  if (raw === 'oldest' || raw === 'amount_desc' || raw === 'amount_asc') {
    return raw;
  }
  return 'newest';
}

function filterByPeriod(
  orders: AdminOrderDto[],
  filters: AdminOrdersFilters,
  dateKeyOf: (order: AdminOrderDto) => string,
): AdminOrderDto[] {
  const from = filters.from?.trim();
  const to = filters.to?.trim();
  const fromFilter = from && ISO_DATE_RE.test(from) ? from : undefined;
  const toFilter = to && ISO_DATE_RE.test(to) ? to : undefined;
  if (!fromFilter && !toFilter) return orders;
  return orders.filter((order) => {
    const dateKey = dateKeyOf(order);
    if (!dateKey) return false;
    return (!fromFilter || dateKey >= fromFilter) && (!toFilter || dateKey <= toFilter);
  });
}

/** Dia em que o pedido entra em "vendas por dia": o do pagamento, ou o da criação se não foi pago. */
function saleDateKey(order: AdminOrderDto): string {
  return toSaoPauloDateKey(
    order.status === 'PAID' ? (order.paidAt ?? order.createdAt) : order.createdAt,
  );
}

function buildDailySales(orders: readonly AdminOrderDto[]): AdminDailySaleDto[] {
  const days = new Map<string, AdminDailySaleDto>();
  for (const order of orders) {
    const date = saleDateKey(order);
    if (!date) continue;
    let day = days.get(date);
    if (!day) {
      day = {
        date,
        orderCount: 0,
        costumeCount: 0,
        confirmedRevenueBrl: 0,
        pendingRevenueBrl: 0,
      };
      days.set(date, day);
    }
    day.orderCount += 1;
    day.costumeCount += order.totalQuantity;
    if (order.status === 'PAID') {
      day.confirmedRevenueBrl = roundMoney(day.confirmedRevenueBrl + order.amountBrl);
    } else {
      day.pendingRevenueBrl = roundMoney(day.pendingRevenueBrl + order.amountBrl);
    }
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** Filtros da tabela, sem o período, que depende da data usada em cada parte do relatório. */
function applyFilters(orders: AdminOrderDto[], filters: AdminOrdersFilters): AdminOrderDto[] {
  const statusUpper = filters.status?.trim().toUpperCase();
  const statusFilter =
    statusUpper &&
    statusUpper !== 'ALL' &&
    (VALID_STATUSES as readonly string[]).includes(statusUpper)
      ? (statusUpper as PaymentStatus)
      : undefined;

  const methodUpper = filters.method?.trim().toUpperCase();
  const methodFilter =
    methodUpper &&
    methodUpper !== 'ALL' &&
    (VALID_METHODS as readonly string[]).includes(methodUpper)
      ? (methodUpper as PaymentMethod)
      : undefined;

  const alaIdRaw = filters.alaId?.trim();
  const alaIdFilter = alaIdRaw && alaIdRaw.toUpperCase() !== 'ALL' ? alaIdRaw : undefined;

  return filterAndSortOrders(orders, {
    status: statusFilter,
    method: methodFilter,
    alaId: alaIdFilter,
    search: filters.search,
    sort: parseSort(filters.sort),
  });
}

export async function buildAdminOrdersReport(
  filters: AdminOrdersFilters = {},
): Promise<AdminOrdersResponseDto> {
  const [{ orders: rawOrders, complete }, stockItems] = await Promise.all([
    listOrderRecords(),
    getAllStock(),
  ]);

  const allOrders = rawOrders.map(serializeOrderRecord);
  const matchingOrders = applyFilters(allOrders, filters);
  const filteredOrders = filterByPeriod(matchingOrders, filters, (order) =>
    toSaoPauloDateKey(order.createdAt),
  );
  const analyzableOrders = filteredOrders.filter((order) => order.status !== 'CANCELLED');
  const cancelledOrders = filteredOrders.filter((order) => order.status === 'CANCELLED');

  // Summary accumulators
  let paidOrders = 0;
  let pendingOrders = 0;
  let overdueOrders = 0;
  const cancelledOrdersCount = cancelledOrders.length;
  const cancelledAmountBrl = roundMoney(
    cancelledOrders.reduce((sum, order) => roundMoney(sum + order.amountBrl), 0),
  );

  let paidCostumes = 0;
  let pendingCostumes = 0;

  let confirmedRevenueBrl = 0;
  let pendingRevenueBrl = 0;
  let totalDiscountBrl = 0;
  let couponsUsedCount = 0;

  // Payment method accumulators (active orders)
  const methodBuckets = new Map<PaymentMethod, AdminPaymentMethodBreakdownDto>();
  for (const method of VALID_METHODS) {
    methodBuckets.set(method, {
      method,
      label: METHOD_LABELS[method],
      orderCount: 0,
      costumeCount: 0,
      confirmedRevenueBrl: 0,
      expectedRevenueBrl: 0,
      totalRevenueBrl: 0,
      sharePercent: 0,
    });
  }

  // Status accumulators (includes CANCELLED so "Por Status do Pedido" reflects all statuses,
  // while cancelled orders remain separated from the active orders list and financial KPIs)
  const statusBuckets = new Map<PaymentStatus, AdminStatusBreakdownDto>();
  for (const status of VALID_STATUSES) {
    statusBuckets.set(status, {
      status,
      label: STATUS_LABELS[status],
      orderCount: 0,
      costumeCount: 0,
      amountBrl: 0,
      sharePercent: 0,
    });
  }

  const cancelledStatusBucket = statusBuckets.get('CANCELLED');
  if (cancelledStatusBucket) {
    cancelledStatusBucket.orderCount = cancelledOrdersCount;
    cancelledStatusBucket.costumeCount = cancelledOrders.reduce(
      (sum, order) => sum + order.totalQuantity,
      0,
    );
    cancelledStatusBucket.amountBrl = cancelledAmountBrl;
  }

  // Ala accumulators seeded from authoritative catalog + reconciled live stock (1:1 with public catalog)
  const stockSnapshot = computeReconciledStockSnapshot(rawOrders, stockItems);
  const alaBuckets = new Map<string, AdminAlaBreakdownDto>();
  for (const [alaId, entry] of Object.entries(COSTUME_CATALOG_PRICING) as Array<
    [CostumeAlaId, CostumePricingEntry]
  >) {
    const stock = stockSnapshot.byAla[alaId];
    alaBuckets.set(alaId, {
      alaId,
      code: entry.code,
      title: entry.title,
      unitPriceBrl: entry.priceBrl,
      isActive: entry.isActive !== false,
      paidUnits: 0,
      pendingUnits: 0,
      cancelledUnits: 0,
      confirmedRevenueBrl: 0,
      stockAvailable: stock?.stockAvailable ?? 0,
      stockReserved: stock?.stockReserved ?? 0,
      stockTotalRemaining: stock?.stockTotalRemaining ?? 0,
      stockBySize: stock ? { ...stock.availableBySize } : {},
      sizeBreakdown: {},
    });
  }

  for (const order of analyzableOrders) {
    const statusBucket = statusBuckets.get(order.status);
    if (statusBucket) {
      statusBucket.orderCount += 1;
      statusBucket.costumeCount += order.totalQuantity;
      statusBucket.amountBrl = roundMoney(statusBucket.amountBrl + order.amountBrl);
    }

    if (order.status === 'PAID') {
      paidOrders += 1;
      paidCostumes += order.totalQuantity;
      confirmedRevenueBrl = roundMoney(confirmedRevenueBrl + order.amountBrl);
    } else if (order.status === 'PENDING') {
      pendingOrders += 1;
      pendingCostumes += order.totalQuantity;
      pendingRevenueBrl = roundMoney(pendingRevenueBrl + order.amountBrl);
    } else if (order.status === 'OVERDUE') {
      overdueOrders += 1;
      pendingCostumes += order.totalQuantity;
      pendingRevenueBrl = roundMoney(pendingRevenueBrl + order.amountBrl);
    }

    totalDiscountBrl = roundMoney(totalDiscountBrl + order.discountBrl);
    if (order.couponCode || order.discountBrl > 0) {
      couponsUsedCount += 1;
    }

    const methodBucket = methodBuckets.get(order.method);
    if (methodBucket) {
      methodBucket.orderCount += 1;
      methodBucket.costumeCount += order.totalQuantity;
      if (order.status === 'PAID') {
        methodBucket.confirmedRevenueBrl = roundMoney(
          methodBucket.confirmedRevenueBrl + order.amountBrl,
        );
      } else {
        methodBucket.expectedRevenueBrl = roundMoney(
          methodBucket.expectedRevenueBrl + order.amountBrl,
        );
      }
      methodBucket.totalRevenueBrl = roundMoney(
        methodBucket.confirmedRevenueBrl + methodBucket.expectedRevenueBrl,
      );
    }

    // Proportional net item revenue ratio when a fixed coupon discount is applied
    const netRatio = order.subtotalBrl > 0 ? order.amountBrl / order.subtotalBrl : 1;

    for (const item of order.items) {
      let alaBucket = alaBuckets.get(item.alaId);
      if (!alaBucket) {
        alaBucket = {
          alaId: item.alaId,
          code: item.code,
          title: item.title,
          unitPriceBrl: item.unitPriceBrl,
          isActive: false,
          paidUnits: 0,
          pendingUnits: 0,
          cancelledUnits: 0,
          confirmedRevenueBrl: 0,
          stockAvailable: 0,
          stockReserved: 0,
          stockTotalRemaining: 0,
          stockBySize: {},
          sizeBreakdown: {},
        };
        alaBuckets.set(item.alaId, alaBucket);
      }

      const qty = Math.max(0, Number(item.quantity) || 0);
      const itemNetRevenue = roundMoney(item.subtotalBrl * netRatio);

      if (order.status === 'PAID') {
        alaBucket.paidUnits += qty;
        alaBucket.confirmedRevenueBrl = roundMoney(alaBucket.confirmedRevenueBrl + itemNetRevenue);
      } else if (order.status === 'PENDING' || order.status === 'OVERDUE') {
        alaBucket.pendingUnits += qty;
      }

      if (qty > 0) {
        alaBucket.sizeBreakdown[item.size] = (alaBucket.sizeBreakdown[item.size] ?? 0) + qty;
      }
    }
  }

  const activeOrders = paidOrders + pendingOrders + overdueOrders;
  const totalCostumesActive = paidCostumes + pendingCostumes;
  const activeRevenueTotal = roundMoney(confirmedRevenueBrl + pendingRevenueBrl);
  const averageTicketBrl = paidOrders > 0 ? roundMoney(confirmedRevenueBrl / paidOrders) : 0;
  const conversionPaidRate =
    analyzableOrders.length > 0 ? roundPercent((paidOrders / analyzableOrders.length) * 100) : 0;

  const byPaymentMethod = [...methodBuckets.values()].map((bucket) => ({
    ...bucket,
    sharePercent:
      activeRevenueTotal > 0
        ? roundPercent((bucket.totalRevenueBrl / activeRevenueTotal) * 100)
        : activeOrders > 0
          ? roundPercent((bucket.orderCount / activeOrders) * 100)
          : 0,
  }));

  const byStatus = [...statusBuckets.values()].map((bucket) => ({
    ...bucket,
    sharePercent:
      filteredOrders.length > 0
        ? roundPercent((bucket.orderCount / filteredOrders.length) * 100)
        : 0,
  }));

  const dailySales = buildDailySales(
    filterByPeriod(matchingOrders, filters, saleDateKey).filter(
      (order) => order.status !== 'CANCELLED',
    ),
  );

  return {
    generatedAt: new Date().toISOString(),
    storageMode: hasRedisConfig() ? 'redis' : 'local',
    dataComplete: complete,
    summary: {
      totalOrders: allOrders.length,
      filteredOrders: analyzableOrders.length,
      cancelledFilteredOrders: cancelledOrders.length,
      activeOrders,
      paidOrders,
      pendingOrders,
      overdueOrders,
      cancelledOrders: cancelledOrdersCount,
      totalCostumesActive,
      paidCostumes,
      pendingCostumes,
      confirmedRevenueBrl,
      pendingRevenueBrl,
      cancelledAmountBrl,
      totalDiscountBrl,
      couponsUsedCount,
      averageTicketBrl,
      conversionPaidRate,
    },
    byPaymentMethod,
    byStatus,
    byAla: [...alaBuckets.values()],
    dailySales,
    orders: analyzableOrders,
    cancelledOrders,
  };
}
