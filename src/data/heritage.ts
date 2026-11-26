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
  composers:
    'Danilo Cezar, Nando do Cavaco, André Filosofia, Daniel Covo, Xandinho Nocera, Ronny Podolsky, Guilherme Kauã, Matheus Rosenthal, Gabriel Nicolau',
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
