import {
  COSTUME_CATALOG_PRICING,
  type CostumeAlaId,
  type CostumePricingEntry,
} from '../../shared/costumeCatalog.js';
import { decryptCpfFromStorage, formatCpf, maskCpf } from './adminAuth.js';
import type { PaymentMethod, PaymentStatus } from './gateways/types.js';
import { getAllStock } from './inventoryStore.js';
import {
  listAllOrderRecords,
  type OrderRecord,
  type StoredCartItem,
} from './orderStore.js';
import { hasRedisConfig } from './redis.js';
import { computeReconciledStockSnapshot } from './stockSnapshot.js';

export type AdminOrdersSort = 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';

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
  provider: 'asaas' | 'infinitepay' | 'quadra';
  providerChargeId: string;
  method: PaymentMethod;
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
}

export interface AdminOrdersSummaryDto {
  totalOrders: number;
  filteredOrders: number;
  cancelledFilteredOrders: number;
  activeOrders: number;
  paidOrders: number;
  reservedOrders: number;
  pendingOrders: number;
  overdueOrders: number;
  cancelledOrders: number;
  totalCostumesActive: number;
  paidCostumes: number;
  reservedCostumes: number;
  pendingCostumes: number;
  confirmedRevenueBrl: number;
  reservedRevenueBrl: number;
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
  reservedUnits: number;
  pendingUnits: number;
  cancelledUnits: number;
  confirmedRevenueBrl: number;
  reservedRevenueBrl: number;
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
  reservedRevenueBrl: number;
  pendingRevenueBrl: number;
}

export interface AdminOrdersResponseDto {
  generatedAt: string;
  storageMode: 'redis' | 'local';
  summary: AdminOrdersSummaryDto;
  byPaymentMethod: AdminPaymentMethodBreakdownDto[];
  byStatus: AdminStatusBreakdownDto[];
  byAla: AdminAlaBreakdownDto[];
  dailySales: AdminDailySaleDto[];
  orders: AdminOrderDto[];
  cancelledOrders: AdminOrderDto[];
}

const VALID_METHODS: readonly PaymentMethod[] = ['PIX', 'CREDIT_CARD', 'CASH'];
const VALID_STATUSES: readonly PaymentStatus[] = [
  'PAID',
  'RESERVED',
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
  CASH: 'Dinheiro (na Quadra)',
};

const STATUS_LABELS: Record<PaymentStatus, string> = {
  PAID: 'Pago',
  RESERVED: 'Reservado (Quadra)',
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

function normalizeSearchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function toSaoPauloDateKey(isoTimestamp: string): string {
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

  return {
    orderId: record.orderId,
    protocol: record.protocol,
    provider: record.provider,
    providerChargeId: record.providerChargeId,
    method: record.method,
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
  };
}

function matchesSearch(order: AdminOrderDto, queryText: string, queryDigits: string): boolean {
  if (queryDigits.length >= 3) {
    if (order.buyer.cpf && order.buyer.cpf.includes(queryDigits)) return true;
    const whatsappDigits = order.buyer.whatsapp?.replace(/\D/g, '') ?? '';
    if (whatsappDigits && whatsappDigits.includes(queryDigits)) return true;
  }

  const haystackParts: string[] = [
    order.protocol,
    order.orderId,
    order.buyer.name,
    order.buyer.cpf,
    order.buyer.cpfFormatted,
    order.buyer.email ?? '',
    order.couponCode ?? '',
    order.referralCode ?? '',
    order.description,
  ];

  for (const item of order.items) {
    haystackParts.push(item.alaId, item.code, item.title, item.participantName ?? '');
  }

  const normalizedHaystack = normalizeSearchText(haystackParts.join(' '));
  return normalizedHaystack.includes(queryText);
}

function parseSort(raw: string | undefined): AdminOrdersSort {
  if (raw === 'oldest' || raw === 'amount_desc' || raw === 'amount_asc') {
    return raw;
  }
  return 'newest';
}

function sortOrders(orders: AdminOrderDto[], sort: AdminOrdersSort): AdminOrderDto[] {
  const copy = [...orders];
  copy.sort((a, b) => {
    const aMs = Number.isFinite(Date.parse(a.createdAt)) ? Date.parse(a.createdAt) : 0;
    const bMs = Number.isFinite(Date.parse(b.createdAt)) ? Date.parse(b.createdAt) : 0;

    if (sort === 'oldest') {
      return aMs !== bMs ? aMs - bMs : a.orderId.localeCompare(b.orderId);
    }
    if (sort === 'amount_desc') {
      if (b.amountBrl !== a.amountBrl) return b.amountBrl - a.amountBrl;
      return bMs !== aMs ? bMs - aMs : b.orderId.localeCompare(a.orderId);
    }
    if (sort === 'amount_asc') {
      if (a.amountBrl !== b.amountBrl) return a.amountBrl - b.amountBrl;
      return bMs !== aMs ? bMs - aMs : b.orderId.localeCompare(a.orderId);
    }
    return bMs !== aMs ? bMs - aMs : b.orderId.localeCompare(a.orderId);
  });
  return copy;
}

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

  const fromFilter =
    filters.from && ISO_DATE_RE.test(filters.from.trim()) ? filters.from.trim() : undefined;
  const toFilter =
    filters.to && ISO_DATE_RE.test(filters.to.trim()) ? filters.to.trim() : undefined;

  const searchRaw = filters.search?.trim() ?? '';
  const searchNormalized = searchRaw ? normalizeSearchText(searchRaw) : '';
  const searchDigits = searchRaw ? searchRaw.replace(/\D/g, '') : '';

  const filtered = orders.filter((order) => {
    if (statusFilter && order.status !== statusFilter) return false;
    if (methodFilter && order.method !== methodFilter) return false;
    if (alaIdFilter && !order.items.some((item) => item.alaId === alaIdFilter)) return false;

    if (fromFilter || toFilter) {
      const dateKey = toSaoPauloDateKey(order.createdAt);
      if (!dateKey) return false;
      if (fromFilter && dateKey < fromFilter) return false;
      if (toFilter && dateKey > toFilter) return false;
    }

    if (searchNormalized && !matchesSearch(order, searchNormalized, searchDigits)) {
      return false;
    }

    return true;
  });

  return sortOrders(filtered, parseSort(filters.sort));
}

