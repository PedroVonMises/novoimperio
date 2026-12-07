import { describe, expect, it } from 'vitest';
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
import { evaluateCouponDiscount, isNumberedAla } from '../shared/costumeCatalog';
import { ALAS_2027 } from '../src/data/alas';

describe('shared catalog & cart resolution', () => {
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

  it('includes Amigos do Império at R$ 180 with 3 gallery images and server-side checkout resolution', () => {
    const ala = ALAS_2027.find((item) => item.id === 'amigos-do-imperio');
    expect(ala).toBeDefined();
    expect(ala?.priceBrl).toBe(180);
    expect(ala?.isPlaceholderPrice).toBe(false);
    expect(ala?.gallery?.map((g) => g.src)).toEqual([
      '/assets/cinema/alaamigosilustra.jpeg',
      '/assets/cinema/alaamigosfrente.jpeg',
      '/assets/cinema/alaamigosverso.jpeg',
    ]);

    const res = resolveCheckoutCart({
      alaId: 'amigos-do-imperio',
      size: 'G',
      quantity: 2,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.cart.amountBrl).toBe(360);
    expect(res.cart.totalQuantity).toBe(2);
  });

  it('allows PP and P sizes exclusively for Amigos do Império without affecting other alas', () => {
    const amigos = ALAS_2027.find((item) => item.id === 'amigos-do-imperio');
    expect(amigos?.availableSizes).toEqual(['PP', 'P', 'M', 'G', 'GG', 'EXG']);
    expect(amigos?.stockBySize).toMatchObject({ PP: 25, P: 25, M: 25, G: 25, GG: 25, EXG: 25 });
    const amigosTotal = amigos!.availableSizes.reduce(
      (sum, size) => sum + (amigos!.stockBySize[size] ?? 0),
      0,
    );
    expect(amigosTotal).toBe(150);

    const amigosPP = resolveCheckoutCart({ alaId: 'amigos-do-imperio', size: 'PP', quantity: 1 });
    const amigosP = resolveCheckoutCart({ alaId: 'amigos-do-imperio', size: 'P', quantity: 1 });
    expect(amigosPP.ok).toBe(true);
    expect(amigosP.ok).toBe(true);

    for (const ala of ALAS_2027) {
      if (ala.id === 'amigos-do-imperio') continue;
      expect(ala.availableSizes).toEqual(['M', 'G', 'GG', 'EXG']);
      expect(ala.stockBySize.PP).toBeUndefined();
      expect(ala.stockBySize.P).toBeUndefined();
    }

    expect(resolveCheckoutCart({ alaId: 'olodum', size: 'PP', quantity: 1 }).ok).toBe(false);
    expect(resolveCheckoutCart({ alaId: 'olodum', size: 'P', quantity: 1 }).ok).toBe(false);
  });

  it('identifies all 11 numbered alas and excludes Amigos do Império from numbered alas', () => {
    const numbered = ALAS_2027.filter((a) => a.id !== 'amigos-do-imperio');
    expect(numbered).toHaveLength(11);
    for (const ala of numbered) {
      expect(isNumberedAla(ala.id)).toBe(true);
    }
    expect(isNumberedAla('amigos-do-imperio')).toBe(false);
    expect(isNumberedAla('inexistente')).toBe(false);
  });

  it('applies OBRIGADO25 fixed R$ 25 discount on numbered alas and blocks Amigos do Império', () => {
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

    // 3) Mixed cart (1 numbered ala + 1 Amigos do Império) -> fixed R$ 25 applied
    const mixed = resolveCheckoutCart({
      items: [
        { alaId: 'olodum', size: 'M', quantity: 1 },
        { alaId: 'amigos-do-imperio', size: 'P', quantity: 1 },
      ],
      couponCode: 'OBRIGADO25',
    });
    expect(mixed.ok).toBe(true);
    if (!mixed.ok) return;
    expect(mixed.cart.subtotalBrl).toBe(380);
    expect(mixed.cart.discountBrl).toBe(25);
    expect(mixed.cart.amountBrl).toBe(355);

    // 4) Only Amigos do Império -> rejected
    const amigosOnly = resolveCheckoutCart({
      alaId: 'amigos-do-imperio',
      size: 'M',
      quantity: 1,
      couponCode: 'OBRIGADO25',
    });
    expect(amigosOnly.ok).toBe(false);
    if (amigosOnly.ok) return;
    expect(amigosOnly.error).toMatch(/Amigos do Império/i);

    // 5) Invalid coupons and prototype keys -> rejected
    expect(evaluateCouponDiscount('CUPOMFAKE', [{ alaId: 'olodum' }]).ok).toBe(false);
    expect(evaluateCouponDiscount('constructor', [{ alaId: 'olodum' }]).ok).toBe(false);
    expect(evaluateCouponDiscount('toString', [{ alaId: 'olodum' }]).ok).toBe(false);
  });
});
