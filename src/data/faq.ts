export interface FaqItem {
  readonly id: string;
  readonly question: string;
  readonly answer: string;
}

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'o-que-e-novo-imperio',
    question: 'O que é a A.C.S.E.G.R.E.S. Novo Império?',
    answer:
      'A Novo Império é uma das mais tradicionais escolas de samba de Vitória (ES), fundada em 1956 em Caratoíra, com 7 títulos do Grupo Especial e 70 anos de atuação cultural.',
  },
  {
    id: 'como-comprar-fantasia',
    question: 'Como compro uma fantasia para o Carnaval 2027?',
    answer:
      'Escolha a ala desejada, selecione o tamanho, clique em "Comprar Fantasia", preencha seus dados e finalize o pagamento por Pix, Cartão ou Dinheiro (retirada na Quadra);',
  },
  {
    id: 'formas-pagamento',
    question: 'Quais formas de pagamento são aceitas?',
    answer:
      'Pix (aprovação imediata), Cartão de Crédito/Débito (até 3x sem juros) e Dinheiro (reserva pelo site com pagamento na retirada na Quadra).',
  },
  {
    id: 'prazo-entrega',
    question: 'Como e quando recebo minha fantasia?',
    answer:
      'A retirada é feita na quadra da escola em Caratoíra, mediante protocolo NI2027. A data é confirmada após o pagamento.',
  },
  {
    id: 'tamanhos',
    question: 'Quais tamanhos estão disponíveis?',
    answer:
      'M, G, GG e EXG nas fantasias de ala da vitrine. Na Ala Amigos do Império (disponível por link exclusivo via atendimento oficial no WhatsApp), também há tamanhos PP e P.',
  },
  {
    id: 'cancelamento',
    question: 'Posso cancelar ou trocar minha fantasia?',
    answer:
      'Entre em contato com a diretoria da escola. Pedidos pendentes podem ser cancelados antes da confirmação do pagamento.',
  },
  {
    id: 'ensaio-presenca',
    question: 'Como confirmo presença nos ensaios?',
    answer:
      'Use o agendamento rápido na seção Quadra para registrar interesse e confirmar presença nos ensaios abertos.',
  },
  {
    id: 'onde-quadra',
    question: 'Onde fica a quadra da Novo Império?',
    answer:
      'A quadra fica em Caratoíra, Vitória (ES). O endereço completo está disponível na seção Quadra do site.',
  },
  {
    id: 'voluntario',
    question: 'Como participar como ritmista ou voluntário?',
    answer:
      'A escola oferece oficinas gratuitas de percussão pela Orquestra Capixaba de Percussão. Inscreva-se na seção Quadra.',
  },
  {
    id: 'contato',
    question: 'Como entrar em contato com a escola?',
    answer:
      'Pelo nosso e-mail oficial contato@novoimperio.org ou pelos canais oficiais no Instagram (@novoimperio) e botão de "WhatsApp" no canto inferior direito da sua tela.',
  },
];