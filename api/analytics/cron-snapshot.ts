import { getEnv } from '../_lib/env.js';
import { computeKpiMetrics, readAllKpiData, saveSnapshot } from '../_lib/kpiStore.js';

interface ServerlessReq {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface ServerlessRes {
  status(code: number): ServerlessRes;
  json(payload: unknown): void;
}

function readHeader(
  headers: Record<string, string | string[] | undefined> | undefined,
  name: string,
): string | undefined {
  if (!headers) return undefined;
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) {
      return Array.isArray(v) ? v[0] : v;
    }
  }
  return undefined;
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  const cronSecret = getEnv('CRON_SECRET');
  if (cronSecret) {
    const authHeader = readHeader(req.headers, 'authorization') ?? '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (token !== cronSecret) {
      res.status(401).json({ error: 'Token CRON_SECRET invalido.' });
      return;
    }
  }

  try {
    const data = await readAllKpiData();
    const snapshot = computeKpiMetrics(data.events, new Date(), 7);
    await saveSnapshot(snapshot);
    res.status(200).json({ ok: true, snapshot });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro ao gerar snapshot KPI.';
    res.status(500).json({ error: message });
  }
}
