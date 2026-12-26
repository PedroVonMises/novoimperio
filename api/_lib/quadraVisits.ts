import { randomUUID } from 'node:crypto';
import type { QuadraVisit, QuadraVisitRequest } from '../../shared/quadraVisit.js';
import { isProduction } from './env.js';
import { hasRedisConfig, redisCommand, redisPipeline } from './redis.js';

const RETENTION_DAYS_AFTER_MONTH = 90;
const MAX_PER_MONTH = 2000;

const localMonths = new Map<string, QuadraVisit[]>();

export function resetQuadraVisitsForTests(): void {
  localMonths.clear();
}

const monthKey = (month: string): string => `ni:quadra:visits:${month}`;

/** Os contatos saem do banco 90 dias depois do fim do mês da visita. */
function secondsToKeep(month: string): number {
  const [year, monthNumber] = month.split('-').map(Number);
  const deadline = Date.UTC(year, monthNumber, 1 + RETENTION_DAYS_AFTER_MONTH);
  return Math.ceil((deadline - Date.now()) / 1000);
}

export async function saveQuadraVisit(request: QuadraVisitRequest): Promise<void> {
  const visit: QuadraVisit = {
    id: randomUUID(),
    ...request,
    createdAt: new Date().toISOString(),
  };
  const month = visit.date.slice(0, 7);

  if (!hasRedisConfig()) {
    if (isProduction()) throw new Error('Redis ausente: a visita não pode ser registrada.');
    localMonths.set(month, [...(localMonths.get(month) ?? []), visit]);
    return;
  }

  const results = await redisPipeline([
    ['RPUSH', monthKey(month), JSON.stringify(visit)],
    ['LTRIM', monthKey(month), 0, MAX_PER_MONTH - 1],
    ['EXPIRE', monthKey(month), secondsToKeep(month)],
  ]);
  if (!results) throw new Error('Falha ao gravar a visita no Redis.');
  if (Number(results[0]) > MAX_PER_MONTH) throw new Error('Limite de visitas do mês atingido.');
}

async function readMonth(month: string): Promise<QuadraVisit[]> {
  if (!hasRedisConfig()) return localMonths.get(month) ?? [];
  const res = await redisCommand(['LRANGE', monthKey(month), 0, -1]);
  if (!res.ok || !Array.isArray(res.result)) throw new Error('Falha ao ler as visitas no Redis.');
  return res.result.map((raw) => JSON.parse(String(raw)) as QuadraVisit);
}

/** Visitas do mês (AAAA-MM). Quem pediu o mesmo dia de novo aparece só com o último pedido. */
export async function listQuadraVisits(month: string): Promise<QuadraVisit[]> {
  const latest = new Map<string, QuadraVisit>();
  for (const visit of await readMonth(month)) {
    latest.set(`${visit.date}:${visit.whatsapp}`, visit);
  }
  return [...latest.values()].sort((a, b) =>
    `${a.date}${a.hour}`.localeCompare(`${b.date}${b.hour}`),
  );
}
