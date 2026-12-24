import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
  CHRISTMAS_PROMO,
  COSTUME_CATALOG_PRICING,
  getChristmasPromoPhase,
  getEffectiveCostumePriceBrl,
  isChristmasPromoActive,
  type CostumeAlaId,
} from '../shared/costumeCatalog';
import { resolveCheckoutCart } from '../api/_lib/catalog.js';
import {
  applyChristmasPromoToAlas,
  computeChristmasPromoState,
} from '../src/hooks/useChristmasPromo';
import { ChristmasPromoBanner } from '../src/components/ui/ChristmasPromoBanner';
import { AlasShowcaseSection } from '../src/components/sections/AlasShowcaseSection';
import { CostumeCheckoutModal } from '../src/components/flows/CostumeCheckoutModal';
import { ALAS_2027 } from '../src/data/alas';

beforeAll(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    vi.fn(() => ({ observe: () => {}, unobserve: () => {}, disconnect: () => {} })),
  );
  vi.stubGlobal(
    'ResizeObserver',
    vi.fn(() => ({ observe: () => {}, unobserve: () => {}, disconnect: () => {} })),
  );
});

afterEach(() => {
  vi.useRealTimers();
});

const BEFORE_PROMO_MS = Date.parse('2026-12-24T22:00:00-03:00');
const JUST_BEFORE_START_MS = Date.parse('2026-12-24T23:58:59-03:00');
const AT_START_MS = Date.parse('2026-12-24T23:59:00-03:00');
const MID_CHRISTMAS_MS = Date.parse('2026-12-25T12:00:00-03:00');
const AT_END_MS = Date.parse('2026-12-25T23:59:59-03:00');
const AFTER_PROMO_MS = Date.parse('2026-12-26T00:00:00-03:00');

describe('Christmas promo pricing window (shared/costumeCatalog.ts + api/_lib/catalog.ts)', () => {
  it('transitions phases accurately across 24/12 23:59 to 25/12 23:59:59 (-03:00)', () => {
    expect(getChristmasPromoPhase(BEFORE_PROMO_MS)).toBe('upcoming');
    expect(getChristmasPromoPhase(JUST_BEFORE_START_MS)).toBe('upcoming');
    expect(getChristmasPromoPhase(AT_START_MS)).toBe('active');
    expect(getChristmasPromoPhase(MID_CHRISTMAS_MS)).toBe('active');
    expect(getChristmasPromoPhase(AT_END_MS)).toBe('active');
    expect(getChristmasPromoPhase(AFTER_PROMO_MS)).toBe('ended');

    expect(isChristmasPromoActive(JUST_BEFORE_START_MS)).toBe(false);
    expect(isChristmasPromoActive(AT_START_MS)).toBe(true);
    expect(isChristmasPromoActive(AT_END_MS)).toBe(true);
    expect(isChristmasPromoActive(AFTER_PROMO_MS)).toBe(false);
  });

  it('sets every costume price to R$ 100 during the promotion and restores regular prices outside it', () => {
    const allIds = Object.keys(COSTUME_CATALOG_PRICING) as CostumeAlaId[];
    for (const alaId of allIds) {
      const basePrice = COSTUME_CATALOG_PRICING[alaId].priceBrl;
      expect(getEffectiveCostumePriceBrl(alaId, BEFORE_PROMO_MS)).toBe(basePrice);
      expect(getEffectiveCostumePriceBrl(alaId, AT_START_MS)).toBe(100);
      expect(getEffectiveCostumePriceBrl(alaId, MID_CHRISTMAS_MS)).toBe(100);
      expect(getEffectiveCostumePriceBrl(alaId, AT_END_MS)).toBe(100);
      expect(getEffectiveCostumePriceBrl(alaId, AFTER_PROMO_MS)).toBe(basePrice);
    }
  });

  it('authoritatively charges R$ 100 per costume on the server during the promo and supports coupons', () => {
    const activeCart = resolveCheckoutCart(
      {
        items: [
          { alaId: 'olodum', size: 'M', quantity: 2, unitPriceBrl: 1 } as Record<string, unknown>,
          { alaId: 'migrantes-da-esperanca', size: 'G', quantity: 1 },
        ],
      },
      { nowMs: MID_CHRISTMAS_MS },
    );
    expect(activeCart.ok).toBe(true);
    if (!activeCart.ok) return;
    expect(activeCart.cart.totalQuantity).toBe(3);
    expect(activeCart.cart.subtotalBrl).toBe(300);
    expect(activeCart.cart.amountBrl).toBe(300);
    expect(activeCart.cart.items[0].unitPriceBrl).toBe(100);
    expect(activeCart.cart.items[1].unitPriceBrl).toBe(100);

    // Coupon DESCONTO25 during promo: 25% off R$ 100 = R$ 25 -> R$ 75
    const couponCart = resolveCheckoutCart(
      { alaId: 'olodum', size: 'M', quantity: 1, couponCode: 'DESCONTO25' },
      { nowMs: MID_CHRISTMAS_MS },
    );
    expect(couponCart.ok).toBe(true);
    if (!couponCart.ok) return;
    expect(couponCart.cart.subtotalBrl).toBe(100);
    expect(couponCart.cart.discountBrl).toBe(25);
    expect(couponCart.cart.amountBrl).toBe(75);

    // After promo ends, server reverts automatically to R$ 200
    const postPromoCart = resolveCheckoutCart(
      { alaId: 'olodum', size: 'M', quantity: 1 },
      { nowMs: AFTER_PROMO_MS },
    );
    expect(postPromoCart.ok).toBe(true);
    if (!postPromoCart.ok) return;
    expect(postPromoCart.cart.amountBrl).toBe(200);
  });
});

