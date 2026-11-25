import { getEnv } from '../_lib/env.js';
import { getAnalyticsSummary } from '../_lib/kpiStore.js';

interface ServerlessReq {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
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
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  const adminKey = getEnv('ADMIN_API_KEY');
  if (adminKey) {
    const xAdminKey = readHeader(req.headers, 'x-admin-key')?.trim();
    const authHeader = readHeader(req.headers, 'authorization') ?? '';
    const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (xAdminKey !== adminKey && bearerToken !== adminKey) {
      res.status(401).json({ error: 'Chave administrativa invalida.' });
      return;
    }
  }

  const rawWindow = req.query?.windowDays;
  const windowParam = Array.isArray(rawWindow) ? rawWindow[0] : rawWindow;
  const parsedWindow = Number(windowParam ?? 7);
  const windowDays =
    Number.isFinite(parsedWindow) && parsedWindow >= 1
      ? Math.min(90, Math.trunc(parsedWindow))
      : 7;

  try {
    const summary = await getAnalyticsSummary(windowDays);
    res.status(200).json(summary);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro ao consultar resumo KPI.';
    res.status(500).json({ error: message });
  }
}
