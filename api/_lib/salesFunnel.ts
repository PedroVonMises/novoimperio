import { readWindowKpiData, type KpiEvent, type KpiEventType } from './kpiStore.js';

export const FUNNEL_STEPS = [
  'page_view',
  'ala_detail_view',
  'checkout_opened',
  'step_2',
  'step_3',
  'charge_created',
  'paid',
] as const satisfies readonly KpiEventType[];

export interface SalesFunnel {
  windowDays: number;
  /** Visitas diferentes em cada etapa; a mesma visita conta uma vez só por etapa. */
  steps: Array<{ step: (typeof FUNNEL_STEPS)[number]; visits: number }>;
}

export function computeSalesFunnel(events: readonly KpiEvent[], now: Date, days: number): SalesFunnel {
  const nowMs = now.getTime();
  const startMs = nowMs - days * 86_400_000;
  const visits = new Map<string, Set<string>>(FUNNEL_STEPS.map((step) => [step, new Set()]));

  // O pagamento chega do gateway sem a visita; a cobrança do mesmo pedido informa qual foi.
  const visitByOrder = new Map<string, string>();
  for (const event of events) {
    if (event.type === 'charge_created' && event.orderId && event.sessionId) {
      visitByOrder.set(event.orderId, event.sessionId);
    }
  }

  events.forEach((event, index) => {
    const at = Date.parse(event.timestamp);
    if (!(at >= startMs && at <= nowMs)) return;
    const visit =
      event.sessionId ||
      (event.orderId && (visitByOrder.get(event.orderId) ?? event.orderId)) ||
      `sem-visita-${index}`;
    visits.get(event.type)?.add(visit);
  });

  return {
    windowDays: days,
    steps: FUNNEL_STEPS.map((step) => ({ step, visits: visits.get(step)?.size ?? 0 })),
  };
}

export async function getSalesFunnel(days: number): Promise<SalesFunnel> {
  const now = new Date();
  return computeSalesFunnel((await readWindowKpiData(days, now)).events, now, days);
}
