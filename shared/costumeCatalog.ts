/**
 * Single source of truth for Novo Impório 2027 costume pricing and sizing.
 * Shared between the Vite frontend (src/data/alas.ts) and Vercel serverless API (api/_lib/catalog.ts).
 * Keep this module pure (no Node or browser globals).
 */

export const ALL_COSTUME_SIZES = ['PP', 'P', 'M', 'G', 'GG', 'EXG'] as const;

export type CostumeSize = (typeof ALL_COSTUME_SIZES)[number];

/** Standard size grid shared by all regular 2027 alas. */
export const COSTUME_SIZES = ['M', 'G', 'GG', 'EXG'] as const satisfies readonly CostumeSize[];

/** Extended size grid exclusive to Ala Amigos do Império (70 Anos). */
export const AMIGOS_COSTUME_SIZES = [
  'PP',
  'P',
  'M',
  'G',
  'GG',
  'EXG',
] as const satisfies readonly CostumeSize[];

export const MAX_COSTUMES_PER_ORDER = 10;

export const REVEILLON_PROMO_START_ISO = '2026-12-29T00:00:00-03:00';
export const REVEILLON_PROMO_END_ISO = '2026-12-31T23:59:59.999-03:00';
export const REVEILLON_PROMO_START_MS = Date.parse(REVEILLON_PROMO_START_ISO);
export const REVEILLON_PROMO_END_MS = Date.parse(REVEILLON_PROMO_END_ISO);
export const REVEILLON_PROMO_PRICE_BRL = 100;

export const REVEILLON_PROMO_ALA_IDS = [
  'migrantes-da-esperanca', // ALA 03
  'construindo-pontes', // ALA 04
  'janelas-e-sonhos', // ALA 06
  'noite-de-botequim-e-chores', // ALA 07
  'senhor-gentileza', // ALA 10
  'o-morro-e-pura-arte', // ALA 12
  'olodum', // ALA 13
  'foliao-imperiano', // ALA 18
] as const;

const REVEILLON_PROMO_ALA_SET: ReadonlySet<string> = new Set(REVEILLON_PROMO_ALA_IDS);

export interface CostumePricingEntry {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly priceBrl: number;
  readonly isPlaceholderPrice: boolean;
  readonly isActive?: boolean;
  readonly accessMode?: 'public' | 'magic_link';
  readonly availableSizes: readonly CostumeSize[];
  readonly stockBySize: Readonly<Partial<Record<CostumeSize, number>>>;
}

const STOCK_DEFAULT = { M: 10, G: 10, GG: 10, EXG: 10 } as const;
const STOCK_AMIGOS = { PP: 25, P: 25, M: 25, G: 25, GG: 25, EXG: 25 } as const;

