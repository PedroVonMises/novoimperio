export interface AdminSessionState {
  authenticated: boolean;
  operator: string;
  expiresAt: string;
}

export type AdminOrderStatus = 'PAID' | 'PENDING' | 'OVERDUE' | 'CANCELLED';

export type AdminPaymentMethod = 'PIX' | 'CREDIT_CARD';

export type AdminOrderProvider = 'asaas' | 'infinitepay';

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
  installments?: number;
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
  /** Pago sem baixa no estoque: faltou unidade ou a baixa falhou. */
  stockIssue?: 'SHORTAGE' | 'UNCONFIRMED';
  paidAfterCancel?: boolean;
  /** Cancelado aqui, mas a cobrança do provedor ainda pode ser paga. */
  chargeCancelPending?: boolean;
  stockReturnPending?: boolean;
  cancelReason?: 'SOLD_OUT';
  /** Contestação no cartão ou estorno parcial em aberto. O pedido continua pago. */
  paymentDispute?: {
    kind: 'CHARGEBACK_REQUESTED' | 'CHARGEBACK_DISPUTE' | 'PARTIAL_REFUND';
    refundedBrl?: number;
    since: string;
  };
  deliveredAt?: string;
  /** Nome informado no login; a chave é compartilhada. */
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
  pendingUnits: number;
  cancelledUnits: number;
  confirmedRevenueBrl: number;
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
  pendingRevenueBrl: number;
}

export interface AdminOrdersResponseDto {
  generatedAt: string;
  storageMode: 'redis' | 'local';
  /** false quando faltam pedidos no relatório. */
  dataComplete: boolean;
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
