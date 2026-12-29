import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  formatOrderDescription,
  generateProtocol,
  generateStatusToken,
  resolveCheckoutCart,
  sanitizeReferralCode,
  SERVER_ALA_CATALOG,
  validateBrazilianCpf,
} from '../api/_lib/catalog.js';
import { buildAsaasChargePayload } from '../api/_lib/gateways/asaas.js';
import {
  evaluateCouponDiscount,
  isAlaActive,
  isMagicLinkAla,
  isNumberedAla,
  isPublicStorefrontAla,
} from '../shared/costumeCatalog';
import { ALAS_2027, ALL_ALAS_2027 } from '../src/data/alas';

describe('shared catalog & cart resolution', () => {
  afterEach(() => vi.useRealTimers());

  it.each(['2026-12-25T12:00:00-03:00', '2026-12-26T12:00:00-03:00'])(
    'toda ala numerada custa R$ 200 no servidor em %s',
    (now) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(now));
      const numbered = ALAS_2027.filter((ala) => isNumberedAla(ala.id));
      expect(numbered).toHaveLength(11);
      for (const ala of numbered) {
        const result = resolveCheckoutCart({ alaId: ala.id, size: 'M', quantity: 1 });
        expect(result.ok && result.cart.amountBrl, ala.id).toBe(200);
      }
    },
  );

  it('keeps frontend ALAS_2027 prices strictly in sync with SERVER_ALA_CATALOG', () => {
    for (const ala of ALAS_2027) {
      const serverEntry = SERVER_ALA_CATALOG[ala.id];
      expect(serverEntry).toBeDefined();
      expect(serverEntry.priceBrl).toBe(ala.priceBrl);
      expect(serverEntry.code).toBe(ala.code);
      expect(serverEntry.title).toBe(ala.title);
    }
  });

  it('resolves multi-item cart using server prices and ignores client-supplied prices', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-05T12:00:00-03:00'));
    const res = resolveCheckoutCart({
      items: [
        {
          alaId: 'olodum',
          size: 'M',
          quantity: 1,
          participantName: '  Maria <script> ',
          unitPriceBrl: 1, // hostile client price must be ignored
        } as Record<string, unknown>,
        {
          alaId: 'olodum',
          size: 'GG',
          quantity: 2,
          participantName: 'João',
        },
      ],
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.cart.totalQuantity).toBe(3);
    expect(res.cart.amountBrl).toBe(200 + 200 * 2);
    expect(res.cart.items[0].participantName).toBe('Maria script');
  });

  it('rejects invalid ala, invalid size, and orders above 10 costumes', () => {
    expect(resolveCheckoutCart({ alaId: 'inexistente', size: 'M' }).ok).toBe(false);
    expect(resolveCheckoutCart({ alaId: 'olodum', size: 'XXXL' }).ok).toBe(false);
    expect(resolveCheckoutCart({ alaId: 'olodum', size: 'M', quantity: 11 }).ok).toBe(
      false,
    );
    expect(
      resolveCheckoutCart({
        items: Array.from({ length: 11 }, () => ({ alaId: 'olodum', size: 'M' })),
      }).ok,
    ).toBe(false);
  });

  it('validates Brazilian CPF check digits and rejects repeated sequences', () => {
    expect(validateBrazilianCpf('52998224725')).toBe(true);
    expect(validateBrazilianCpf('529.982.247-25')).toBe(true);
    expect(validateBrazilianCpf('11111111111')).toBe(false);
    expect(validateBrazilianCpf('00000000000')).toBe(false);
    expect(validateBrazilianCpf('52998224726')).toBe(false);
    expect(validateBrazilianCpf('12345')).toBe(false);
  });

  it('generates high-entropy protocols and status tokens', () => {
    const protocols = new Set(Array.from({ length: 50 }, () => generateProtocol()));
    expect(protocols.size).toBe(50);
    for (const p of protocols) {
      expect(p).toMatch(/^NI2027-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{8}$/);
    }
    const token = generateStatusToken();
    expect(token.length).toBeGreaterThanOrEqual(32);
  });

  it('sanitizes referral codes and formats order descriptions', () => {
    expect(sanitizeReferralCode('  lider_01!@# ')).toBe('lider_01');
    const cart = resolveCheckoutCart({
      items: [{ alaId: 'olodum', size: 'G', quantity: 1, participantName: 'Dona Rosa' }],
    });
    expect(cart.ok).toBe(true);
    if (!cart.ok) return;
    expect(formatOrderDescription(cart.cart.items, 'lider_01')).toContain('Dona Rosa');
    expect(formatOrderDescription(cart.cart.items, 'lider_01')).toContain('Ref: lider_01');
  });

  it('builds Asaas installment payload with totalValue only (no value/installmentValue)', () => {
    const single = buildAsaasChargePayload('cus_1', {
      orderId: 'order_1',
      protocol: 'NI2027-ABCDEFGH',
      description: '1x ALA 01',
      amountBrl: 150,
      method: 'CREDIT_CARD',
      installments: 1,
      buyer: { name: 'Teste', cpf: '52998224725', whatsapp: '27999998888' },
    });
    expect(single.value).toBe(150);
    expect(single.totalValue).toBeUndefined();
    expect(single.installmentCount).toBeUndefined();

    const multi = buildAsaasChargePayload('cus_1', {
      orderId: 'order_2',
      protocol: 'NI2027-ABCDEFGH',
      description: '1x ALA 02',
      amountBrl: 200,
      method: 'CREDIT_CARD',
      installments: 3,
      buyer: { name: 'Teste', cpf: '52998224725', whatsapp: '27999998888' },
    });
    expect(multi.installmentCount).toBe(3);
    expect(multi.totalValue).toBe(200);
    expect(multi.value).toBeUndefined();
    expect(multi.installmentValue).toBeUndefined();
  });

  it('keeps Amigos do Império hidden from ALAS_2027 storefront and paused even with magic link', () => {
    expect(ALAS_2027).toHaveLength(11);
    expect(ALAS_2027.find((item) => item.id === 'amigos-do-imperio')).toBeUndefined();
    expect(isAlaActive('amigos-do-imperio')).toBe(false);
    expect(isMagicLinkAla('amigos-do-imperio')).toBe(true);
    expect(isPublicStorefrontAla('amigos-do-imperio')).toBe(false);
    expect(isAlaActive('olodum')).toBe(true);
    expect(isMagicLinkAla('olodum')).toBe(false);
    expect(isPublicStorefrontAla('olodum')).toBe(true);

    const ala = ALL_ALAS_2027.find((item) => item.id === 'amigos-do-imperio');
    expect(ala).toBeDefined();
    expect(ala?.isActive).toBe(false);
    expect(ala?.accessMode).toBe('magic_link');
    expect(ala?.priceBrl).toBe(180);
    expect(ala?.isPlaceholderPrice).toBe(false);
    expect(ala?.gallery?.map((g) => g.src)).toEqual([
      '/assets/cinema/alaamigosilustra-v2.webp',
      '/assets/cinema/alaamigosfrente-v2.webp',
      '/assets/cinema/alaamigosverso-v2.webp',
    ]);

    const blocked = resolveCheckoutCart({
      alaId: 'amigos-do-imperio',
      size: 'G',
      quantity: 2,
    });
    expect(blocked.ok).toBe(false);
    if (blocked.ok) return;
    expect(blocked.error).toMatch(/temporariamente indisponível/i);

    const blockedWithMagic = resolveCheckoutCart(
      {
        alaId: 'amigos-do-imperio',
        size: 'G',
        quantity: 2,
      },
      { allowMagicLink: true },
    );
    expect(blockedWithMagic.ok).toBe(false);
    if (blockedWithMagic.ok) return;
    expect(blockedWithMagic.error).toMatch(/temporariamente indisponível/i);
  });

  it('preserves PP and P sizes metadata on Amigos do Império while blocking checkout and excluding them from public numbered alas', () => {
    const amigos = ALL_ALAS_2027.find((item) => item.id === 'amigos-do-imperio');
    expect(amigos?.availableSizes).toEqual(['PP', 'P', 'M', 'G', 'GG', 'EXG']);
    expect(amigos?.stockBySize).toMatchObject({ PP: 25, P: 25, M: 25, G: 25, GG: 25, EXG: 25 });
    const amigosTotal = amigos!.availableSizes.reduce(
      (sum, size) => sum + (amigos!.stockBySize[size] ?? 0),
      0,
    );
    expect(amigosTotal).toBe(150);

    // Blocked without magic link authorization
    expect(resolveCheckoutCart({ alaId: 'amigos-do-imperio', size: 'PP', quantity: 1 }).ok).toBe(
      false,
    );
    expect(resolveCheckoutCart({ alaId: 'amigos-do-imperio', size: 'P', quantity: 1 }).ok).toBe(
      false,
    );

    // Also blocked even with magic link authorization while paused
    expect(
      resolveCheckoutCart(
        { alaId: 'amigos-do-imperio', size: 'PP', quantity: 1 },
        { allowMagicLink: true },
      ).ok,
    ).toBe(false);

    expect(
      resolveCheckoutCart(
        { alaId: 'amigos-do-imperio', size: 'P', quantity: 2 },
        { allowMagicLink: true },
      ).ok,
    ).toBe(false);

    // Coupon OBRIGADO25 remains blocked on Amigos do Império
    const amigosCoupon = resolveCheckoutCart(
      { alaId: 'amigos-do-imperio', size: 'M', quantity: 1, couponCode: 'OBRIGADO25' },
      { allowMagicLink: true },
    );
    expect(amigosCoupon.ok).toBe(false);

    for (const ala of ALAS_2027) {
      expect(ala.availableSizes).toEqual(['M', 'G', 'GG', 'EXG']);
      expect(ala.stockBySize.PP).toBeUndefined();
      expect(ala.stockBySize.P).toBeUndefined();
    }

    expect(resolveCheckoutCart({ alaId: 'olodum', size: 'PP', quantity: 1 }).ok).toBe(false);
    expect(resolveCheckoutCart({ alaId: 'olodum', size: 'P', quantity: 1 }).ok).toBe(false);
  });

  it('identifies all 11 numbered alas and excludes Amigos do Império from numbered alas', () => {
    expect(ALAS_2027).toHaveLength(11);
    for (const ala of ALAS_2027) {
      expect(isNumberedAla(ala.id)).toBe(true);
    }
    expect(isNumberedAla('amigos-do-imperio')).toBe(false);
    expect(isNumberedAla('inexistente')).toBe(false);
  });

  it('applies OBRIGADO25 fixed R$ 25 discount on numbered alas and blocks Amigos do Império', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-05T12:00:00-03:00'));
    // 1) Single numbered ala with lowercase/spaces input
    const single = resolveCheckoutCart({
      alaId: 'olodum',
      size: 'M',
      quantity: 1,
      couponCode: '  obrigado25  ',
    });
    expect(single.ok).toBe(true);
    if (!single.ok) return;
    expect(single.cart.subtotalBrl).toBe(200);
    expect(single.cart.discountBrl).toBe(25);
    expect(single.cart.amountBrl).toBe(175);
    expect(single.cart.couponCode).toBe('OBRIGADO25');
    expect(formatOrderDescription(single.cart.items, undefined, single.cart.couponCode)).toContain(
      'Cupom: OBRIGADO25',
    );

    // 2) Multiple numbered alas -> fixed R$ 25 per order
    const multi = resolveCheckoutCart({
      items: [
        { alaId: 'olodum', size: 'M', quantity: 1 },
        { alaId: 'migrantes-da-esperanca', size: 'G', quantity: 1 },
      ],
      couponCode: 'OBRIGADO25',
    });
    expect(multi.ok).toBe(true);
    if (!multi.ok) return;
    expect(multi.cart.subtotalBrl).toBe(400);
    expect(multi.cart.discountBrl).toBe(25);
    expect(multi.cart.amountBrl).toBe(375);

    // 3) Coupon rule itself still blocks Amigos do Império alone and allows mixed carts
    const amigosOnlyEval = evaluateCouponDiscount('OBRIGADO25', [{ alaId: 'amigos-do-imperio' }]);
    expect(amigosOnlyEval.ok).toBe(false);
    if (!amigosOnlyEval.ok) {
      expect(amigosOnlyEval.error).toMatch(/Amigos do Império/i);
    }
    const mixedEval = evaluateCouponDiscount('OBRIGADO25', [
      { alaId: 'olodum', subtotalBrl: 200 },
      { alaId: 'amigos-do-imperio', subtotalBrl: 180 },
    ]);
    expect(mixedEval).toEqual({ ok: true, couponCode: 'OBRIGADO25', discountBrl: 25 });

    // 4) Invalid coupons and prototype keys -> rejected
    expect(evaluateCouponDiscount('CUPOMFAKE', [{ alaId: 'olodum' }]).ok).toBe(false);
    expect(evaluateCouponDiscount('constructor', [{ alaId: 'olodum' }]).ok).toBe(false);
    expect(evaluateCouponDiscount('toString', [{ alaId: 'olodum' }]).ok).toBe(false);
  });

  it('applies DESCONTO25 (25% off order) on numbered alas, blocks Amigos do Império, and removes DESCONTO50', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2027-01-05T12:00:00-03:00'));
    // 0) Old coupon DESCONTO50 no longer exists
    const oldCoupon = resolveCheckoutCart({
      alaId: 'olodum',
      size: 'M',
      quantity: 1,
      couponCode: 'DESCONTO50',
    });
    expect(oldCoupon.ok).toBe(false);
    if (!oldCoupon.ok) {
      expect(oldCoupon.error).toMatch(/inválido ou não encontrado/i);
    }

    // 1) Single numbered ala with lowercase/spaces -> 25% of R$ 200 = R$ 50 -> R$ 150
    const single = resolveCheckoutCart({
      alaId: 'olodum',
      size: 'M',
      quantity: 1,
      couponCode: '  desconto25  ',
    });
    expect(single.ok).toBe(true);
    if (!single.ok) return;
    expect(single.cart.subtotalBrl).toBe(200);
    expect(single.cart.discountBrl).toBe(50);
    expect(single.cart.amountBrl).toBe(150);
    expect(single.cart.couponCode).toBe('DESCONTO25');
    expect(formatOrderDescription(single.cart.items, undefined, single.cart.couponCode)).toContain(
      'Cupom: DESCONTO25',
    );

    // 2) Two numbered alas -> 25% of R$ 400 = R$ 100 -> R$ 300
    const twoNumbered = resolveCheckoutCart({
      items: [
        { alaId: 'olodum', size: 'M', quantity: 1 },
        { alaId: 'migrantes-da-esperanca', size: 'G', quantity: 1 },
      ],
      couponCode: 'DESCONTO25',
    });
    expect(twoNumbered.ok).toBe(true);
    if (!twoNumbered.ok) return;
    expect(twoNumbered.cart.subtotalBrl).toBe(400);
    expect(twoNumbered.cart.discountBrl).toBe(100);
    expect(twoNumbered.cart.amountBrl).toBe(300);

    // 3) Three numbered alas -> 25% of R$ 600 = R$ 150 -> R$ 450
    const threeNumbered = resolveCheckoutCart({
      alaId: 'olodum',
      size: 'M',
      quantity: 3,
      couponCode: 'DESCONTO25',
    });
    expect(threeNumbered.ok).toBe(true);
    if (!threeNumbered.ok) return;
    expect(threeNumbered.cart.subtotalBrl).toBe(600);
    expect(threeNumbered.cart.discountBrl).toBe(150);
    expect(threeNumbered.cart.amountBrl).toBe(450);

    // 4) Amigos do Império (even with magic link) -> rejected while paused
    const amigos = resolveCheckoutCart(
      {
        alaId: 'amigos-do-imperio',
        size: 'PP',
        quantity: 1,
        couponCode: 'DESCONTO25',
      },
      { allowMagicLink: true },
    );
    expect(amigos.ok).toBe(false);
    if (!amigos.ok) {
      expect(amigos.error).toMatch(/temporariamente indisponível/i);
    }

    // 5) Works on all 11 public numbered alas and blocks Amigos do Império
    for (const ala of ALAS_2027) {
      const evalRes = evaluateCouponDiscount('DESCONTO25', [
        { alaId: ala.id, subtotalBrl: ala.priceBrl },
      ]);
      expect(evalRes).toEqual({ ok: true, couponCode: 'DESCONTO25', discountBrl: 50 });
    }
    const amigosEval = evaluateCouponDiscount('DESCONTO25', [{ alaId: 'amigos-do-imperio' }]);
    expect(amigosEval.ok).toBe(false);
    if (!amigosEval.ok) {
      expect(amigosEval.error).toMatch(/Amigos do Império/i);
    }
  });
});