export const COSTUME_CATALOG_PRICING = {
  'migrantes-da-esperanca': {
    id: 'migrantes-da-esperanca',
    code: 'ALA 03',
    title: 'Migrantes da Esperança',
    priceBrl: 200,
    isPlaceholderPrice: false,
    availableSizes: COSTUME_SIZES,
    stockBySize: STOCK_DEFAULT,
  },
  'construindo-pontes': {
    id: 'construindo-pontes',
    code: 'ALA 04',
    title: 'Construindo Pontes',
    priceBrl: 200,
    isPlaceholderPrice: false,
    availableSizes: COSTUME_SIZES,
    stockBySize: STOCK_DEFAULT,
  },
  'janelas-e-sonhos': {
    id: 'janelas-e-sonhos',
    code: 'ALA 06',
    title: 'Janelas e Sonhos',
    priceBrl: 200,
    isPlaceholderPrice: false,
    availableSizes: COSTUME_SIZES,
    stockBySize: STOCK_DEFAULT,
  },
  'noite-de-botequim-e-chores': {
    id: 'noite-de-botequim-e-chores',
    code: 'ALA 07',
    title: 'Noite de Botequim e Chorões',
    priceBrl: 200,
    isPlaceholderPrice: false,
    availableSizes: COSTUME_SIZES,
    stockBySize: STOCK_DEFAULT,
  },
  'senhor-gentileza': {
    id: 'senhor-gentileza',
    code: 'ALA 10',
    title: 'Senhor Gentileza',
    priceBrl: 200,
    isPlaceholderPrice: false,
    availableSizes: COSTUME_SIZES,
    stockBySize: STOCK_DEFAULT,
  },
  'o-morro-e-pura-arte': {
    id: 'o-morro-e-pura-arte',
    code: 'ALA 12',
    title: 'O Morro é Pura Arte',
    priceBrl: 200,
    isPlaceholderPrice: false,
    availableSizes: COSTUME_SIZES,
    stockBySize: STOCK_DEFAULT,
  },
  'olodum': {
    id: 'olodum',
    code: 'ALA 13',
    title: 'Olodum',
    priceBrl: 200,
    isPlaceholderPrice: false,
    availableSizes: COSTUME_SIZES,
    stockBySize: STOCK_DEFAULT,
  },
  'nos-do-morro': {
    id: 'nos-do-morro',
    code: 'ALA 14',
    title: 'Nós do Morro',
    priceBrl: 200,
    isPlaceholderPrice: false,
    availableSizes: COSTUME_SIZES,
    stockBySize: STOCK_DEFAULT,
  },
  'sereneta-d-favela': {
    id: 'sereneta-d-favela',
    code: 'ALA 15',
    title: "Sereneta D'Favela",
    priceBrl: 200,
    isPlaceholderPrice: false,
    availableSizes: COSTUME_SIZES,
    stockBySize: STOCK_DEFAULT,
  },
  'funk': {
    id: 'funk',
    code: 'ALA 16',
    title: 'Funk e Rap',
    priceBrl: 200,
    isPlaceholderPrice: false,
    availableSizes: COSTUME_SIZES,
    stockBySize: { M: 0, G: 0, GG: 0, EXG: 0 },
  },
  'foliao-imperiano': {
    id: 'foliao-imperiano',
    code: 'ALA 18',
    title: 'Folião Imperiano',
    priceBrl: 200,
    isPlaceholderPrice: false,
    availableSizes: COSTUME_SIZES,
    stockBySize: STOCK_DEFAULT,
  },
  'amigos-do-imperio': {
    id: 'amigos-do-imperio',
    code: 'ALA AMIGOS',
    title: 'Amigos do Império',
    priceBrl: 180,
    isPlaceholderPrice: false,
    // Links mágicos criados em 15/12 pausados: compras pelo site (Pix e cartão) bloqueadas
    isActive: false,
    accessMode: 'magic_link',
    availableSizes: AMIGOS_COSTUME_SIZES,
    stockBySize: STOCK_AMIGOS,
  },
} as const satisfies Record<string, CostumePricingEntry>;

export type CostumeAlaId = keyof typeof COSTUME_CATALOG_PRICING;

export const AMIGOS_MAGIC_ALA_ID: CostumeAlaId = 'amigos-do-imperio';

export function getAlaAvailableSizes(alaId: CostumeAlaId): readonly CostumeSize[] {
  return COSTUME_CATALOG_PRICING[alaId].availableSizes;
}

export function isSizeAllowedForAla(alaId: CostumeAlaId, size: string): size is CostumeSize {
  return (COSTUME_CATALOG_PRICING[alaId].availableSizes as readonly string[]).includes(size);
}

export function getAlaSizeStock(alaId: CostumeAlaId, size: CostumeSize): number {
  const stockBySize: Readonly<Partial<Record<CostumeSize, number>>> =
    COSTUME_CATALOG_PRICING[alaId].stockBySize;
  return stockBySize[size] ?? 0;
}

export function isAlaActive(alaId: string): boolean {
  if (!Object.prototype.hasOwnProperty.call(COSTUME_CATALOG_PRICING, alaId)) {
    return false;
  }
  const entry: CostumePricingEntry = COSTUME_CATALOG_PRICING[alaId as CostumeAlaId];
  return entry.isActive !== false;
}

export function isMagicLinkAla(alaId: string): boolean {
  if (!Object.prototype.hasOwnProperty.call(COSTUME_CATALOG_PRICING, alaId)) {
    return false;
  }
  const entry: CostumePricingEntry = COSTUME_CATALOG_PRICING[alaId as CostumeAlaId];
  return entry.accessMode === 'magic_link';
}

export function isPublicStorefrontAla(alaId: string): boolean {
  return isAlaActive(alaId) && !isMagicLinkAla(alaId);
}

export function isNumberedAla(alaId: string): boolean {
  if (!Object.prototype.hasOwnProperty.call(COSTUME_CATALOG_PRICING, alaId)) {
    return false;
  }
  const entry = COSTUME_CATALOG_PRICING[alaId as CostumeAlaId];
  return alaId !== 'amigos-do-imperio' && /^ALA\s+\d+$/i.test(entry.code);
}

export function isReveillonPromoActive(nowMs: number = Date.now()): boolean {
  return nowMs >= REVEILLON_PROMO_START_MS && nowMs <= REVEILLON_PROMO_END_MS;
}

