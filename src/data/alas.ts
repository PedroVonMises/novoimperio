import {
  COSTUME_CATALOG_PRICING,
  COSTUME_SIZES,
  type CostumeSize,
} from '../../shared/costumeCatalog';

export type AlaCategory = 'Todas' | 'Comunidade' | 'Comerciais' | 'Tradicionais';

export type { CostumeSize };
export { COSTUME_SIZES };

export const LOW_STOCK_THRESHOLD = 7;

export interface AlaGalleryImage {
  readonly label: string;
  readonly src: string;
  readonly alt?: string;
  readonly objectPosition?: string;
}

export interface AlaItem {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly category: Exclude<AlaCategory, 'Todas'>;
  readonly chapter: string;
  readonly priceBrl: number;
  readonly regularPriceBrl?: number;
  readonly isPlaceholderPrice: boolean;
  readonly isActive?: boolean;
  readonly accessMode?: 'public' | 'magic_link';
  readonly pixAdvantage: string;
  readonly availableSizes: readonly CostumeSize[];
  readonly stockBySize: Readonly<Partial<Record<CostumeSize, number>>>;
  readonly image: string;
  readonly objectPosition: string;
  readonly documentaryImage?: string;
  readonly gallery?: readonly AlaGalleryImage[];
  readonly description: string;
  readonly materials: string;
  readonly quotaNote: string;
  readonly isPlaceholderQuota: boolean;
}

export const ALA_CATEGORIES: readonly AlaCategory[] = [
  'Todas',
  'Comunidade',
  'Comerciais',
  'Tradicionais',
];

const PIX_ADVANTAGE = 'Aprovação imediata no Pix — Cartão em até 3x';

