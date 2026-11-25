export interface ChampionshipTitle {
  readonly order: string;
  readonly year: number;
  readonly enredo: string;
  readonly milestone: string;
  readonly modernEra?: boolean;
}

export const SCHOOL_IDENTITY = {
  fullName: 'A.C.S.E.G.R.E.S. Novo Império',
  shortName: 'Novo Império',
  foundedDate: '20 de dezembro de 1956',
  foundedYear: 1956,
  originName: 'Império da Vila Rubim',
  anniversary2027: 70,
  territory: 'Caratoíra · Região de Santo Antônio, Vitória-ES',
  districtOnly: 'Caratoíra, Vitória-ES',
  communityName: 'Família Imperiana',
  bateriaName: 'Orquestra Capixaba de Percussão',
  bateriaAcronym: 'O.C.P.',
  colorsLabel: 'Azul, Branco e Rosa',
  symbol: 'Coroa protegida por dois leões',
  presidente: 'Vlamir dos Santos Oliveira',
  titlesCount: 7,
  instagramUrl: 'https://www.instagram.com/novoimperio/',
  instagramHandle: '@novoimperio',
} as const;

export const ENREDO_2027 = {
  year: 2027,
  title: 'O Império da Arte Desce o Morro',
  carnavalesco: 'Cahê Rodrigues',
  paradeDate: '30 de janeiro de 2027',
  paradeSlot: '2ª escola no sábado do Grupo Especial',
  venue: 'Sambão do Povo - Vitória, ES',
  interpreter: 'Danilo Cezar',
  composers: 'Danilo Cezar, Nando do Cavaco, André Filosofia, Daniel Covo, Xandinho Nocera, Ronny Podolsky, Guilherme Kauã, Matheus Rosenthal, Gabriel Nicolau',
  signatureRefrain: 'Ser Imperiano é minha religião!',
  leadSynopsis:
    'Nos 70 anos da Novo Império, o carnavalesco Cahê Rodrigues conduz a Família Imperiana por um tributo à potência criadora de Caratoíra e dos morros capixabas.',
  fullSynopsis:
    'O enredo transforma as escadarias, os becos, os grafites e o trabalho manual do barracão em galeria a céu aberto. Da origem como Império da Vila Rubim em 1956 até a consagração no Sambão do Povo, a escola afirma a própria história como grande fazedora de arte popular e transformação social no Espírito Santo.',
} as const;

export const CHAMPIONSHIPS: readonly ChampionshipTitle[] = [
  {
    order: '01',
    year: 1978,
    enredo: 'Esplendor da Natureza',
    milestone: 'Primeiro título da Novo Império no Grupo Especial do Carnaval de Vitória.',
  },
  {
    order: '02',
    year: 1980,
    enredo: 'O Incrível Reino da Fantasia',
    milestone: 'Consolidação da escola como potência estética e popular na virada da década.',
  },
  {
    order: '03',
    year: 1985,
    enredo: 'De Lá Pra Cá',
    milestone: 'Abertura da sequência histórica que marcou a era de ouro dos anos 1980.',
  },
  {
    order: '04',
    year: 1987,
    enredo: 'Sou Eu, Sou Eu',
    milestone: 'Campeã na estreia histórica do atual Sambão do Povo em Vitória.',
  },
  {
    order: '05',
    year: 1988,
    enredo: 'Magia da Noite',
    milestone: 'Bicampeonato consecutivo no Sambão do Povo com assinatura marcante de bateria.',
  },
  {
    order: '06',
    year: 1989,
    enredo: 'Acorda, Brasil',
    milestone: 'Tricampeonato consecutivo (1987-1988-1989), marco inesquecível da Família Imperiana.',
  },
  {
    order: '07',
    year: 2022,
    enredo: 'Santo Antônio, Olhai por Nós!',
    milestone: 'Sétima estrela no Grupo Especial, encerrando um jejum de 33 anos com emoção em Caratoíra.',
    modernEra: true,
  },
] as const;

