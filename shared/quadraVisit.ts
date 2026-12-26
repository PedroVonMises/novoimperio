/** Pedido de visita à Quadra: as mesmas regras valem no formulário e no servidor. */

export const QUADRA_VISIT_HOURS = ['13h00', '18h00', '19h30', '20h30'] as const;
export const QUADRA_VISIT_MAX_DAYS_AHEAD = 180;

export interface QuadraVisitRequest {
  name: string;
  /** DDD e número, só dígitos. */
  whatsapp: string;
  /** Dia da visita, AAAA-MM-DD. */
  date: string;
  hour: string;
}

export interface QuadraVisit extends QuadraVisitRequest {
  id: string;
  createdAt: string;
}

export type QuadraVisitParseResult =
  | { ok: true; visit: QuadraVisitRequest }
  | { ok: false; error: string };

const SAO_PAULO_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function todayInSaoPaulo(): string {
  return SAO_PAULO_DAY.format(new Date());
}

export function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function isCalendarDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

export function parseQuadraVisit(raw: unknown): QuadraVisitParseResult {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const text = (key: string): string => (typeof input[key] === 'string' ? input[key] : '').trim();
  const fail = (error: string): QuadraVisitParseResult => ({ ok: false, error });

  const name = text('name').replace(/\s+/g, ' ').slice(0, 80);
  if (name.length < 3) return fail('Informe seu nome completo (mínimo de 3 caracteres).');

  const whatsapp = text('whatsapp').replace(/\D/g, '');
  if (whatsapp.length !== 10 && whatsapp.length !== 11) {
    return fail('Informe seu WhatsApp com DDD (ex.: 27 99999-0000).');
  }

  const date = text('date');
  const today = todayInSaoPaulo();
  if (!isCalendarDay(date) || date < today || date > addDays(today, QUADRA_VISIT_MAX_DAYS_AHEAD)) {
    return fail(`Escolha um dia entre hoje e os próximos ${QUADRA_VISIT_MAX_DAYS_AHEAD} dias.`);
  }

  const hour = text('hour');
  if (!(QUADRA_VISIT_HOURS as readonly string[]).includes(hour)) {
    return fail('Escolha o horário de preferência para sua visita.');
  }
  return { ok: true, visit: { name, whatsapp, date, hour } };
}
