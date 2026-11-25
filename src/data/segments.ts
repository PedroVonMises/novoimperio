/**
 * Segmentos imperiais — dados editoriais para o seletor de segmentos (Onda 2B).
 * Fonte: C:\Users\HP\OpenBot\Shared\novoimperio-wave2-dados.md, seção 3 (Ana, 2026-11).
 *
 * Regras de conteúdo:
 * - Itens marcados [PENDENTE DIRETORIA] na fonte não são preenchidos aqui; são expostos como pendentes.
 * - Nomes, composições e destaques não verificados não são inventados.
 */

export interface SchoolSegmentHistoricalItem {
  readonly year: string;
  readonly names: string;
}

export interface SchoolSegment {
  readonly id: string;
  readonly order: string;
  readonly title: string;
  readonly role: string;
  readonly text: string;
  readonly historical?: readonly SchoolSegmentHistoricalItem[];
  readonly confirmed: boolean;
  readonly pendingField: string;
  readonly sourceNote: string;
}

export const SCHOOL_SEGMENTS: readonly SchoolSegment[] = [
  {
    id: 'baianas',
    order: '01',
    title: 'Ala das Baianas',
    role: 'Guardas dos rituais de origem',
    text:
      'Guardas dos rituais de origem da escola, as baianas imperianas carregam no desfile a memória afro-brasileira de Caratoíra e da região de Santo Antônio, com trajes tradicionais e presença nos quesitos que avaliam a essência da agremiação.',
    confirmed: false,
    pendingField: 'Composição atual da ala, coordenadora e eventuais destaques para 2027.',
    sourceNote: 'Base: função da ala em escolas de samba + identidade Caratoíra/Família Imperiana (fontes F1, F6). Confiança: stated.',
  },
  {
    id: 'velha-guarda',
    order: '02',
    title: 'Velha Guarda',
    role: 'Memória dos títulos de 1978 a 2022',
    text:
      'Reúne sambistas históricos que ajudaram a construir a tradição da Novo Império desde os tempos de Império da Vila Rubim (1956), preservando repertório, samba de terreiro e a memória dos títulos de 1978 a 2022. Não confundir com a escola homônima do Rio de Janeiro (fundada em 2019, Vila Valqueire — sem relação com a escola de Vitória).',
    confirmed: false,
    pendingField: 'Integrantes atuais da Velha Guarda da Novo Império de Vitória.',
    sourceNote: 'Base: história da escola (fontes F1, F6). Confiança: stated.',
  },
  {
    id: 'primeiro-casal',
    order: '03',
    title: '1º Casal de Mestre-Sala e Porta-Bandeira',
    role: 'O casal que apresenta o pavilhão na avenida',
    text: 'Casais verificados na tabela de carnavais da escola (fonte F1, consulta 2026-11).',
    historical: [
      { year: '2026', names: 'Weskley Blank e Klaura Costa' },
      { year: '2025', names: 'Emanuel Lima e Gessya Santana' },
      { year: '2024', names: 'Diego Benitez e Andressa Cadete' },
      { year: '2023', names: 'Thais e Rodrigo' },
    ],
    confirmed: false,
    pendingField: 'Casal de 2027.',
    sourceNote: 'Fonte F1. O casal de 2027 está [PENDENTE DIRETORIA].',
  },
  {
    id: 'comissao-de-frente',
    order: '04',
    title: 'Comissão de Frente',
    role: 'Apresenta o enredo aos julgadores',
    text:
      'Abre o desfile apresentando o enredo à comissão de julgadores. Busca pública de 2026-11 não encontrou fonte que identifique coreógrafo ou integrantes atuais da comissão da Novo Império de Vitória.',
    confirmed: false,
    pendingField: 'Comissão, coreografia e integrantes para 2027.',
    sourceNote:
      'O coreógrafo 2026 Mauro Marques consta na F1 sem vínculo específico à comissão. Confiança: stated.',
  },
] as const;

export function schoolSegmentById(id: string): SchoolSegment | undefined {
  return SCHOOL_SEGMENTS.find((segment) => segment.id === id);
}
