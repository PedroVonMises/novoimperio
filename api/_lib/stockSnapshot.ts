/**
 * Pure, PII-free live stock reconciliation engine shared between:
 * - Public read-only endpoint GET /api/catalog/stock (strict allowlist DTO)
 * - Admin orders & inventory report (api/_lib/adminOrders.ts)
 *
 * Security boundary: reads ONLY order status (PAID) and item
 * (alaId, size, quantity) + InventoryItem (quantity, reserved). Never reads or
 * exposes buyer identity, CPF, statusToken, WhatsApp, email, or financials.
 */

import {
  COSTUME_CATALOG_PRICING,
  getAlaAvailableSizes,
  getAlaSizeStock,
  isPublicStorefrontAla,
  type CostumeAlaId,
} from '../../shared/costumeCatalog.js';
import { getAllStock, type InventoryItem } from './inventoryStore.js';
import { listAllOrderRecords, type OrderRecord } from './orderStore.js';

export type OrderStockInput = Pick<OrderRecord, 'status' | 'items' | 'stockResolvedAt'>;

export interface ReconciledAlaStock {
  alaId: CostumeAlaId;
  availableBySize: Record<string, number>;
  remainingBySize: Record<string, number>;
  stockAvailable: number;
  stockReserved: number;
  stockTotalRemaining: number;
}

export interface ReconciledStockSnapshot {
  updatedAt: string;
  byAla: Record<CostumeAlaId, ReconciledAlaStock>;
}

export interface PublicAlaStockDto {
  availableBySize: Record<string, number>;
  totalAvailable: number;
  soldOut: boolean;
}

export interface PublicCatalogStockResponseDto {
  updatedAt: string;
  alas: Record<string, PublicAlaStockDto>;
}

function toSafeNonNegativeInt(raw: unknown, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return fallback;
  }
  return Math.max(0, Math.floor(raw));
}

/**
 * Reconciles live catalog stock per ala/size from authoritative catalog quotas,
 * inventoryStore entries, and confirmed orders (PAID).
 *
 * catalogQty already includes the adjustments made in the admin panel.
 * Uses Math.min(invQty, catalogQty - confirmedSold) so legacy/drift orders are
 * reflected immediately without double-deducting when inventoryStore already decremented.
 */
export function computeReconciledStockSnapshot(
  orders: ReadonlyArray<OrderStockInput>,
  stockItems: ReadonlyArray<InventoryItem>,
  nowIso?: string,
): ReconciledStockSnapshot {
  const confirmedSoldByKey = new Map<string, number>();

  for (const order of orders) {
    // Resolvido pela diretoria fora do estoque: não ocupa unidade.
    if (order.status !== 'PAID' || order.stockResolvedAt) {
      continue;
    }
    if (!Array.isArray(order.items)) {
      continue;
    }
    for (const item of order.items) {
      if (!item || typeof item.alaId !== 'string' || typeof item.size !== 'string') {
        continue;
      }
      const qty = toSafeNonNegativeInt(item.quantity, 0);
      if (qty <= 0) {
        continue;
      }
      const key = `${item.alaId}:${item.size}`;
      confirmedSoldByKey.set(key, (confirmedSoldByKey.get(key) ?? 0) + qty);
    }
  }

  const storedByKey = new Map<string, InventoryItem>();
  for (const stockItem of stockItems) {
    if (!stockItem || typeof stockItem.alaId !== 'string' || typeof stockItem.size !== 'string') {
      continue;
    }
    storedByKey.set(`${stockItem.alaId}:${stockItem.size}`, stockItem);
  }

  const byAla = {} as Record<CostumeAlaId, ReconciledAlaStock>;

  for (const alaId of Object.keys(COSTUME_CATALOG_PRICING) as CostumeAlaId[]) {
    const availableBySize: Record<string, number> = {};
    const remainingBySize: Record<string, number> = {};
    let stockAvailable = 0;
    let stockReserved = 0;
    let stockTotalRemaining = 0;

    for (const size of getAlaAvailableSizes(alaId)) {
      const key = `${alaId}:${size}`;
      const stored = storedByKey.get(key);
      const catalogQty = getAlaSizeStock(alaId, size) + (stored?.adjusted ?? 0);
      const invQty = stored ? toSafeNonNegativeInt(stored.quantity, catalogQty) : catalogQty;
      const confirmedSold = confirmedSoldByKey.get(key) ?? 0;
      const orderBasedRemaining = Math.max(0, catalogQty - confirmedSold);
      const totalRemaining = Math.min(invQty, orderBasedRemaining);
      const rawReserved = stored ? toSafeNonNegativeInt(stored.reserved, 0) : 0;
      const reserved = Math.min(rawReserved, totalRemaining);
      const available = Math.max(0, totalRemaining - reserved);

      availableBySize[size] = available;
      remainingBySize[size] = totalRemaining;
      stockAvailable += available;
      stockReserved += reserved;
      stockTotalRemaining += totalRemaining;
    }

    byAla[alaId] = {
      alaId,
      availableBySize,
      remainingBySize,
      stockAvailable,
      stockReserved,
      stockTotalRemaining,
    };
  }

  return {
    updatedAt: nowIso ?? new Date().toISOString(),
    byAla,
  };
}

/**
 * Fetches current orders + inventory in parallel and computes the reconciled snapshot.
 */
export async function getReconciledStockSnapshot(): Promise<ReconciledStockSnapshot> {
  const [orders, stockItems] = await Promise.all([listAllOrderRecords(), getAllStock()]);
  return computeReconciledStockSnapshot(orders, stockItems);
}

/**
 * Strict OWASP API3:2023 allowlist projection for the public landing page.
 * Includes ONLY public storefront alas (excluding inactive and magic-link-only alas like amigos-do-imperio)
 * and ONLY { availableBySize, totalAvailable, soldOut } per ala.
 */
export function toPublicCatalogStockDto(
  snapshot: ReconciledStockSnapshot,
): PublicCatalogStockResponseDto {
  const alas: Record<string, PublicAlaStockDto> = {};

  for (const alaId of Object.keys(COSTUME_CATALOG_PRICING) as CostumeAlaId[]) {
    if (!isPublicStorefrontAla(alaId)) {
      continue;
    }

    const reconciled = snapshot.byAla[alaId];
    const availableBySize: Record<string, number> = {};
    let totalAvailable = 0;

    for (const size of getAlaAvailableSizes(alaId)) {
      const available = toSafeNonNegativeInt(reconciled?.availableBySize[size], 0);
      availableBySize[size] = available;
      totalAvailable += available;
    }

    alas[alaId] = {
      availableBySize,
      totalAvailable,
      soldOut: totalAvailable <= 0,
    };
  }

  return {
    updatedAt: snapshot.updatedAt,
    alas,
  };
}
