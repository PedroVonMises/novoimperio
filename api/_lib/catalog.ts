/**
 * Authoritative server-side costume catalog (<= R$ 200 per unit).
 * Client payloads NEVER control prices - the server resolves exact unit prices here.
 */

import type { PaymentStatus } from './gateways/types.js';

export interface ServerAlaCatalogItem {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly priceBrl: number;
}

export const SERVER_ALA_CATALOG: Record<string, ServerAlaCatalogItem> = {
  'grafite-do-morro': {
    id: 'grafite-do-morro',
    code: 'ALA 01',
    title: 'Grafite do Morro',
    priceBrl: 150,
  },
  'corte-imperiana-70': {
    id: 'corte-imperiana-70',
    code: 'ALA 02',
    title: 'Corte Imperiana 70 Anos',
    priceBrl: 200,
  },
  'baianas-guardias': {
    id: 'baianas-guardias',
    code: 'ALA 03',
    title: 'Baianas - Guardiãs da Arte',
    priceBrl: 120,
  },
};

export const VALID_SIZES = new Set(['P', 'M', 'G', 'GG', 'EXG']);
export const MAX_COSTUMES_PER_ORDER = 10;

export interface CartItemInput {
  alaId?: unknown;
  size?: unknown;
  quantity?: unknown;
  participantName?: unknown;
}

export interface ResolvedCartItem {
  alaId: string;
  code: string;
  title: string;
  size: string;
  quantity: number;
  unitPriceBrl: number;
  subtotalBrl: number;
  participantName?: string;
}

export interface ResolvedOrderCart {
  items: ResolvedCartItem[];
  totalQuantity: number;
  amountBrl: number;
}

export type CartResolutionResult =
  | { ok: true; cart: ResolvedOrderCart }
  | { ok: false; error: string };

function sanitizeParticipantName(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.replace(/[<>]/g, '').trim().slice(0, 80);
  return cleaned.length > 0 ? cleaned : undefined;
}

export function sanitizeReferralCode(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 32);
  return cleaned.length > 0 ? cleaned : undefined;
}

/**
 * Resolves either a multi-item group cart ({ items: [...] }) or a legacy single-item
 * payload ({ alaId, size, quantity }) into authoritative server-priced items.
 */
export function resolveCheckoutCart(body: {
  items?: unknown;
  alaId?: unknown;
  size?: unknown;
  quantity?: unknown;
}): CartResolutionResult {
  const rawEntries: CartItemInput[] = Array.isArray(body.items)
    ? (body.items as CartItemInput[])
    : [
        {
          alaId: body.alaId,
          size: body.size,
          quantity: body.quantity ?? 1,
        },
      ];

  if (rawEntries.length === 0) {
    return { ok: false, error: 'Selecione pelo menos uma fantasia para continuar.' };
  }

  const resolved: ResolvedCartItem[] = [];
  let totalQuantity = 0;
  let amountBrl = 0;

  for (let i = 0; i < rawEntries.length; i++) {
    const entry = rawEntries[i];
    if (!entry || typeof entry !== 'object') {
      return { ok: false, error: `Item ${i + 1} do carrinho invalido.` };
    }

    const alaId = typeof entry.alaId === 'string' ? entry.alaId.trim() : '';
    const ala = alaId ? SERVER_ALA_CATALOG[alaId] : undefined;
    if (!ala) {
      return { ok: false, error: 'Ala invalida ou nao encontrada.' };
    }

    const size =
      typeof entry.size === 'string' && VALID_SIZES.has(entry.size.trim())
        ? entry.size.trim()
        : null;
    if (!size) {
      return { ok: false, error: `Tamanho da fantasia invalido para ${ala.title}.` };
    }

    const quantity = entry.quantity === undefined ? 1 : Number(entry.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_COSTUMES_PER_ORDER) {
      return {
        ok: false,
        error: `Quantidade permitida por item: entre 1 e ${MAX_COSTUMES_PER_ORDER} fantasias.`,
      };
    }

    totalQuantity += quantity;
    if (totalQuantity > MAX_COSTUMES_PER_ORDER) {
      return {
        ok: false,
        error: `Limite maximo de ${MAX_COSTUMES_PER_ORDER} fantasias por pedido.`,
      };
    }

    const subtotalBrl = ala.priceBrl * quantity;
    amountBrl += subtotalBrl;

    resolved.push({
      alaId: ala.id,
      code: ala.code,
      title: ala.title,
      size,
      quantity,
      unitPriceBrl: ala.priceBrl,
      subtotalBrl,
      participantName: sanitizeParticipantName(entry.participantName),
    });
  }

  return {
    ok: true,
    cart: {
      items: resolved,
      totalQuantity,
      amountBrl,
    },
  };
}

