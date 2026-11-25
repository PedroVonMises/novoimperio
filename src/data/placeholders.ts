/**
 * ISOLATED PLACEHOLDER DATA — REQUIRES DIRETORIA CONFIRMATION BEFORE PRODUCTION LAUNCH
 * Every unverified schedule, contact channel, CNPJ, WhatsApp desk, and price lives here.
 */

export interface QuadraEventOption {
  readonly id: string;
  readonly title: string;
  readonly schedule: string;
  readonly location: string;
  readonly note: string;
}

export const PLACEHOLDER_CONTACTS = {
  email: 'contato@novoimperio.org.example',
  pressEmail: 'imprensa@novoimperio.org.example',
  quadraAddressDisplay: 'Quadra da Novo Império — Caratoíra, Vitória–ES',
  rehearsalSummary: 'Ensaios semanais noturnos · Confirmar horários oficiais no @novoimperio',
  disclaimer:
    'Agenda, valores de referência e canais de atendimento provisórios até confirmação oficial da diretoria.',
} as const;

export const PLACEHOLDER_WHATSAPP = {
  phoneE164: '5527999990000',
  displayPhone: '(27) 99999-0000',
  serviceHours: 'Atendimento: Segunda a Sábado, das 9h às 20h (horário provisório)',
  officialReceiverName: 'A.C.S.E.G.R.E.S. NOVO IMPÉRIO',
  cnpjDisplay: 'CNPJ oficial confirmado pela diretoria antes da ativação do checkout',
  gatewayLabel: 'Asaas Pagamentos (Pix · Cartão · Boleto)',
} as const;

export const PLACEHOLDER_QUADRA_EVENTS: readonly QuadraEventOption[] = [
  {
    id: 'ensaio-quadra-sabado',
    title: 'Ensaio Geral da Família Imperiana & O.C.P.',
    schedule: 'Sábado · 19h30 (horário sujeito a confirmação)',
    location: 'Quadra em Caratoíra — Vitória, ES',
    note: 'Entrada comunitária · Traje sugerido: azul, branco ou rosa.',
  },
  {
    id: 'ensaio-canto-harmonia',
    title: 'Ensaio de Canto e Harmonia — Samba 2027',
    schedule: 'Quarta-feira · 20h00 (horário sujeito a confirmação)',
    location: 'Quadra em Caratoíra — Vitória, ES',
    note: 'Aberto a desfilantes inscritos e novos componentes.',
  },
  {
    id: 'feijoada-imperiana',
    title: 'Encontro Cultural & Roda de Samba dos 70 Anos',
    schedule: 'Domingo · 13h00 (horário sujeito a confirmação)',
    location: 'Quadra em Caratoíra — Vitória, ES',
    note: 'Celebração comunitária com segmentos da escola.',
  },
];

export function buildWhatsAppUrl(message: string): string {
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${PLACEHOLDER_WHATSAPP.phoneE164}?text=${encoded}`;
}
