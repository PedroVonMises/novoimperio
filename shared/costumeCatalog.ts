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

export interface CostumePricingEntry {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly priceBrl: number;
  readonly isPlaceholderPrice: boolean;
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
    availableSizes: AMIGOS_COSTUME_SIZES,
    stockBySize: STOCK_AMIGOS,
  },
} as const satisfies Record<string, CostumePricingEntry>;

export type CostumeAlaId = keyof typeof COSTUME_CATALOG_PRICING;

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