export const OCP_HIGHLIGHTS = [
  {
    index: '01',
    label: 'Identidade Sonora',
    value: 'Orquestra Capixaba de Percussão (O.C.P.)',
    detail: 'Cadência firme de surdos, caixas e repiques reconhecida em toda a avenida capixaba.',
  },
  {
    index: '02',
    label: 'Pavilhão de Estrelas',
    value: '7× Grupo Especial na Memória',
    detail: 'Do histórico estandarte 78·80·85·87·88 na quadra às conquistas de 1989 e 2022.',
  },
  {
    index: '03',
    label: 'Pulso de Caratoíra',
    value: 'Ensaios da Comunidade',
    detail: 'Formação contínua de ritmistas unindo veteranos do morro e novas gerações imperianas.',
  },
] as const;

export type FichaStatus = 'confirmado' | 'pendente-diretoria';

export interface FichaTecnicaEntry {
  readonly area: string;
  readonly cargo: string;
  readonly nome?: string;
  readonly ano?: number;
  readonly status: FichaStatus;
  readonly fonte?: string;
}

/** Ficha Técnica 2027 — dados verificados por Ana (Onda 2A). Itens com status
 * 'pendente-diretoria' não têm nome público confirmado e NÃO devem ser preenchidos
 * com nomes inventados; aguardam confirmação da diretoria da Novo Império. */
export const FICHA_TECNICA_2027: readonly FichaTecnicaEntry[] = [
  { area: 'Diretoria', cargo: 'Presidente', nome: 'Vlamir dos Santos Oliveira', status: 'confirmado', fonte: 'F1' },
  { area: 'Carnaval 2027', cargo: 'Carnavalesco', nome: 'Cahê Rodrigues', status: 'confirmado', fonte: 'F1, F2, F3' },
  { area: 'Carnaval 2027', cargo: 'Intérprete', nome: 'Danilo Cezar', status: 'confirmado', fonte: 'F1' },
  { area: 'Carnaval 2027', cargo: 'Compositores', nome: 'Danilo Cezar, Nando do Cavaco, André Filosofia, Daniel Covo, Xandinho Nocera, Ronny Podolsky, Guilherme Kauã, Matheus Rosenthal, Gabriel Nicolau', status: 'confirmado', fonte: 'F1, F4' },
  { area: 'Carnaval 2026', cargo: 'Diretor de Carnaval', nome: 'Luiz Felipe Costa', ano: 2026, status: 'confirmado', fonte: 'F1' },
  { area: 'Carnaval 2026', cargo: 'Diretor geral de harmonia', nome: 'Pâmela Santos', ano: 2026, status: 'confirmado', fonte: 'F1' },
  { area: 'Coreografia', cargo: 'Coreógrafo', nome: 'Mauro Marques', ano: 2026, status: 'confirmado', fonte: 'F1' },
  { area: 'Bateria O.C.P.', cargo: 'Direção de bateria / mestre', ano: 2027, status: 'pendente-diretoria', fonte: 'F1' },
  { area: 'Corte O.C.P.', cargo: 'Rainha de bateria', status: 'pendente-diretoria', fonte: 'F1' },
  { area: 'Desfile 2027', cargo: 'Data', nome: '30 de janeiro de 2027', status: 'confirmado', fonte: 'F2, F3' },
  { area: 'Desfile 2027', cargo: 'Ordem e local', nome: '2ª escola no sábado do Grupo Especial · Sambão do Povo – Vitória, ES', status: 'confirmado', fonte: 'F2, F3' },
] as const;

export interface CarnivalSeason {
  readonly year: number;
  readonly placement: string;
  readonly group: string;
  readonly enredo: string;
  readonly carnavalesco: string;
  readonly interpreter: string;
  readonly champion?: boolean;
}