describe('ChristmasPromoBanner and storefront integration', () => {
  it('computes countdown hours, minutes, and seconds until promo ends', () => {
    const state = computeChristmasPromoState(MID_CHRISTMAS_MS);
    expect(state.phase).toBe('active');
    expect(state.isActive).toBe(true);
    expect(state.isVisible).toBe(true);
    expect(state.promoPriceBrl).toBe(CHRISTMAS_PROMO.promoPriceBrl);
    expect(state.hours).toBe(11);
    expect(state.minutes).toBe(59);
    expect(state.seconds).toBe(59);
  });

  it('hides banner completely after the promotion ends', () => {
    const ended = computeChristmasPromoState(AFTER_PROMO_MS);
    expect(ended.isVisible).toBe(false);
    const { container } = render(<ChristmasPromoBanner promo={ended} variant="section" />);
    expect(container.firstChild).toBeNull();
  });

  it('shows active temporary promo banner, countdown, and R$ 100 prices on Ala cards during Christmas', () => {
    vi.useFakeTimers();
    vi.setSystemTime(MID_CHRISTMAS_MS);

    render(<AlasShowcaseSection onInspectAla={() => {}} onReserveAla={() => {}} />);

    expect(screen.getByRole('region', { name: /Aviso de Promoção Especial de Natal/i })).toBeInTheDocument();
    expect(screen.getByText(/O desconto termina em/i)).toBeInTheDocument();
    expect(screen.getByText(/Oferta especial por tempo limitado até 25\/12 às 23h59/i)).toBeInTheDocument();
    expect(screen.getAllByText(/R\$\s*100,00/).length).toBeGreaterThanOrEqual(ALAS_2027.length);
    expect(screen.getAllByText(/R\$\s*200,00/).length).toBeGreaterThanOrEqual(ALAS_2027.length);

    // Advance 5 seconds and verify countdown updates
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.getByText('54')).toBeInTheDocument();
  });

  it('automatically transitions from upcoming to active at 23:59:00', () => {
    vi.useFakeTimers();
    vi.setSystemTime(JUST_BEFORE_START_MS);

    render(<AlasShowcaseSection onInspectAla={() => {}} onReserveAla={() => {}} />);
    expect(screen.getByText(/A promoção começa em/i)).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(screen.getByText(/O desconto termina em/i)).toBeInTheDocument();
    expect(screen.getAllByText(/R\$\s*100,00/).length).toBeGreaterThanOrEqual(ALAS_2027.length);
  });

  it('displays R$ 100 total and active Christmas notice inside CostumeCheckoutModal during promo', () => {
    vi.useFakeTimers();
    vi.setSystemTime(MID_CHRISTMAS_MS);

    const promoState = computeChristmasPromoState(MID_CHRISTMAS_MS);
    const promoAlas = applyChristmasPromoToAlas(ALAS_2027, true);

    render(
      <CostumeCheckoutModal
        isOpen
        alas={promoAlas}
        christmasPromo={promoState}
        initialAlaId="olodum"
        onClose={() => {}}
      />,
    );

    expect(screen.getByText(/Especial de Natal ativo/i)).toBeInTheDocument();
    expect(screen.getByText(/Total a pagar \(1 fantasia\): R\$\s*100,00/i)).toBeInTheDocument();
  });
});
