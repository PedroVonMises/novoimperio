export type AlaCategory = 'Todas' | 'Comunidade' | 'Comerciais' | 'Tradicionais';

export type CostumeSize = 'P' | 'M' | 'G' | 'GG' | 'EXG';

export interface AlaItem {
  readonly id: string;
  readonly code: string;
  readonly title: string;
  readonly category: Exclude<AlaCategory, 'Todas'>;
  readonly chapter: string;
  readonly priceBrl: number;
  readonly isPlaceholderPrice: boolean;
  readonly pixAdvantage: string;
  readonly availableSizes: readonly CostumeSize[];
  readonly sizeGuide: string;
  readonly image: string;
  readonly objectPosition: string;
  readonly documentaryImage?: string;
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

export const COSTUME_SIZES: readonly CostumeSize[] = ['P', 'M', 'G', 'GG', 'EXG'];

export const ALAS_2027: readonly AlaItem[] = [
  {
    id: 'grafite-do-morro',
    code: 'ALA 01',
    title: 'Grafite do Morro',
    category: 'Comunidade',
    chapter: 'Setor 02 · A Arte das Escadarias',
    priceBrl: 150,
    isPlaceholderPrice: true,
    pixAdvantage: 'Aprovação imediata no Pix · Cartão até 3× ou Boleto',
    availableSizes: COSTUME_SIZES,
    sizeGuide: 'P (36–38) · M (40–42) · G (44–46) · GG (48–50) · EXG (52+)',
    image: '/assets/cinema/ala-morro-grafite.webp',
    objectPosition: '50% 18%',
    documentaryImage: '/assets/official/quadra-doc-morro-ocp.webp',
    description:
      'Celebra os muralistas, grafiteiros e jovens criadores que transformam muros, becos e escadarias em manifesto visual de pertencimento.',
    materials:
      'Resplendor triplo com latas de spray cenográficas, peitoral esculpido e calça estampada à mão.',
    quotaNote: 'Taxa comunitária de referência · Valor final confirmado pela diretoria',
    isPlaceholderQuota: true,
  },
  {
    id: 'corte-imperiana-70',
    code: 'ALA 02',
    title: 'Corte Imperiana 70 Anos',
    category: 'Comerciais',
    chapter: 'Setor 04 · Jubileu de Azul, Branco e Rosa',
    priceBrl: 200,
    isPlaceholderPrice: true,
    pixAdvantage: 'Aprovação imediata no Pix · Cartão até 3× ou Boleto',
    availableSizes: COSTUME_SIZES,
    sizeGuide: 'P (36–38) · M (40–42) · G (44–46) · GG (48–50) · EXG (52+)',
    image: '/assets/cinema/ala-coroa-imperial.webp',
    objectPosition: '50% 15%',
    documentaryImage: '/assets/official/quadra-doc-imperial.webp',
    description:
      'Releitura majestosa do brasão dos leões e da coroa imperial nas cores oficiais da escola, exaltando sete décadas de realeza popular.',
    materials:
      'Túnica em paetê rosa e azul real, medalhão frontal do brasão, chapéu-coroa emplumado e cetro.',
    quotaNote: 'Ala comercial de referência · Lote sujeito a confirmação da diretoria',
    isPlaceholderQuota: true,
  },
  {
    id: 'baianas-guardias',
    code: 'ALA 03',
    title: 'Baianas — Guardiãs da Arte',
    category: 'Tradicionais',
    chapter: 'Setor 01 · Raízes da Vila Rubim a Caratoíra',
    priceBrl: 120,
    isPlaceholderPrice: true,
    pixAdvantage: 'Aprovação imediata no Pix · Cartão até 3× ou Boleto',
    availableSizes: COSTUME_SIZES,
    sizeGuide: 'Ajuste sob medida na quadra · Tamanhos P ao EXG',
    image: '/assets/cinema/ala-baianas-atelier.webp',
    objectPosition: '50% 20%',
    description:
      'Homenagem às matriarcas, costureiras e artesãs que preservam o giro sagrado e o saber manual no barracão da Família Imperiana.',
    materials:
      'Brocado marfim bordado, sobressaia plissada em organza azul real, renda dourada e acabamento rosa.',
    quotaNote: 'Ala tradicional · Coordenação de Baianas (valores de referência)',
    isPlaceholderQuota: true,
  },
];

export function formatBrl(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
