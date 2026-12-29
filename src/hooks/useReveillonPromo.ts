import { useCallback, useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  getEffectiveAlaPriceBrl,
  isAlaInReveillonPromo,
  isReveillonPromoActive,
  REVEILLON_PROMO_ALA_IDS,
  REVEILLON_PROMO_END_MS,
  REVEILLON_PROMO_PRICE_BRL,
  type CostumeAlaId,
} from '../../shared/costumeCatalog';
import type { AlaItem } from '../data/alas';

export interface ReveillonCountdown {
  readonly days: number;
  readonly hours: number;
  readonly minutes: number;
  readonly seconds: number;
}

export interface ReveillonPromoState {
  readonly isActive: boolean;
  readonly isStaticDisplay: boolean;
  readonly promoPriceBrl: number;
  readonly promoAlaIds: readonly string[];
  readonly remaining: ReveillonCountdown;
  readonly isAlaPromo: (alaId: string) => boolean;
  readonly getEffectivePrice: (ala: Pick<AlaItem, 'id' | 'priceBrl'>) => number;
}

function computeRemaining(nowMs: number): ReveillonCountdown {
  const diff = Math.max(0, REVEILLON_PROMO_END_MS - nowMs);
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds };
}

function useSeniorDatasetFlag(): boolean {
  const [isSenior, setIsSenior] = useState<boolean>(
    () => typeof document !== 'undefined' && document.documentElement.dataset.senior === 'true',
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const sync = () => setIsSenior(root.dataset.senior === 'true');
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['data-senior'] });
    return () => observer.disconnect();
  }, []);

  return isSenior;
}

/**
 * Tracks the Novo Império Réveillon promo window (until 31/12/2026 23:59:59 -03:00),
 * automatically transitioning back to regular prices at midnight without page reload.
 */
export function useReveillonPromo(): ReveillonPromoState {
  const prefersReducedMotion = useReducedMotion();
  const isSeniorMode = useSeniorDatasetFlag();
  const isStaticDisplay = Boolean(prefersReducedMotion || isSeniorMode);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const isActive = isReveillonPromoActive(nowMs);

  useEffect(() => {
    const current = Date.now();
    setNowMs(current);

    if (!isReveillonPromoActive(current)) {
      return;
    }

    // Schedule exact shutoff at midnight BRT (2027-01-01 00:00:00-03:00)
    const msUntilEnd = REVEILLON_PROMO_END_MS - current + 50;
    const endTimer =
      msUntilEnd > 0 && msUntilEnd < 2_147_483_647
        ? window.setTimeout(() => setNowMs(Date.now()), msUntilEnd)
        : undefined;

    // Avoid per-second ticking in Senior Mode or prefers-reduced-motion
    const tickMs = isStaticDisplay ? 60_000 : 1000;
    const intervalId = window.setInterval(() => {
      const tickNow = Date.now();
      setNowMs(tickNow);
      if (!isReveillonPromoActive(tickNow)) {
        window.clearInterval(intervalId);
      }
    }, tickMs);

    return () => {
      window.clearInterval(intervalId);
      if (endTimer !== undefined) {
        window.clearTimeout(endTimer);
      }
    };
  }, [isStaticDisplay]);

  const isAlaPromo = useCallback(
    (alaId: string) => isAlaInReveillonPromo(alaId, nowMs),
    [nowMs],
  );

  const getEffectivePrice = useCallback(
    (ala: Pick<AlaItem, 'id' | 'priceBrl'>): number => {
      if (isAlaInReveillonPromo(ala.id, nowMs)) {
        return getEffectiveAlaPriceBrl(ala.id as CostumeAlaId, nowMs);
      }
      return ala.priceBrl;
    },
    [nowMs],
  );

  return {
    isActive,
    isStaticDisplay,
    promoPriceBrl: REVEILLON_PROMO_PRICE_BRL,
    promoAlaIds: REVEILLON_PROMO_ALA_IDS,
    remaining: computeRemaining(nowMs),
    isAlaPromo,
    getEffectivePrice,
  };
}
