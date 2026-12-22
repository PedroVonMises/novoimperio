export interface EditorialHighlight {
  readonly id: string;
  readonly badge: string;
  readonly title: string;
  readonly dateLabel: string;
  readonly isPlaceholderDate: boolean;
  readonly image: string;
  readonly imageSm: string;
  readonly objectPosition: string;
  readonly summary: string;
  readonly body: readonly string[];
  readonly ctaLabel: string;
  readonly ctaAction: 'register-ala' | 'rsvp-quadra' | 'open-enredo';
  readonly pressUrl?: string;
}

export const EDITORIAL_HIGHLIGHTS: readonly EditorialHighlight[] = [
  {
    id: 'prototipos-2027',
    badge: 'EXCLUSIVO',
    title: 'Novo Império apresenta fantasias para o Carnaval de Vitória 2027',
    dateLabel: 'Temporada 2026/2027 · Barracão',
    isPlaceholderDate: false,
    image: '/assets/cinema/news-prototipos-2027-v2.webp',
    imageSm: '/assets/cinema/news-prototipos-2027-v2-sm.webp',
    objectPosition: '50% 30%',
    summary:
      'A direção artística revelou os primeiros protótipos das alas que darão forma visual ao jubileu de 70 anos no Sambão do Povo.',
    body: [
      'A Família Imperiana conheceu em clima de celebração na quadra de Caratoíra os protótipos inaugurais do desfile de 2027, assinados pelo carnavalesco Cahê Rodrigues.',
      'As peças combinam o rigor plástico do azul real, branco e rosa, marcas históricas da agremiação, com referências diretas à arte urbana, aos murais de escadaria e ao trabalho manual dos artesãos capixabas.',
      'As pré-inscrições de alas comunitárias e comerciais já podem ser solicitadas diretamente nesta página para encaminhamento à diretoria de carnaval.',
    ],
    ctaLabel: 'Reservar Fantasia 2027',
    ctaAction: 'register-ala',
  },
  {
    id: 'enredo-70-anos',
    badge: 'ENREDO 2027',
    title: 'Cahê Rodrigues detalha a jornada de "O Império da Arte Desce o Morro"',
    dateLabel: 'Carnaval 2027 · Especial 70 Anos',
    isPlaceholderDate: false,
    image: '/assets/cinema/news-enredo-70-anos-v2.webp',
    imageSm: '/assets/cinema/news-enredo-70-anos-v2-sm.webp',
    objectPosition: '50% 45%',
    summary:
      'Na segunda apresentação do sábado de Grupo Especial (30 de janeiro de 2027), a escola leva à avenida a força criadora das comunidades.',
    body: [
      'Estreando na Novo Império justamente no ciclo de 70 anos da fundação em 20 de dezembro de 1956, Cahê Rodrigues construiu um enredo que reconhece o morro como origem da invenção estética.',
      'O samba-enredo, defendido pelo intérprete oficial Danilo Cezar, ecoa o sentimento coletivo da arquibancada no refrão: "Ser Imperiano é minha religião!".',
    ],
    ctaLabel: 'Ler Sinopse do Enredo',
    ctaAction: 'open-enredo',
  },
  {
    id: 'ensaios-caratoira',
    badge: 'QUADRA',
    title: 'Ensaios em Caratoíra aquecem a Orquestra Capixaba de Percussão',
    dateLabel: 'Agenda de Ensaios · Caratoíra',
    isPlaceholderDate: true,
    image: '/assets/cinema/news-ensaios-caratoira-v2.webp',
    imageSm: '/assets/cinema/news-ensaios-caratoira-v2-sm.webp',
    objectPosition: '50% 40%',
    summary:
      'Comunidade, segmentos e visitantes se reúnem na quadra para alinhar canto, evolução e o peso inconfundível da O.C.P.',
    body: [
      'A preparação rumo ao desfile de 30 de janeiro de 2027 movimenta Caratoíra e toda a região de Santo Antônio com ensaios abertos à Família Imperiana.',
      'Você pode registrar interesse e confirmar presença nos próximos encontros usando o agendamento rápido na seção Quadra.',
    ],
    ctaLabel: 'Confirmar Presença no Ensaio',
    ctaAction: 'rsvp-quadra',
  },
  {
    id: 'campea-2022',
    badge: 'TITULO 2022',
    title: 'Novo Império é a campeã do Carnaval de Vitória em 2022',
    dateLabel: '13 de abril de 2022',
    isPlaceholderDate: false,
    image: '/assets/cinema/news-campea-2022-v2.webp',
    imageSm: '/assets/cinema/news-campea-2022-v2-sm.webp',
    objectPosition: '50% 45%',
    summary:
      'A escola somou 179,6 pontos com "Santo Antônio, Olhai por Nós!" e encerrou 33 anos de jejum, conquistando sua 7ª estrela.',
    body: [
      'A apuração de 13 de abril de 2022 no Sambódromo do Povo marcou o fim de um longo jejum e o retorno da Novo Império ao topo.',
    ],
    ctaLabel: 'Ver na imprensa',
    ctaAction: 'open-enredo',
    pressUrl: 'https://g1.globo.com/es/espirito-santo/carnaval/2022/noticia/2022/04/13/novo-imperio-e-a-campea-do-carnaval-de-vitoria-em-2022.ghtml',
  },
  {
    id: 'quadra-polha',
    badge: 'QUADRA',
    title: 'Quadra da Novo Império é revitalizada e ganha grafite em homenagem a Polha',
    dateLabel: '30 de julho de 2026',
    isPlaceholderDate: false,
    image: '/assets/cinema/news-quadra-polha-v2.webp',
    imageSm: '/assets/cinema/news-quadra-polha-v2-sm.webp',
    objectPosition: '50% 40%',
    summary:
      'A revitalização da quadra em Caratoíra inclui painel de grafite que eterniza o rosto de Polha, intérprete histórico da escola.',
    body: [
      'A obra reforça o espírito Família Imperiana e o diálogo entre arte urbana e o enredo 2027.',
    ],
    ctaLabel: 'Confirmar Presença no Ensaio',
    ctaAction: 'rsvp-quadra',
  },
  {
    id: 'arrastao-oficial',
    badge: 'COMUNIDADE',
    title: 'Arrastão do Império entra para o calendário oficial de eventos em Vitória',
    dateLabel: '28 de dezembro de 2023',
    isPlaceholderDate: false,
    image: '/assets/cinema/news-arrastao-oficial-v2.webp',
    imageSm: '/assets/cinema/news-arrastao-oficial-v2-sm.webp',
    objectPosition: '50% 30%',
    summary:
      'O evento gratuito, realizado todo primeiro domingo do ano, reúne mais de 3 mil pessoas descendo as ladeiras de Caratoíra.',
    body: [
      'A lei municipal incluiu o Arrastão do Império no calendário oficial de eventos de Vitória.',
    ],
    ctaLabel: 'Reservar Fantasia 2027',
    ctaAction: 'register-ala',
  },
];
