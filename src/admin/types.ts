export interface AdminSessionState {
  authenticated: boolean;
  operator: string;
  expiresAt: string;
}

export type AdminOrderStatus = 'PAID' | 'RESERVED' | 'PENDING' | 'OVERDUE' | 'CANCELLED';

export type AdminPaymentMethod = 'PIX' | 'CREDIT_CARD' | 'CASH';

export type AdminOrderProvider = 'asaas' | 'infinitepay' | 'quadra';

export type AdminOrdersSort = 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';

export interface AdminOrderItemDto {
  alaId: string;
  code: string;
  title: string;
  size: string;
  quantity: number;
  unitPriceBrl: number;
  subtotalBrl: number;
  participantName?: string;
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
  provider: AdminOrderProvider;
  providerChargeId: string;
  method: AdminPaymentMethod;
  status: AdminOrderStatus;
  amountBrl: number;
  subtotalBrl: number;
  discountBrl: number;
  couponCode?: string;
  totalQuantity: number;
  items: AdminOrderItemDto[];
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

export interface AdminPaymentBreakdownDto {
  method: AdminPaymentMethod;
  label: string;
  orderCount: number;
  costumeCount: number;
  confirmedRevenueBrl: number;
  expectedRevenueBrl: number;
  totalRevenueBrl: number;
  sharePercent: number;
}

export interface AdminStatusBreakdownDto {
  status: AdminOrderStatus;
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
  stockBySize?: Record<string, number>;
  sizeBreakdown: Record<string, number>;
}

export interface AdminDailySalesPointDto {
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
  byPaymentMethod: AdminPaymentBreakdownDto[];
  byStatus: AdminStatusBreakdownDto[];
  byAla: AdminAlaBreakdownDto[];
  dailySales: AdminDailySalesPointDto[];
  orders: AdminOrderDto[];
  cancelledOrders: AdminOrderDto[];
}

export interface AdminOrdersQuery {
  status?: string;
  method?: string;
  alaId?: string;
  search?: string;
  from?: string;
  to?: string;
  sort?: AdminOrdersSort;
}
