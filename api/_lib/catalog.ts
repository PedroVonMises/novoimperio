/**
 * Authoritative server-side costume catalog (<= R$ 200 per unit).
 * Pricing is imported from the shared catalog module so frontend and server never drift;
 * client payloads NEVER control prices.
 */

import { randomBytes } from 'node:crypto';
import {
  ALL_COSTUME_SIZES,
  COSTUME_CATALOG_PRICING,
  MAX_COSTUMES_PER_ORDER,
  type CostumeSize,
} from '../../shared/costumeCatalog.js';
export {
  DurableStorageUnavailableError,
  getOrderRecord,
  saveOrderRecord,
  updateOrderStatus,
  type OrderRecord,
} from './orderStore.js';

export interface ServerAlaCatalogItem {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly priceBrl: number;
  readonly availableSizes: readonly CostumeSize[];
}

export const SERVER_ALA_CATALOG: Record<string, ServerAlaCatalogItem> = {
  ...COSTUME_CATALOG_PRICING,
};

export const VALID_SIZES = new Set<string>(ALL_COSTUME_SIZES);
export { MAX_COSTUMES_PER_ORDER };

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

const PROTOCOL_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Generates an unambiguous, high-entropy withdrawal protocol (32^8 = ~1.1T possibilities),
 * eliminating collisions from the previous 4-digit Math.random() scheme.
 */
export function generateProtocol(): string {
  const bytes = randomBytes(8);
  let suffix = '';
  for (let i = 0; i < 8; i++) {
    suffix += PROTOCOL_ALPHABET[bytes[i] & 31];
  }
  return `NI2027-${suffix}`;
}

/** Generates a per-order opaque bearer token required to poll GET /api/checkout/status. */
export function generateStatusToken(): string {
  return randomBytes(24).toString('base64url');
}

/** Validates a Brazilian CPF (11 digits, non-repeated, valid check digits). */
export function validateBrazilianCpf(rawCpf: string): boolean {
  const digits = rawCpf.replace(/\D/g, '');
  if (digits.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(digits)) return false;

  const calcDigit = (length: number): number => {
    let sum = 0;
    for (let i = 0; i < length; i++) {
      sum += Number(digits[i]) * (length + 1 - i);
    }
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };

  return calcDigit(9) === Number(digits[9]) && calcDigit(10) === Number(digits[10]);
}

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

  if (rawEntries.length > MAX_COSTUMES_PER_ORDER) {
    return {
      ok: false,
      error: `Limite maximo de ${MAX_COSTUMES_PER_ORDER} fantasias por pedido.`,
    };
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

    const rawSize = typeof entry.size === 'string' ? entry.size.trim() : '';
    const size =
      rawSize && (ala.availableSizes as readonly string[]).includes(rawSize)
        ? rawSize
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
