import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  CHRISTMAS_PROMO,
  getChristmasPromoPhase,
  type ChristmasPromoPhase,
} from '../../shared/costumeCatalog';
import type { AlaItem } from '../data/alas';

export interface ChristmasPromoState {
  phase: ChristmasPromoPhase;
  isActive: boolean;
  isVisible: boolean;
  promoPriceBrl: number;
  remainingMs: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function computeChristmasPromoState(nowMs: number = Date.now()): ChristmasPromoState {
  const phase = getChristmasPromoPhase(nowMs);
  const targetMs =
    phase === 'upcoming'
      ? CHRISTMAS_PROMO.startMs
      : phase === 'active'
        ? CHRISTMAS_PROMO.endMs
        : nowMs;
  const remainingMs = phase === 'ended' ? 0 : Math.max(0, targetMs - nowMs);
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    phase,
    isActive: phase === 'active',
    isVisible: phase !== 'ended',
    promoPriceBrl: CHRISTMAS_PROMO.promoPriceBrl,
    remainingMs,
    hours,
    minutes,
    seconds,
  };
}

export function applyChristmasPromoToAlas(
  alas: readonly AlaItem[],
  isPromoActive: boolean,
): readonly AlaItem[] {
  if (!isPromoActive) return alas;
  return alas.map((ala) => {
    const regularPriceBrl = ala.regularPriceBrl ?? ala.priceBrl;
    const effectivePriceBrl = Math.min(regularPriceBrl, CHRISTMAS_PROMO.promoPriceBrl);
    if (ala.priceBrl === effectivePriceBrl && ala.regularPriceBrl === regularPriceBrl) {
      return ala;
    }
    return {
      ...ala,
      regularPriceBrl,
      priceBrl: effectivePriceBrl,
    };
  });
}

function useIsSeniorMode(): boolean {
  const [isSenior, setIsSenior] = useState<boolean>(
    () => typeof document !== 'undefined' && document.documentElement.dataset.senior === 'true',
  );

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const root = document.documentElement;
    const sync = () => setIsSenior(root.dataset.senior === 'true');
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['data-senior'] });
    return () => observer.disconnect();
  }, []);

  return isSenior;
}

export function useChristmasPromo(): ChristmasPromoState {
  const prefersReducedMotion = useReducedMotion();
  const isSeniorMode = useIsSeniorMode();
  const calmUpdates = Boolean(prefersReducedMotion || isSeniorMode);
  const [state, setState] = useState<ChristmasPromoState>(() => computeChristmasPromoState());

  useEffect(() => {
    const sync = () => setState(computeChristmasPromoState());
    sync();

    if (state.phase === 'ended') return;

    const intervalMs = calmUpdates ? 30_000 : 1_000;
    const intervalId = window.setInterval(sync, intervalMs);

    // Ensure exact transition at start/end boundary even in calm/senior update mode.
    const nextBoundaryMs =
      state.phase === 'upcoming' ? CHRISTMAS_PROMO.startMs : CHRISTMAS_PROMO.endMs + 1;
    const msUntilBoundary = nextBoundaryMs - Date.now();
    let boundaryTimeoutId: number | undefined;
    if (msUntilBoundary > 0 && msUntilBoundary <= 24 * 60 * 60 * 1000) {
      boundaryTimeoutId = window.setTimeout(sync, msUntilBoundary + 50);
    }

    return () => {
      window.clearInterval(intervalId);
      if (boundaryTimeoutId !== undefined) {
        window.clearTimeout(boundaryTimeoutId);
      }
    };
  }, [calmUpdates, state.phase]);

  return state;
}
