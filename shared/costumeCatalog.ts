/**
 * Single source of truth for Novo Império 2027 costume pricing and sizing.
 * Shared between the Vite frontend (src/data/alas.ts) and Vercel serverless API (api/_lib/catalog.ts).
 * Keep this module pure (no Node or browser globals).
 */

export const COSTUME_SIZES = ['P', 'M', 'G', 'GG', 'EXG'] as const;

export type CostumeSize = (typeof COSTUME_SIZES)[number];

export const MAX_COSTUMES_PER_ORDER = 10;

export interface CostumePricingEntry {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly priceBrl: number;
  readonly isPlaceholderPrice: boolean;
  readonly stockBySize: Readonly<Record<CostumeSize, number>>;
}

export const COSTUME_CATALOG_PRICING = {
  'grafite-do-morro': {
    id: 'grafite-do-morro',
    code: 'ALA 01',
    title: 'Grafite do Morro',
    priceBrl: 200,
    isPlaceholderPrice: false,
    stockBySize: { P: 12, M: 14, G: 6, GG: 9, EXG: 8 },
  },
  'corte-imperiana-70': {
    id: 'corte-imperiana-70',
    code: 'ALA 02',
    title: 'Corte Imperiana 70 Anos',
    priceBrl: 200,
    isPlaceholderPrice: false,
    stockBySize: { P: 10, M: 5, G: 11, GG: 4, EXG: 7 },
  },
  'baianas-guardias': {
    id: 'baianas-guardias',
    code: 'ALA 03',
    title: 'Baianas - Guardiãs da Arte',
    priceBrl: 200,
    isPlaceholderPrice: false,
    stockBySize: { P: 5, M: 9, G: 8, GG: 6, EXG: 7 },
  },
} as const satisfies Record<string, CostumePricingEntry>;

export type CostumeAlaId = keyof typeof COSTUME_CATALOG_PRICING;
