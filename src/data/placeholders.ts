/**
 * ISOLATED PLACEHOLDER DATA - REQUIRES DIRETORIA CONFIRMATION BEFORE PRODUCTION LAUNCH
 * Every unverified schedule, contact channel, CNPJ, WhatsApp desk, and price lives here.
 */

export const PLACEHOLDER_CONTACTS = {
  email: 'contato@novoimperio.org',
  pressEmail: 'imprensa@novoimperio.org',
  quadraAddressDisplay: 'Av. Santo Antônio - Mário Cypreste, Vitória - ES, 29027-210',
  rehearsalSummary: 'Ensaios semanais noturnos · Confirmar horários oficiais no @novoimperio',
  disclaimer:
    'Agenda, valores de referência e canais de atendimento provisórios até confirmação oficial da diretoria.',
} as const;

export const PLACEHOLDER_WHATSAPP = {
  phoneE164: '5527997030982',
  displayPhone: '(27) 99703-0982',
  serviceHours: 'Atendimento: Segunda a Sábado, das 9h às 20h',
  officialReceiverName: 'A.C.S.E.G.R.E.S. NOVO IMPÉRIO',
  cnpjDisplay: '27.418.102/0001-88',
  gatewayLabel: 'Asaas Pagamentos (Pix · Cartão de Crédito/Débito)',
} as const;

export function buildWhatsAppUrl(message: string): string {
  const encoded = encodeURIComponent(message);
  return `https://wa.me/${PLACEHOLDER_WHATSAPP.phoneE164}?text=${encoded}`;
}
