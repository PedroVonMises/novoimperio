import { randomUUID } from 'node:crypto';
import { hasRedisConfig, redisCommand, redisPipeline } from './redis.js';

export type AuditAction =
  | 'LOGIN'
  | 'ORDER_CANCELLED'
  | 'ORDER_DELIVERED'
  | 'DELIVERY_UNDONE'
  | 'STOCK_SETTLED'
  | 'STOCK_RESOLVED'
  | 'STOCK_ADJUSTED'
  | 'DISPUTE_RESOLVED';

/** Nunca guarde aqui nome, CPF ou contato de quem comprou: o protocolo basta para localizar. */
export interface AuditEntry {
  id: string;
  at: string;
  /** Nome digitado no login; a chave é compartilhada, então não prova quem fez. */
  operator: string;
  action: AuditAction;
  protocol?: string;
  detail?: string;
}

const AUDIT_KEY = 'ni:admin:audit';
const AUDIT_TTL_SECONDS = 365 * 86_400;
const MAX_ENTRIES = 1000;

const localEntries: AuditEntry[] = [];

export function resetAuditLogForTests(): void {
  localEntries.length = 0;
}

/** Registra uma ação já concluída. Se a gravação falhar, a ação continua valendo. */
export async function recordAudit(entry: Omit<AuditEntry, 'id' | 'at'>): Promise<void> {
  const record: AuditEntry = { id: randomUUID(), at: new Date().toISOString(), ...entry };

  if (!hasRedisConfig()) {
    localEntries.unshift(record);
    localEntries.length = Math.min(localEntries.length, MAX_ENTRIES);
    return;
  }

  const saved = await redisPipeline([
    ['LPUSH', AUDIT_KEY, JSON.stringify(record)],
    ['LTRIM', AUDIT_KEY, 0, MAX_ENTRIES - 1],
    ['EXPIRE', AUDIT_KEY, AUDIT_TTL_SECONDS],
  ]);
  if (!saved) console.error('[audit] Falha ao gravar histórico:', record);
}

export async function listAudit(limit = 200): Promise<AuditEntry[]> {
  if (!hasRedisConfig()) return localEntries.slice(0, limit);

  const res = await redisCommand(['LRANGE', AUDIT_KEY, 0, limit - 1]);
  if (!res.ok || !Array.isArray(res.result)) throw new Error('Falha ao ler o histórico no Redis.');
  return res.result.flatMap((raw) => {
    try {
      return [JSON.parse(String(raw)) as AuditEntry];
    } catch {
      return [];
    }
  });
}
