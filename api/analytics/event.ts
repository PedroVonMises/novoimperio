import { sanitizeReferralCode } from '../_lib/catalog.js';
import { appendKpiEvent, VALID_KPI_EVENT_TYPES, type KpiEventType } from '../_lib/kpiStore.js';

interface ServerlessReq {
  method?: string;
  body?: unknown;
}

interface ServerlessRes {
  status(code: number): ServerlessRes;
  json(payload: unknown): void;
}

const PII_KEYS = new Set([
  'cpf',
  'email',
  'whatsapp',
  'phone',
  'phonedigits',
  'name',
  'buyername',
  'buyer',
  'participantname',
]);

function sanitizeSafeToken(raw: unknown, maxLen = 64): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw
    .trim()
    .replace(/[^A-Za-z0-9_.:-]/g, '')
    .slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : undefined;
}

function sanitizeMetadata(raw: Record<string, unknown>): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  const excluded = new Set([
    'event',
    'type',
    'timestamp',
    'sessionId',
    'orderId',
    'paymentMethod',
    'quantity',
    'amountBrl',
    'referralCode',
    'leadHash',
    'alaId',
    'metadata',
  ]);

  for (const [key, val] of Object.entries(raw)) {
    if (excluded.has(key) || PII_KEYS.has(key.toLowerCase())) continue;
    if (typeof val === 'string') {
      out[key] = val.replace(/[<>]/g, '').trim().slice(0, 120);
    } else if (typeof val === 'number' && Number.isFinite(val)) {
      out[key] = val;
    } else if (typeof val === 'boolean') {
      out[key] = val;
    }
  }

  if (raw.metadata && typeof raw.metadata === 'object' && !Array.isArray(raw.metadata)) {
    for (const [key, val] of Object.entries(raw.metadata as Record<string, unknown>)) {
      if (PII_KEYS.has(key.toLowerCase())) continue;
      if (typeof val === 'string') {
        out[key] = val.replace(/[<>]/g, '').trim().slice(0, 120);
      } else if (typeof val === 'number' && Number.isFinite(val)) {
        out[key] = val;
      } else if (typeof val === 'boolean') {
        out[key] = val;
      }
    }
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  let body: Record<string, unknown>;
  try {
    const parsed = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      res.status(400).json({ error: 'Corpo da requisicao invalido.' });
      return;
    }
    body = parsed as Record<string, unknown>;
  } catch {
    res.status(400).json({ error: 'JSON invalido na requisicao.' });
    return;
  }

  const rawEventType =
    typeof body.event === 'string'
      ? body.event.trim()
      : typeof body.type === 'string'
        ? body.type.trim()
        : '';

  if (!VALID_KPI_EVENT_TYPES.has(rawEventType as KpiEventType)) {
    res.status(400).json({ error: 'Tipo de evento KPI invalido.' });
    return;
  }

  const rawTimestamp = typeof body.timestamp === 'string' ? body.timestamp : '';
  const parsedTs = rawTimestamp ? Date.parse(rawTimestamp) : NaN;
  const timestamp = Number.isFinite(parsedTs)
    ? new Date(parsedTs).toISOString()
    : new Date().toISOString();

  const quantity =
    typeof body.quantity === 'number' && Number.isFinite(body.quantity) && body.quantity > 0
      ? Math.min(100, Math.trunc(body.quantity))
      : undefined;

  const amountBrl =
    typeof body.amountBrl === 'number' && Number.isFinite(body.amountBrl) && body.amountBrl >= 0
      ? Math.round(body.amountBrl * 100) / 100
      : undefined;

  try {
    await appendKpiEvent({
      type: rawEventType as KpiEventType,
      timestamp,
      sessionId: sanitizeSafeToken(body.sessionId, 64),
      orderId: sanitizeSafeToken(body.orderId, 80),
      paymentMethod: sanitizeSafeToken(body.paymentMethod, 24),
      quantity,
      amountBrl,
      referralCode: sanitizeReferralCode(body.referralCode),
      leadHash: sanitizeSafeToken(body.leadHash, 64),
      alaId: sanitizeSafeToken(body.alaId, 48),
      metadata: sanitizeMetadata(body),
    });

    res.status(200).json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro ao registrar evento KPI.';
    res.status(500).json({ error: message });
  }
}
