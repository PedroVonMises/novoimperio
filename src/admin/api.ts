import type { QuadraVisit } from '../../shared/quadraVisit';
import type {
  AdminOrderDto,
  AdminOrdersQuery,
  AdminOrdersResponseDto,
  AdminSessionState,
} from './types';

interface ApiErrorPayload {
  error?: string;
  retryAfterSeconds?: number;
}

export class AdminApiError extends Error {
  readonly status: number;
  readonly retryAfterSeconds?: number;

  constructor(message: string, status: number, retryAfterSeconds?: number) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

function parseRetryAfter(response: Response, payload: ApiErrorPayload | null): number | undefined {
  if (typeof payload?.retryAfterSeconds === 'number' && Number.isFinite(payload.retryAfterSeconds)) {
    return Math.max(0, Math.ceil(payload.retryAfterSeconds));
  }
  const header = response.headers.get('Retry-After');
  if (!header) return undefined;
  const parsed = Number.parseInt(header, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

async function readJsonSafe<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function handleApiResponse<T>(response: Response, fallbackMessage: string): Promise<T> {
  const payload = await readJsonSafe<T & ApiErrorPayload>(response);
  if (!response.ok) {
    const message =
      typeof payload?.error === 'string' && payload.error.trim().length > 0
        ? payload.error
        : fallbackMessage;
    throw new AdminApiError(message, response.status, parseRetryAfter(response, payload));
  }
  if (!payload) {
    throw new AdminApiError(fallbackMessage, response.status);
  }
  return payload;
}

export async function checkAdminSession(): Promise<AdminSessionState> {
  const response = await fetch('/api/admin/auth', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
    },
  });

  if (response.status === 401) {
    return {
      authenticated: false,
      operator: '',
      expiresAt: '',
    };
  }

  return handleApiResponse<AdminSessionState>(
    response,
    'Não foi possível verificar a sessão administrativa.',
  );
}

export interface AdminLoginInput {
  accessKey: string;
  operator?: string;
}

export async function loginAdmin({
  accessKey,
  operator,
}: AdminLoginInput): Promise<AdminSessionState> {
  const body: { accessKey: string; operator?: string } = {
    accessKey,
  };
  const trimmedOperator = operator?.trim();
  if (trimmedOperator) {
    body.operator = trimmedOperator;
  }

  const response = await fetch('/api/admin/auth', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  return handleApiResponse<AdminSessionState>(
    response,
    'Não foi possível autenticar no painel administrativo.',
  );
}

export async function logoutAdmin(): Promise<void> {
  const response = await fetch('/api/admin/auth', {
    method: 'DELETE',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok && response.status !== 401) {
    await handleApiResponse<{ authenticated: boolean }>(
      response,
      'Não foi possível encerrar a sessão administrativa.',
    );
  }
}

export async function fetchAdminOrders(
  query: AdminOrdersQuery = {},
  signal?: AbortSignal,
): Promise<AdminOrdersResponseDto> {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  if (query.method) params.set('method', query.method);
  if (query.alaId) params.set('alaId', query.alaId);
  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.from) params.set('from', query.from);
  if (query.to) params.set('to', query.to);
  if (query.sort) params.set('sort', query.sort);

  const qs = params.toString();
  const url = qs ? `/api/admin/orders?${qs}` : '/api/admin/orders';

  const response = await fetch(url, {
    method: 'GET',
    signal,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
    },
  });

  return handleApiResponse<AdminOrdersResponseDto>(
    response,
    'Não foi possível carregar os pedidos de fantasias.',
  );
}

export type AdminAuditAction =
  | 'LOGIN'
  | 'ORDER_CANCELLED'
  | 'ORDER_DELIVERED'
  | 'DELIVERY_UNDONE'
  | 'STOCK_SETTLED'
  | 'STOCK_RESOLVED'
  | 'STOCK_ADJUSTED'
  | 'DISPUTE_RESOLVED';

export interface AdminAuditEntry {
  id: string;
  at: string;
  operator: string;
  action: AdminAuditAction;
  protocol?: string;
  detail?: string;
}

async function getOperation<T>(query: string): Promise<T> {
  const response = await fetch(`/api/admin/operations?${query}`, {
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  return handleApiResponse<T>(response, 'Não foi possível carregar os dados.');
}

export async function fetchAdminHistory(): Promise<AdminAuditEntry[]> {
  return (await getOperation<{ entries: AdminAuditEntry[] }>('view=history')).entries;
}

export interface AdminAlaStock {
  alaId: string;
  code: string;
  title: string;
  sizes: Array<{ size: string; available: number; held: number }>;
}

export async function fetchAdminStock(): Promise<AdminAlaStock[]> {
  return (await getOperation<{ alas: AdminAlaStock[] }>('view=stock')).alas;
}

export type AdminFunnelStep =
  | 'page_view'
  | 'ala_detail_view'
  | 'checkout_opened'
  | 'step_2'
  | 'step_3'
  | 'charge_created'
  | 'paid';

export interface AdminFunnel {
  windowDays: number;
  steps: Array<{ step: AdminFunnelStep; visits: number }>;
}

export const fetchAdminFunnel = (days: number): Promise<AdminFunnel> =>
  getOperation<AdminFunnel>(`view=funnel&days=${days}`);

export async function fetchAdminVisits(month: string): Promise<QuadraVisit[]> {
  return (await getOperation<{ visits: QuadraVisit[] }>(`view=visits&month=${month}`)).visits;
}

async function postOperation<T>(body: Record<string, unknown>): Promise<T> {
  const response = await fetch('/api/admin/operations', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  return handleApiResponse<T>(response, 'Não foi possível concluir a operação.');
}

export async function adjustAdminStock(adjustment: {
  alaId: string;
  size: string;
  delta: number;
  reason: string;
}): Promise<AdminAlaStock[]> {
  const { alas } = await postOperation<{ alas: AdminAlaStock[] }>({
    action: 'adjust_stock',
    ...adjustment,
  });
  return alas;
}

type OrderAction =
  | 'deliver'
  | 'deliver_disputed'
  | 'undo_delivery'
  | 'retry_stock'
  | 'resolve_stock'
  | 'resolve_dispute';

async function runOrderAction(action: OrderAction, orderId: string): Promise<AdminOrderDto> {
  const { order } = await postOperation<{ order: AdminOrderDto }>({ action, orderId });
  return order;
}

export const setOrderDelivered = (
  orderId: string,
  change: 'deliver' | 'deliver_disputed' | 'undo_delivery',
): Promise<AdminOrderDto> => runOrderAction(change, orderId);

export const resolveOrderDispute = (orderId: string): Promise<AdminOrderDto> =>
  runOrderAction('resolve_dispute', orderId);

export const retryOrderStock = (orderId: string): Promise<AdminOrderDto> =>
  runOrderAction('retry_stock', orderId);

export const resolveOrderStock = (orderId: string): Promise<AdminOrderDto> =>
  runOrderAction('resolve_stock', orderId);

export interface CancelAdminOrderResult {
  orderId: string;
  protocol: string;
  status: 'CANCELLED';
  alreadyCancelled: boolean;
  /** `unsupported`: o provedor não permite encerrar a cobrança pelo painel. */
  chargeOutcome: 'cancelled' | 'failed' | 'unsupported' | 'none';
  stockReturnFailed?: boolean;
  updatedAt: string;
}

/**
 * Cancels an unpaid order. The server persists status CANCELLED, removes it from the
 * analytical aggregates and releases the inventory reservation.
 */
export async function cancelAdminOrder(orderId: string): Promise<CancelAdminOrderResult> {
  const response = await fetch('/api/admin/cancel-order', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({ orderId }),
  });

  return handleApiResponse<CancelAdminOrderResult>(
    response,
    'Não foi possível cancelar o pedido.',
  );
}
