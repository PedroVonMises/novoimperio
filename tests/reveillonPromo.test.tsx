import '@testing-library/jest-dom/vitest';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  evaluateCouponDiscount,
  getEffectiveAlaPriceBrl,
  isAlaInReveillonPromo,
  isReveillonPromoActive,
  REVEILLON_PROMO_ALA_IDS,
  REVEILLON_PROMO_PRICE_BRL,
  type CostumeAlaId,
} from '../shared/costumeCatalog';
import { resolveCheckoutCart } from '../api/_lib/catalog.js';
import { ALAS_2027 } from '../src/data/alas';
import { AlasShowcaseSection } from '../src/components/sections/AlasShowcaseSection';
import { MotionProvider } from '../src/components/ui/MotionPrimitives';

const DURING_PROMO_MS = Date.parse('2026-12-30T15:00:00-03:00');
const LAST_SECOND_PROMO_MS = Date.parse('2026-12-31T23:59:59-03:00');
const AFTER_PROMO_MS = Date.parse('2027-01-01T00:00:00-03:00');
const BEFORE_PROMO_MS = Date.parse('2026-12-28T23:59:59-03:00');

const PROMO_CODES = ['ALA 04', 'ALA 06', 'ALA 07', 'ALA 10', 'ALA 12', 'ALA 13', 'ALA 18'];
const REGULAR_IDS: CostumeAlaId[] = [
  'migrantes-da-esperanca', // ALA 03
  'nos-do-morro', // ALA 14
  'sereneta-d-favela', // ALA 15
  'funk', // ALA 16
];

