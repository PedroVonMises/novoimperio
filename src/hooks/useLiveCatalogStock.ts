import { useCallback, useEffect, useRef, useState } from 'react';
import { ALAS_2027, type AlaItem, type CostumeSize } from '../data/alas';

const PUBLIC_STOCK_ENDPOINT = '/api/catalog/stock';
const FOCUS_REFRESH_THROTTLE_MS = 30_000;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Defensively merges public stock payload onto static ALAS_2027 catalog.
 * Only accepts known alaIds/sizes and finite non-negative integers; malformed
 * entries silently fall back to the static catalog defaults.
 */
export function mergeLiveStockIntoAlas(
  baseAlas: readonly AlaItem[],
  payload: unknown,
): readonly AlaItem[] | null {
  if (!isPlainObject(payload) || !isPlainObject(payload.alas)) {
    return null;
  }

  const rawAlas = payload.alas;
  let hasAnyValidAla = false;

  const updated = baseAlas.map((ala) => {
    if (!Object.prototype.hasOwnProperty.call(rawAlas, ala.id)) {
      return ala;
    }

    const rawEntry = rawAlas[ala.id];
    if (!isPlainObject(rawEntry) || !isPlainObject(rawEntry.availableBySize)) {
      return ala;
    }

    const rawSizes = rawEntry.availableBySize;
    const nextStockBySize: Partial<Record<CostumeSize, number>> = { ...ala.stockBySize };
    let changed = false;

    for (const size of ala.availableSizes) {
      if (!Object.prototype.hasOwnProperty.call(rawSizes, size)) {
        continue;
      }
      const rawQty = rawSizes[size];
      if (typeof rawQty === 'number' && Number.isInteger(rawQty) && Number.isFinite(rawQty) && rawQty >= 0) {
        hasAnyValidAla = true;
        if (nextStockBySize[size] !== rawQty) {
          nextStockBySize[size] = rawQty;
          changed = true;
        }
      }
    }

    if (!changed) {
      return ala;
    }

    return {
      ...ala,
      stockBySize: nextStockBySize,
    };
  });

  return hasAnyValidAla ? updated : null;
}

export interface LiveCatalogStockState {
  alas: readonly AlaItem[];
  refreshStock: () => Promise<void>;
}

/**
 * Syncs public costume stock from the read-only GET /api/catalog/stock endpoint.
 * Falls back silently to ALAS_2027 when offline or during static previews.
 */
export function useLiveCatalogStock(): LiveCatalogStockState {
  const [alas, setAlas] = useState<readonly AlaItem[]>(ALAS_2027);
  const mountedRef = useRef(true);
  const abortRef = useRef<AbortController | null>(null);
  const lastFetchAtRef = useRef<number>(0);

  const fetchStock = useCallback(async () => {
    if (typeof fetch !== 'function') {
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    lastFetchAtRef.current = Date.now();

    try {
      const response = await fetch(PUBLIC_STOCK_ENDPOINT, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });

      if (!response.ok) {
        return;
      }

      const data: unknown = await response.json();
      if (!mountedRef.current || controller.signal.aborted) {
        return;
      }

      const merged = mergeLiveStockIntoAlas(ALAS_2027, data);
      if (merged) {
        setAlas(merged);
      }
    } catch {
      // Silent fallback to static catalog when offline, aborted, or endpoint unavailable
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void fetchStock();

    const handleFocus = () => {
      if (Date.now() - lastFetchAtRef.current >= FOCUS_REFRESH_THROTTLE_MS) {
        void fetchStock();
      }
    };

    window.addEventListener('focus', handleFocus);
    return () => {
      mountedRef.current = false;
      window.removeEventListener('focus', handleFocus);
      abortRef.current?.abort();
    };
  }, [fetchStock]);

  return {
    alas,
    refreshStock: fetchStock,
  };
}
