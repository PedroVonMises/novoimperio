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
}

export const COSTUME_CATALOG_PRICING = {
  'grafite-do-morro': {
    id: 'grafite-do-morro',
    code: 'ALA 01',
    title: 'Grafite do Morro',
    priceBrl: 150,
    isPlaceholderPrice: true,
  },
  'corte-imperiana-70': {
    id: 'corte-imperiana-70',
    code: 'ALA 02',
    title: 'Corte Imperiana 70 Anos',
    priceBrl: 200,
    isPlaceholderPrice: true,
  },
  'baianas-guardias': {
    id: 'baianas-guardias',
    code: 'ALA 03',
    title: 'Baianas - Guardiãs da Arte',
    priceBrl: 120,
    isPlaceholderPrice: true,
  },
} as const satisfies Record<string, CostumePricingEntry>;

export type CostumeAlaId = keyof typeof COSTUME_CATALOG_PRICING;