describe('Promoção de Réveillon Novo Império (até 31/12 23h59 BRT)', () => {
  beforeAll(() => {
    if (typeof window !== 'undefined' && !('IntersectionObserver' in window)) {
      class MockIntersectionObserver implements IntersectionObserver {
        readonly root = null;
        readonly rootMargin = '';
        readonly thresholds: ReadonlyArray<number> = [];
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords(): IntersectionObserverEntry[] {
          return [];
        }
      }
      vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
    }
  });

  afterEach(() => {
    vi.useRealTimers();
    delete document.documentElement.dataset.senior;
  });

  it('ativa exatamente entre 29/12 00:00 e 31/12 23:59:59 (-03:00) e desativa em 01/01 00:00', () => {
    expect(isReveillonPromoActive(BEFORE_PROMO_MS)).toBe(false);
    expect(isReveillonPromoActive(DURING_PROMO_MS)).toBe(true);
    expect(isReveillonPromoActive(LAST_SECOND_PROMO_MS)).toBe(true);
    expect(isReveillonPromoActive(AFTER_PROMO_MS)).toBe(false);
  });

  it('aplica R$ 100 apenas para as 7 alas (04, 06, 07, 10, 12, 13 e 18) e mantém R$ 200 nas demais', () => {
    expect(REVEILLON_PROMO_ALA_IDS).toHaveLength(7);

    const promoCodesResolved = REVEILLON_PROMO_ALA_IDS.map(
      (id) => ALAS_2027.find((ala) => ala.id === id)?.code,
    );
    expect(promoCodesResolved).toEqual(PROMO_CODES);

    for (const alaId of REVEILLON_PROMO_ALA_IDS) {
      expect(isAlaInReveillonPromo(alaId, DURING_PROMO_MS)).toBe(true);
      expect(getEffectiveAlaPriceBrl(alaId, DURING_PROMO_MS)).toBe(REVEILLON_PROMO_PRICE_BRL);
      expect(getEffectiveAlaPriceBrl(alaId, LAST_SECOND_PROMO_MS)).toBe(100);
      expect(getEffectiveAlaPriceBrl(alaId, AFTER_PROMO_MS)).toBe(200);
    }

    for (const alaId of REGULAR_IDS) {
      expect(isAlaInReveillonPromo(alaId, DURING_PROMO_MS)).toBe(false);
      expect(getEffectiveAlaPriceBrl(alaId, DURING_PROMO_MS)).toBe(200);
    }

    expect(isAlaInReveillonPromo('amigos-do-imperio', DURING_PROMO_MS)).toBe(false);
    expect(getEffectiveAlaPriceBrl('amigos-do-imperio', DURING_PROMO_MS)).toBe(180);
  });

  it('calcula corretamente carrinho misto no servidor e bloqueia acúmulo de cupom em alas promocionais', () => {
    // 1) Só ala promocional (Ala 04) + cupom -> bloqueado
    const promoWithCoupon = resolveCheckoutCart(
      { alaId: 'construindo-pontes', size: 'M', quantity: 1, couponCode: 'OBRIGADO25' },
      { nowMs: DURING_PROMO_MS },
    );
    expect(promoWithCoupon.ok).toBe(false);
    if (!promoWithCoupon.ok) {
      expect(promoWithCoupon.error).toMatch(/não acumulam com a Promoção de Réveillon/i);
    }

    // 2) Só ala promocional sem cupom -> R$ 100
    const promoOnly = resolveCheckoutCart(
      { alaId: 'construindo-pontes', size: 'M', quantity: 2 },
      { nowMs: DURING_PROMO_MS },
    );
    expect(promoOnly.ok).toBe(true);
    if (promoOnly.ok) {
      expect(promoOnly.cart.amountBrl).toBe(200);
      expect(promoOnly.cart.items[0].unitPriceBrl).toBe(100);
    }

    // 3) Carrinho misto (Ala 04 R$ 100 + Ala 03 R$ 200) com DESCONTO25 -> 25% só sobre Ala 03 (R$ 50)
    const mixed = resolveCheckoutCart(
      {
        items: [
          { alaId: 'construindo-pontes', size: 'M', quantity: 1 },
          { alaId: 'migrantes-da-esperanca', size: 'G', quantity: 1 },
        ],
        couponCode: 'DESCONTO25',
      },
      { nowMs: DURING_PROMO_MS },
    );
    expect(mixed.ok).toBe(true);
    if (mixed.ok) {
      expect(mixed.cart.subtotalBrl).toBe(300);
      expect(mixed.cart.discountBrl).toBe(50);
      expect(mixed.cart.amountBrl).toBe(250);
    }

    // 4) Após 01/01 00:00, Ala 04 volta a R$ 200 e aceita cupom normalmente
    const afterPromo = resolveCheckoutCart(
      { alaId: 'construindo-pontes', size: 'M', quantity: 1, couponCode: 'OBRIGADO25' },
      { nowMs: AFTER_PROMO_MS },
    );
    expect(afterPromo.ok).toBe(true);
    if (afterPromo.ok) {
      expect(afterPromo.cart.subtotalBrl).toBe(200);
      expect(afterPromo.cart.discountBrl).toBe(25);
      expect(afterPromo.cart.amountBrl).toBe(175);
    }

    // 5) evaluateCouponDiscount direto
    expect(
      evaluateCouponDiscount('DESCONTO25', [{ alaId: 'olodum', subtotalBrl: 100 }], DURING_PROMO_MS)
        .ok,
    ).toBe(false);
  });

  it('coloca as 7 alas promocionais no topo da vitrine por padrão durante o Réveillon e permite filtrar só as 7', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(DURING_PROMO_MS));

    const onReserve = vi.fn();
    render(
      <MotionProvider>
        <AlasShowcaseSection onInspectAla={vi.fn()} onReserveAla={onReserve} />
      </MotionProvider>,
    );

    // Banner ativo
    expect(screen.getByText(/PROMOÇÃO DE RÉVEILLON · VÁLIDA ATÉ 31\/12 ÀS 23H59/i)).toBeInTheDocument();

    // Ordem padrão: 7 promocionais no topo (04, 06, 07, 10, 12, 13, 18)
    const cards = Array.from(document.querySelectorAll('.ala-card'));
    expect(cards).toHaveLength(11);
    const firstSevenCodes = cards
      .slice(0, 7)
      .map((card) => within(card as HTMLElement).getByText(/^ALA \d+/).textContent?.slice(0, 6));
    expect(firstSevenCodes).toEqual(PROMO_CODES);

    // 7 selos promocionais renderizados
    expect(screen.getAllByText(/RÉVEILLON · 50% OFF/i)).toHaveLength(7);

    // Filtro rápido mostra apenas as 7 alas a R$ 100
    const filterBtn = screen.getByRole('button', { name: /Promoção Réveillon/i });
    fireEvent.click(filterBtn);
    expect(document.querySelectorAll('.ala-card')).toHaveLength(7);
  });

  it('oculta o banner e restaura valores regulares após 01/01/2027 00:00', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(AFTER_PROMO_MS));

    render(
      <MotionProvider>
        <AlasShowcaseSection onInspectAla={vi.fn()} onReserveAla={vi.fn()} />
      </MotionProvider>,
    );

    expect(screen.queryByText(/PROMOÇÃO DE RÉVEILLON · VÁLIDA ATÉ 31\/12 ÀS 23H59/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/RÉVEILLON · 50% OFF/i)).not.toBeInTheDocument();
  });
});