export function isAlaInReveillonPromo(alaId: string, nowMs: number = Date.now()): boolean {
  return isReveillonPromoActive(nowMs) && REVEILLON_PROMO_ALA_SET.has(alaId);
}

export function getRegularAlaPriceBrl(alaId: CostumeAlaId): number {
  return COSTUME_CATALOG_PRICING[alaId].priceBrl;
}

export function getEffectiveAlaPriceBrl(
  alaId: CostumeAlaId,
  nowMs: number = Date.now(),
): number {
  if (isAlaInReveillonPromo(alaId, nowMs)) {
    return REVEILLON_PROMO_PRICE_BRL;
  }
  return COSTUME_CATALOG_PRICING[alaId].priceBrl;
}

export type DiscountCouponDefinition =
  | {
      readonly code: string;
      readonly mode: 'fixed_per_order';
      readonly discountBrl: number;
      readonly eligibleAlaPredicate: (alaId: string) => boolean;
      readonly ineligibleReason: string;
    }
  | {
      readonly code: string;
      readonly mode: 'percent_of_order';
      readonly discountPercent: number;
      readonly eligibleAlaPredicate: (alaId: string) => boolean;
      readonly ineligibleReason: string;
    };

export const DISCOUNT_COUPONS: Readonly<Record<string, DiscountCouponDefinition>> = {
  OBRIGADO25: {
    code: 'OBRIGADO25',
    discountBrl: 25,
    mode: 'fixed_per_order',
    eligibleAlaPredicate: isNumberedAla,
    ineligibleReason:
      'O cupom OBRIGADO25 é válido apenas para Alas numeradas e não se aplica à Ala Amigos do Império.',
  },
  DESCONTO25: {
    code: 'DESCONTO25',
    discountPercent: 25,
    mode: 'percent_of_order',
    eligibleAlaPredicate: isNumberedAla,
    ineligibleReason:
      'O cupom DESCONTO25 é válido apenas para Alas numeradas e não se aplica à Ala Amigos do Império.',
  },
};

export type CouponEvaluationResult =
  | { ok: true; couponCode: string; discountBrl: number }
  | { ok: false; code?: string; error: string };

export function normalizeCouponCode(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().toUpperCase();
  return trimmed.length > 0 ? trimmed.slice(0, 32) : undefined;
}

export function evaluateCouponDiscount(
  rawCode: unknown,
  items: ReadonlyArray<{ alaId: string; subtotalBrl?: number }>,
  nowMs: number = Date.now(),
): CouponEvaluationResult {
  const code = normalizeCouponCode(rawCode);
  if (!code) {
    return { ok: false, error: 'Digite um código de cupom para aplicar.' };
  }

  if (
    !/^[A-Z0-9_-]{1,32}$/.test(code) ||
    !Object.prototype.hasOwnProperty.call(DISCOUNT_COUPONS, code)
  ) {
    return { ok: false, code, error: 'Cupom de desconto inválido ou não encontrado.' };
  }

  const coupon = DISCOUNT_COUPONS[code];
  const baseEligibleItems = items.filter((item) => coupon.eligibleAlaPredicate(item.alaId));

  if (baseEligibleItems.length === 0) {
    return { ok: false, code: coupon.code, error: coupon.ineligibleReason };
  }

  const eligibleItems = baseEligibleItems.filter(
    (item) => !isAlaInReveillonPromo(item.alaId, nowMs),
  );

  if (eligibleItems.length === 0) {
    return {
      ok: false,
      code: coupon.code,
      error:
        'Cupons não acumulam com a Promoção de Réveillon — estas alas já estão com 50% OFF (R$ 100).',
    };
  }

  const eligibleSubtotal = eligibleItems.reduce((sum, item) => {
    if (typeof item.subtotalBrl === 'number' && Number.isFinite(item.subtotalBrl)) {
      return sum + Math.max(0, item.subtotalBrl);
    }
    if (Object.prototype.hasOwnProperty.call(COSTUME_CATALOG_PRICING, item.alaId)) {
      return sum + getEffectiveAlaPriceBrl(item.alaId as CostumeAlaId, nowMs);
    }
    return sum;
  }, 0);

  const rawDiscount =
    coupon.mode === 'percent_of_order'
      ? Math.round(eligibleSubtotal * (coupon.discountPercent / 100) * 100) / 100
      : coupon.discountBrl;
  const discountBrl = Math.min(rawDiscount, eligibleSubtotal);
  return { ok: true, couponCode: coupon.code, discountBrl };
}