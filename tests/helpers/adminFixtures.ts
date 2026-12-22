import { vi } from 'vitest';
import type { AdminOrderDto, AdminOrdersResponseDto } from '../../src/admin/types';

export function createSampleOrder(overrides: Partial<AdminOrderDto> = {}): AdminOrderDto {
  return {
    orderId: 'NI-2027-ORD-01',
    protocol: 'NI-2027-A1B2',
    provider: 'asaas',
    providerChargeId: 'pay_0001',
    method: 'PIX',
    status: 'PAID',
    amountBrl: 380,
    subtotalBrl: 400,
    discountBrl: 20,
    couponCode: 'IMPERIO20',
    totalQuantity: 2,
    items: [
      {
        alaId: 'migrantes-da-esperanca',
        code: 'ALA 03',
        title: 'Migrantes da Esperança',
        size: 'G',
        quantity: 2,
        unitPriceBrl: 200,
        subtotalBrl: 400,
        participantName: 'Mariana Costa',
      },
    ],
    buyer: {
      name: 'Maria Helena Santos',
      cpf: '52998224725',
      cpfFormatted: '529.982.247-25',
      cpfMasked: '***.***.247-25',
      whatsapp: '27998887766',
      email: 'maria@exemplo.com.br',
    },
    referralCode: 'CARATOIRA',
    description: '2x ALA 03 Migrantes da Esperança [G]',
    createdAt: '2026-12-14T15:30:00.000Z',
    updatedAt: '2026-12-14T15:35:00.000Z',
    paidAt: '2026-12-14T15:35:00.000Z',
    ...overrides,
  };
}

export function createSampleOrdersReport(): AdminOrdersResponseDto {
  const order1 = createSampleOrder();
  const order2 = createSampleOrder({
    orderId: 'NI-2027-ORD-02',
    createdAt: '2026-12-14T15:20:00.000Z',
    protocol: 'NI-2027-C3D4',
    provider: 'infinitepay',
    providerChargeId: 'inv_NI-2027-C3D4',
    method: 'CREDIT_CARD',
    status: 'PENDING',
    amountBrl: 200,
    subtotalBrl: 200,
    discountBrl: 0,
    couponCode: undefined,
    totalQuantity: 1,
    items: [
      {
        alaId: 'construindo-pontes',
        code: 'ALA 04',
        title: 'Construindo Pontes',
        size: 'M',
        quantity: 1,
        unitPriceBrl: 200,
        subtotalBrl: 200,
        participantName: 'Carlos Eduardo',
      },
    ],
    buyer: {
      name: 'Carlos Eduardo Lima',
      cpf: '11144477735',
      cpfFormatted: '111.444.777-35',
      cpfMasked: '***.***.777-35',
      whatsapp: '27991112222',
    },
    paidAt: undefined,
  });

  return {
    generatedAt: '2026-12-14T16:00:00.000Z',
    storageMode: 'redis',
    dataComplete: true,
    summary: {
      totalOrders: 2,
      filteredOrders: 2,
      cancelledFilteredOrders: 0,
      activeOrders: 2,
      paidOrders: 1,
      pendingOrders: 1,
      overdueOrders: 0,
      cancelledOrders: 0,
      totalCostumesActive: 3,
      paidCostumes: 2,
      pendingCostumes: 1,
      confirmedRevenueBrl: 380,
      pendingRevenueBrl: 200,
      cancelledAmountBrl: 0,
      totalDiscountBrl: 20,
      couponsUsedCount: 1,
      averageTicketBrl: 290,
      conversionPaidRate: 50,
    },
    byPaymentMethod: [
      {
        method: 'PIX',
        label: 'Pix',
        orderCount: 1,
        costumeCount: 2,
        confirmedRevenueBrl: 380,
        expectedRevenueBrl: 0,
        totalRevenueBrl: 380,
        sharePercent: 65.5,
      },
      {
        method: 'CREDIT_CARD',
        label: 'Cartão de Crédito',
        orderCount: 1,
        costumeCount: 1,
        confirmedRevenueBrl: 0,
        expectedRevenueBrl: 200,
        totalRevenueBrl: 200,
        sharePercent: 34.5,
      },
    ],
    byStatus: [
      { status: 'PAID', label: 'Pago', orderCount: 1, costumeCount: 2, amountBrl: 380, sharePercent: 50 },
      { status: 'PENDING', label: 'Pendente', orderCount: 1, costumeCount: 1, amountBrl: 200, sharePercent: 50 },
      { status: 'OVERDUE', label: 'Vencido', orderCount: 0, costumeCount: 0, amountBrl: 0, sharePercent: 0 },
      { status: 'CANCELLED', label: 'Cancelado', orderCount: 0, costumeCount: 0, amountBrl: 0, sharePercent: 0 },
    ],
    byAla: [
      {
        alaId: 'migrantes-da-esperanca',
        code: 'ALA 03',
        title: 'Migrantes da Esperança',
        unitPriceBrl: 200,
        isActive: true,
        paidUnits: 2,
        pendingUnits: 0,
        cancelledUnits: 0,
        confirmedRevenueBrl: 380,
        stockAvailable: 38,
        stockReserved: 0,
        stockTotalRemaining: 38,
        sizeBreakdown: { G: 2 },
      },
      {
        alaId: 'construindo-pontes',
        code: 'ALA 04',
        title: 'Construindo Pontes',
        unitPriceBrl: 200,
        isActive: true,
        paidUnits: 0,
        pendingUnits: 1,
        cancelledUnits: 0,
        confirmedRevenueBrl: 0,
        stockAvailable: 39,
        stockReserved: 1,
        stockTotalRemaining: 40,
        sizeBreakdown: { M: 1 },
      },
    ],
    dailySales: [
      {
        date: '2026-12-14',
        orderCount: 2,
        costumeCount: 3,
        confirmedRevenueBrl: 380,
        pendingRevenueBrl: 200,
      },
    ],
    orders: [order1, order2],
    cancelledOrders: [],
  };
}

export function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });
}

/** jsdom não tem estas APIs, usadas pelos gráficos e pelo tema do painel. */
export function stubBrowserApis(): void {
  class MockIntersectionObserver {
    observe = vi.fn();
    unobserve = vi.fn();
    disconnect = vi.fn();
    takeRecords = vi.fn(() => []);
  }
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  });
}

type Handler = (init: RequestInit | undefined, url: string) => Response | Promise<Response>;

/** Responde às rotas do painel com sessão aberta; `routes` acrescenta ou troca rotas por prefixo. */
export function mockAdminApi(routes: Record<string, Handler>): ReturnType<typeof vi.fn> {
  const all: Record<string, Handler> = {
    '/api/admin/auth': () =>
      jsonResponse({
        authenticated: true,
        operator: 'Diretoria',
        expiresAt: '2026-12-14T18:00:00.000Z',
      }),
    ...routes,
  };
  const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    const match = Object.keys(all).find((prefix) => url.startsWith(prefix));
    return match ? all[match](init, url) : jsonResponse({ error: 'Not found' }, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
