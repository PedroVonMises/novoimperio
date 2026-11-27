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
}

export const EDITORIAL_HIGHLIGHTS: readonly EditorialHighlight[] = [
  {
    id: 'prototipos-2027',
    badge: 'EXCLUSIVO',
    title: 'Novo Império apresenta fantasias para o Carnaval de Vitória 2027',
    dateLabel: 'Temporada 2026/2027 · Barracão',
    isPlaceholderDate: false,
    image: '/assets/cinema/editorial-barracao-atelier.webp',
    imageSm: '/assets/cinema/editorial-barracao-atelier-sm.webp',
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
    image: '/assets/cinema/enredo-escadaria-cinema.webp',
    imageSm: '/assets/cinema/enredo-escadaria-cinema-sm.webp',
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
    image: '/assets/cinema/quadra-caratoira-noite.webp',
    imageSm: '/assets/cinema/quadra-caratoira-noite-sm.webp',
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
];