export const ALL_ALAS_2027: readonly AlaItem[] = [
  {
    ...COSTUME_CATALOG_PRICING['migrantes-da-esperanca'],
    category: 'Comerciais',
    chapter: 'Ala 03',
    pixAdvantage: PIX_ADVANTAGE,
    image: '/assets/cinema/ala3-v2.webp',
    objectPosition: '50% 18%',
    description:
      'Homenagem aos migrantes que trouxeram esperança e força para o morro, construindo a identidade da escola.',
    materials: 'Fantasia comunitária de referência — acabamento em azul real e branco.',
    quotaNote: 'Taxa comunitária de referência — Valor final confirmado pela diretoria',
    isPlaceholderQuota: false,
  },
  {
    ...COSTUME_CATALOG_PRICING['construindo-pontes'],
    category: 'Comerciais',
    chapter: 'Ala 04',
    pixAdvantage: PIX_ADVANTAGE,
    image: '/assets/cinema/ala4-v2.webp',
    objectPosition: '50% 18%',
    description:
      'Ala que celebra a união entre comunidades, construindo pontes de arte e solidariedade.',
    materials: 'Fantasia comercial de referência — materiais leves e resistentes.',
    quotaNote: 'Ala comercial de referência — Lote sujeito a confirmação da diretoria',
    isPlaceholderQuota: false,
  },
  {
    ...COSTUME_CATALOG_PRICING['janelas-e-sonhos'],
    category: 'Comerciais',
    chapter: 'Ala 06',
    pixAdvantage: PIX_ADVANTAGE,
    image: '/assets/cinema/ala6-v2.webp',
    objectPosition: '50% 18%',
    description:
      'Cada janela do morro é um sonho: esta ala abre as janelas da Vila Rubim para o mundo.',
    materials: 'Fantasia comercial de referência — estampas e acabamento artesanal.',
    quotaNote: 'Ala comercial de referência — Lote sujeito a confirmação da diretoria',
    isPlaceholderQuota: false,
  },
  {
    ...COSTUME_CATALOG_PRICING['noite-de-botequim-e-chores'],
    category: 'Comerciais',
    chapter: 'Ala 07',
    pixAdvantage: PIX_ADVANTAGE,
    image: '/assets/cinema/ala7-v2.webp',
    objectPosition: '50% 18%',
    description:
      'Noite de botequim, chorões e serestas: tradição viva do samba de roda do morro.',
    materials: 'Fantasia tradicional de referência — brocado e renda.',
    quotaNote: 'Ala tradicional — Coordenação (valores de referência)',
    isPlaceholderQuota: false,
  },
  {
    ...COSTUME_CATALOG_PRICING['senhor-gentileza'],
    category: 'Comerciais',
    chapter: 'Ala 10',
    pixAdvantage: PIX_ADVANTAGE,
    image: '/assets/cinema/ala10-v2.webp',
    objectPosition: '50% 18%',
    description:
      'Homenagem ao Senhor Gentileza e sua mensagem de amor e gentileza nas ruas do Rio.',
    materials: 'Fantasia comercial de referência — cores vibrantes e detalhes em dourado.',
    quotaNote: 'Ala comercial de referência — Lote sujeito a confirmação da diretoria',
    isPlaceholderQuota: false,
  },
  {
    ...COSTUME_CATALOG_PRICING['o-morro-e-pura-arte'],
    category: 'Comerciais',
    chapter: 'Ala 12',
    pixAdvantage: PIX_ADVANTAGE,
    image: '/assets/cinema/ala12-v2.webp',
    objectPosition: '50% 18%',
    description:
      'O morro é pura arte: pintura, música e dança que nascem nas ladeiras e escadarias.',
    materials: 'Fantasia comunitária de referência — pintura e adereços artesanais.',
    quotaNote: 'Taxa comunitária de referência — Valor final confirmado pela diretoria',
    isPlaceholderQuota: false,
  },
  {
    ...COSTUME_CATALOG_PRICING['olodum'],
    category: 'Comerciais',
    chapter: 'Ala 13',
    pixAdvantage: PIX_ADVANTAGE,
    image: '/assets/cinema/ala13-v2.webp',
    objectPosition: '50% 18%',
    description:
      'Homenagem ao Olodum e à força afro-baiana que inspira o carnaval do Novo Império.',
    materials: 'Fantasia comunitária de referência — tambores e adereços afro.',
    quotaNote: 'Taxa comunitária de referência — Valor final confirmado pela diretoria',
    isPlaceholderQuota: false,
  },
  {
    ...COSTUME_CATALOG_PRICING['nos-do-morro'],
    category: 'Comerciais',
    chapter: 'Ala 14',
    pixAdvantage: PIX_ADVANTAGE,
    image: '/assets/cinema/ala14-v2.webp',
    objectPosition: '50% 18%',
    description:
      'Coletivo de arte que transforma o território em palco de criação.',
    materials: 'Fantasia comunitária de referência — tecidos e adereços coletivos.',
    quotaNote: 'Taxa comunitária de referência — Valor final confirmado pela diretoria',
    isPlaceholderQuota: false,
  },
  {
    ...COSTUME_CATALOG_PRICING['sereneta-d-favela'],
    category: 'Comerciais',
    chapter: 'Ala 15',
    pixAdvantage: PIX_ADVANTAGE,
    image: '/assets/cinema/ala15-v2.webp',
    objectPosition: '50% 18%',
    description:
      "Serenata D'Favela: música e poesia que embalam as noites do morro.",
    materials: "Fantasia comunitária de referência — instrumentos e adereços musicais.",
    quotaNote: 'Taxa comunitária de referência — Valor final confirmado pela diretoria',
    isPlaceholderQuota: false,
  },
  {
    ...COSTUME_CATALOG_PRICING['funk'],
    category: 'Comerciais',
    chapter: 'Ala 16',
    pixAdvantage: PIX_ADVANTAGE,
    image: '/assets/cinema/ala16-v2.webp',
    objectPosition: '50% 18%',
    description:
      'O funk como expressão cultural do morro e sua influência no carnaval.',
    materials: 'Fantasia comunitária de referência — estilo urbano e cores vibrantes.',
    quotaNote: 'Taxa comunitária de referência — Valor final confirmado pela diretoria',
    isPlaceholderQuota: false,
  },
  {
    ...COSTUME_CATALOG_PRICING['foliao-imperiano'],
    category: 'Comerciais',
    chapter: 'Ala 18',
    pixAdvantage: PIX_ADVANTAGE,
    image: '/assets/cinema/ala18-v2.webp',
    objectPosition: '50% 18%',
    description:
      'O folião imperiano: a alma da escola que desfila com alegria e orgulho.',
    materials: 'Fantasia comunitária de referência — adereços de folião.',
    quotaNote: 'Taxa comunitária de referência — Valor final confirmado pela diretoria',
    isPlaceholderQuota: false,
  },
  {
    ...COSTUME_CATALOG_PRICING['amigos-do-imperio'],
    category: 'Comerciais',
    chapter: 'Ala Especial · 70 Anos',
    pixAdvantage: PIX_ADVANTAGE,
    image: '/assets/cinema/alaamigosilustra-v2.webp',
    objectPosition: '50% 18%',
    gallery: [
      {
        label: 'Ilustração',
        src: '/assets/cinema/alaamigosilustra-v2.webp',
        alt: 'Ilustração oficial da Ala Amigos do Império (70 Anos) assinada por Cahê Rodrigues',
        objectPosition: '50% 18%',
      },
      {
        label: 'Frente',
        src: '/assets/cinema/alaamigosfrente-v2.webp',
        alt: 'Frente da camisa oficial Ala Amigos do Império — 70 Anos Novo Império',
        objectPosition: '50% 15%',
      },
      {
        label: 'Verso',
        src: '/assets/cinema/alaamigosverso-v2.webp',
        alt: 'Verso da camisa oficial Ala Amigos do Império — A.C.S.E.G.R.E.S. Novo Império',
        objectPosition: '50% 15%',
      },
    ],
    description:
      'Ala especial comemorativa dos 70 anos da Novo Império, com camisa oficial frente e verso assinada por Cahê Rodrigues.',
    materials:
      'Camisa comemorativa 70 Anos frente e verso — estampa oficial azul e rosa com brasão da escola.',
    quotaNote: 'Ala especial comemorativa 70 Anos — Valor confirmado pela diretoria',
    isPlaceholderQuota: false,
  },
];