export async function buildAdminOrdersReport(
  filters: AdminOrdersFilters = {},
): Promise<AdminOrdersResponseDto> {
  const [rawOrders, stockItems] = await Promise.all([listAllOrderRecords(), getAllStock()]);

  const allOrders = rawOrders.map(serializeOrderRecord);
  const filteredOrders = applyFilters(allOrders, filters);
  const analyzableOrders = filteredOrders.filter((order) => order.status !== 'CANCELLED');
  const cancelledOrders = filteredOrders.filter((order) => order.status === 'CANCELLED');

  // Summary accumulators
  let paidOrders = 0;
  let reservedOrders = 0;
  let pendingOrders = 0;
  let overdueOrders = 0;
  const cancelledOrdersCount = cancelledOrders.length;
  const cancelledAmountBrl = roundMoney(
    cancelledOrders.reduce((sum, order) => roundMoney(sum + order.amountBrl), 0),
  );

  let paidCostumes = 0;
  let reservedCostumes = 0;
  let pendingCostumes = 0;

  let confirmedRevenueBrl = 0;
  let reservedRevenueBrl = 0;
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
      reservedUnits: 0,
      pendingUnits: 0,
      cancelledUnits: 0,
      confirmedRevenueBrl: 0,
      reservedRevenueBrl: 0,
      stockAvailable: stock?.stockAvailable ?? 0,
      stockReserved: stock?.stockReserved ?? 0,
      stockTotalRemaining: stock?.stockTotalRemaining ?? 0,
      stockBySize: stock ? { ...stock.availableBySize } : {},
      sizeBreakdown: {},
    });
  }

  // Daily sales accumulators (America/Sao_Paulo, active orders)
  const dailyBuckets = new Map<string, AdminDailySaleDto>();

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
    } else if (order.status === 'RESERVED') {
      reservedOrders += 1;
      reservedCostumes += order.totalQuantity;
      reservedRevenueBrl = roundMoney(reservedRevenueBrl + order.amountBrl);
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

    const dateKey = toSaoPauloDateKey(order.createdAt);
    if (dateKey) {
      let day = dailyBuckets.get(dateKey);
      if (!day) {
        day = {
          date: dateKey,
          orderCount: 0,
          costumeCount: 0,
          confirmedRevenueBrl: 0,
          reservedRevenueBrl: 0,
          pendingRevenueBrl: 0,
        };
        dailyBuckets.set(dateKey, day);
      }
      day.orderCount += 1;
      day.costumeCount += order.totalQuantity;
      if (order.status === 'PAID') {
        day.confirmedRevenueBrl = roundMoney(day.confirmedRevenueBrl + order.amountBrl);
      } else if (order.status === 'RESERVED') {
        day.reservedRevenueBrl = roundMoney(day.reservedRevenueBrl + order.amountBrl);
      } else {
        day.pendingRevenueBrl = roundMoney(day.pendingRevenueBrl + order.amountBrl);
      }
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
          reservedUnits: 0,
          pendingUnits: 0,
          cancelledUnits: 0,
          confirmedRevenueBrl: 0,
          reservedRevenueBrl: 0,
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
      } else if (order.status === 'RESERVED') {
        alaBucket.reservedUnits += qty;
        alaBucket.reservedRevenueBrl = roundMoney(alaBucket.reservedRevenueBrl + itemNetRevenue);
      } else if (order.status === 'PENDING' || order.status === 'OVERDUE') {
        alaBucket.pendingUnits += qty;
      }

      if (qty > 0) {
        alaBucket.sizeBreakdown[item.size] = (alaBucket.sizeBreakdown[item.size] ?? 0) + qty;
      }
    }
  }

  const activeOrders = paidOrders + reservedOrders + pendingOrders + overdueOrders;
  const totalCostumesActive = paidCostumes + reservedCostumes + pendingCostumes;
  const activeRevenueTotal = roundMoney(
    confirmedRevenueBrl + reservedRevenueBrl + pendingRevenueBrl,
  );
  const averageTicketBrl = activeOrders > 0 ? roundMoney(activeRevenueTotal / activeOrders) : 0;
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

  const dailySales = [...dailyBuckets.values()].sort((a, b) => a.date.localeCompare(b.date));

  return {
    generatedAt: new Date().toISOString(),
    storageMode: hasRedisConfig() ? 'redis' : 'local',
    summary: {
      totalOrders: allOrders.length,
      filteredOrders: analyzableOrders.length,
      cancelledFilteredOrders: cancelledOrders.length,
      activeOrders,
      paidOrders,
      reservedOrders,
      pendingOrders,
      overdueOrders,
      cancelledOrders: cancelledOrdersCount,
      totalCostumesActive,
      paidCostumes,
      reservedCostumes,
      pendingCostumes,
      confirmedRevenueBrl,
      reservedRevenueBrl,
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
