/**
 * Authoritative server-side costume catalog (<= R$ 200).
 * Client payloads NEVER control prices — the server resolves exact unit prices here.
 */

export interface ServerAlaCatalogItem {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly priceBrl: number;
}

export const SERVER_ALA_CATALOG: Record<string, ServerAlaCatalogItem> = {
  'grafite-do-morro': {
    id: 'grafite-do-morro',
    code: 'ALA 01',
    title: 'Grafite do Morro',
    priceBrl: 150,
  },
  'corte-imperiana-70': {
    id: 'corte-imperiana-70',
    code: 'ALA 02',
    title: 'Corte Imperiana 70 Anos',
    priceBrl: 200,
  },
  'baianas-guardias': {
    id: 'baianas-guardias',
    code: 'ALA 03',
    title: 'Baianas — Guardiãs da Arte',
    priceBrl: 120,
  },
};

export const VALID_SIZES = new Set(['P', 'M', 'G', 'GG', 'EXG']);