export function formatOrderDescription(
  items: readonly ResolvedCartItem[],
  referralCode?: string,
): string {
  const itemParts = items.map((item) => {
    const who = item.participantName ? ` - ${item.participantName}` : '';
    return `${item.quantity}x ${item.code} ${item.title} (Tam. ${item.size}${who})`;
  });
  const base = itemParts.join(', ');
  const full = referralCode ? `${base} | Ref: ${referralCode}` : base;
  return full.length > 480 ? `${full.slice(0, 477)}...` : full;
}

export function buildOrderId(protocol: string, referralCode?: string): string {
  const base = `order_${Date.now()}_${protocol}`;
  if (!referralCode) return base;
  return `${base}_ref_${referralCode.slice(0, 20)}`;
}

export interface OrderRecord {
  orderId: string;
  protocol: string;
  provider: 'asaas' | 'infinitepay';
  providerChargeId: string;
  status: PaymentStatus;
  amountBrl: number;
  items: ResolvedCartItem[];
  referralCode?: string;
  description: string;
  paidAt?: string;
  updatedAt: string;
}

interface OrderStoreState {
  byOrderId: Map<string, OrderRecord>;
  byChargeId: Map<string, string>;
}

const STORE_KEY = '__niOrderStore2027';
const MAX_CACHED_ORDERS = 1000;

function getOrderStore(): OrderStoreState {
  const g = globalThis as Record<string, unknown>;
  if (!g[STORE_KEY]) {
    g[STORE_KEY] = {
      byOrderId: new Map<string, OrderRecord>(),
      byChargeId: new Map<string, string>(),
    } satisfies OrderStoreState;
  }
  return g[STORE_KEY] as OrderStoreState;
}

export function saveOrderRecord(record: OrderRecord): void {
  const store = getOrderStore();
  if (store.byOrderId.size >= MAX_CACHED_ORDERS) {
    const oldestKey = store.byOrderId.keys().next().value;
    if (oldestKey) {
      const oldest = store.byOrderId.get(oldestKey);
      store.byOrderId.delete(oldestKey);
      if (oldest?.providerChargeId) {
        store.byChargeId.delete(oldest.providerChargeId);
      }
    }
  }
  store.byOrderId.set(record.orderId, record);
  if (record.providerChargeId) {
    store.byChargeId.set(record.providerChargeId, record.orderId);
  }
}

export function getOrderRecord(id: string): OrderRecord | undefined {
  const store = getOrderStore();
  const direct = store.byOrderId.get(id);
  if (direct) return direct;
  const mappedOrderId = store.byChargeId.get(id);
  return mappedOrderId ? store.byOrderId.get(mappedOrderId) : undefined;
}

export function updateOrderStatus(
  ids: { orderId?: string; providerChargeId?: string },
  status: PaymentStatus,
  paidAt?: string,
): OrderRecord | undefined {
  const store = getOrderStore();
  const existing =
    (ids.orderId ? getOrderRecord(ids.orderId) : undefined) ??
    (ids.providerChargeId ? getOrderRecord(ids.providerChargeId) : undefined);

  const now = new Date().toISOString();
  if (existing) {
    const updated: OrderRecord = {
      ...existing,
      providerChargeId: ids.providerChargeId || existing.providerChargeId,
      status,
      paidAt: paidAt ?? existing.paidAt ?? (status === 'PAID' ? now : undefined),
      updatedAt: now,
    };
    saveOrderRecord(updated);
    return updated;
  }

  if (!ids.orderId && !ids.providerChargeId) {
    return undefined;
  }

  const orderId = ids.orderId || ids.providerChargeId!;
  const providerChargeId = ids.providerChargeId || orderId;
  const synthetic: OrderRecord = {
    orderId,
    protocol: orderId,
    provider: 'asaas',
    providerChargeId,
    status,
    amountBrl: 0,
    items: [],
    description: '',
    paidAt: paidAt ?? (status === 'PAID' ? now : undefined),
    updatedAt: now,
  };
  saveOrderRecord(synthetic);
  return synthetic;
}