/** Todas as alas ativas para venda (incluindo alas exclusivas por link mágico). */
export const ACTIVE_ALAS_2027: readonly AlaItem[] = ALL_ALAS_2027.filter(
  (ala) => ala.isActive !== false,
);

/** Alas públicas exibidas na vitrine, galeria e checkout padrão (exclui inativas e alas de link mágico). */
export const ALAS_2027: readonly AlaItem[] = ALL_ALAS_2027.filter(
  (ala) => ala.isActive !== false && ala.accessMode !== 'magic_link',
);

export function getActiveAlaById(alaId: string): AlaItem | undefined {
  return ACTIVE_ALAS_2027.find((ala) => ala.id === alaId);
}

export function getTotalRemaining(ala: AlaItem): number {
  return ala.availableSizes.reduce((sum, size) => sum + (ala.stockBySize[size] ?? 0), 0);
}

export function getLowStockNote(ala: AlaItem): string | null {
  const lowSizes = ala.availableSizes
    .filter((size) => {
      const qty = ala.stockBySize[size] ?? 0;
      return qty > 0 && qty <= LOW_STOCK_THRESHOLD;
    })
    .sort((a, b) => (ala.stockBySize[a] ?? 0) - (ala.stockBySize[b] ?? 0));

  if (lowSizes.length === 0) {
    return null;
  }

  const lowestSize = lowSizes[0];
  const qty = ala.stockBySize[lowestSize] ?? 0;
  const total = getTotalRemaining(ala);
  const verb = qty === 1 ? 'Resta' : 'Restam';
  const unit = qty === 1 ? 'vaga' : 'vagas';
  return `${verb} ${qty} ${unit} no tamanho ${lowestSize} — ${total} no total`;
}

export function formatBrl(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}