/** Tabela enxuta de carnavais 2020–2027. Não houve desfiles em 2021 (pandemia). */
export const CARNIVAL_RECORD_2020_2027: readonly CarnivalSeason[] = [
  { year: 2020, placement: '4º lugar', group: 'Grupo Especial', enredo: 'O bê-a-bá dos guris – Uma lição para todos', carnavalesco: 'Petterson Alves', interpreter: 'Kleber Simpatia' },
  { year: 2022, placement: 'Campeã', group: 'Grupo Especial', enredo: 'Santo Antônio, Olhai por Nós!', carnavalesco: 'Paulo Balbino', interpreter: 'Kleber Simpatia', champion: true },
  { year: 2023, placement: '6º lugar', group: 'Grupo Especial', enredo: 'Imperium – Abram Alas para Vossas Majestades', carnavalesco: 'Paulo Balbino', interpreter: 'Kleber Simpatia' },
  { year: 2024, placement: '6º lugar', group: 'Grupo Especial', enredo: 'Espírito Guerreiro Ancestral – Barra de São Francisco: A Sentinela Capixaba', carnavalesco: 'Márcio Puluker', interpreter: 'Celso Jr e Vinicius Moraes' },
  { year: 2025, placement: '5º lugar', group: 'Grupo Especial', enredo: 'As voltas que a vida dá!', carnavalesco: 'Osvaldo Garcia', interpreter: 'Danilo Cezar' },
  { year: 2026, placement: '6º lugar', group: 'Grupo Especial', enredo: 'Aruanayê – Guardiãs dos Mistérios Ancestrais', carnavalesco: 'Osvaldo Garcia', interpreter: 'Danilo Cezar' },
  { year: 2027, placement: 'Grupo Especial', group: 'Grupo Especial', enredo: 'O Império da Arte Desce o Morro', carnavalesco: 'Cahê Rodrigues', interpreter: 'Danilo Cezar' },
] as const;

/** Anos sem desfile competitivo segundo a fonte F1 (consulta 2026-11). */
export const CARNIVAL_NO_PARADE_YEARS: readonly number[] = [1959, 1993, 1997, 2021];

/** Anos com desfiles não competitivos segundo a fonte F1 (consulta 2026-11). */
export const CARNIVAL_NON_COMPETITIVE_YEARS: readonly number[] = [1998, 1999, 2000, 2001];

export interface FirstCoupleSeason {
  readonly year: number;
  readonly mestreSala: string;
  readonly portaBandeira: string;
  readonly status: FichaStatus;
}

/** 1º casal de mestre-sala e porta-bandeira por ano. 2027 não listado em fonte pública. */
export const FIRST_COUPLE_HISTORY: readonly FirstCoupleSeason[] = [
  { year: 2023, mestreSala: 'Thais', portaBandeira: 'Rodrigo', status: 'confirmado' },
  { year: 2024, mestreSala: 'Diego Benitez', portaBandeira: 'Andressa Cadete', status: 'confirmado' },
  { year: 2025, mestreSala: 'Emanuel Lima', portaBandeira: 'Gessya Santana', status: 'confirmado' },
  { year: 2026, mestreSala: 'Weskley Blank', portaBandeira: 'Klaura Costa', status: 'confirmado' },
  { year: 2027, mestreSala: '', portaBandeira: '', status: 'pendente-diretoria' },
] as const;

export interface SegmentText {
  readonly id: string;
  readonly title: string;
  readonly text: string;
  readonly confidence: 'stated' | 'high' | 'medium';
  readonly pendingField?: string;
}

/** Textos editoriais curtos dos segmentos imperianos (Onda 2A, seção 3). */
export const SEGMENTOS_IMPERIANOS: readonly SegmentText[] = [
  {
    id: 'ala-baianas',
    title: 'Ala das Baianas',
    text: 'Guardas dos rituais de origem da escola, as baianas imperianas carregam no desfile a memória afro-brasileira de Caratoíra e da região de Santo Antônio, com trajes tradicionais e presença nos quesitos que avaliam a essência da agremiação.',
    confidence: 'stated',
    pendingField: 'composição atual da ala, coordenadora e eventuais destaques para 2027',
  },
  {
    id: 'velha-guarda',
    title: 'Velha Guarda',
    text: 'Reúne sambistas históricos que ajudaram a construir a tradição da Novo Império desde os tempos de Império da Vila Rubim (1956), preservando repertório, samba de terreiro e a memória dos títulos de 1978 a 2022. Não confundir com a escola homônima do Rio de Janeiro (fundada em 2019, Vila Valqueire — sem relação com a escola de Vitória).',
    confidence: 'stated',
    pendingField: 'integrantes atuais da Velha Guarda da Novo Império de Vitória',
  },
  {
    id: 'comissao-de-frente',
    title: 'Comissão de Frente',
    text: 'Abre o desfile apresentando o enredo à comissão de julgadores. Busca pública de 2026-11 não encontrou fonte que identifique coreógrafo ou integrantes atuais da comissão da Novo Império de Vitória (o coreógrafo 2026 Mauro Marques consta na F1 sem vínculo específico à comissão).',
    confidence: 'stated',
    pendingField: 'comissão, coreografia e integrantes para 2027',
  },
] as const;
