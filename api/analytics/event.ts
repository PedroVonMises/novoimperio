import { sanitizeReferralCode } from '../_lib/catalog.js';
import {
  clientIp,
  failInternal,
  noStore,
  parseJsonBody,
  type ServerlessReq,
  type ServerlessRes,
} from '../_lib/http.js';
import {
  appendKpiEvent,
  CLIENT_ALLOWED_KPI_EVENTS,
  VALID_KPI_EVENT_TYPES,
  type KpiEventType,
} from '../_lib/kpiStore.js';
import { saveQuadraVisit } from '../_lib/quadraVisits.js';
import { checkRateLimit } from '../_lib/rateLimit.js';
import { parseQuadraVisit } from '../../shared/quadraVisit.js';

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
  'statustoken',
  'token',
]);

const MAX_METADATA_KEYS = 10;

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
  let count = 0;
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

  const addEntry = (key: string, val: unknown) => {
    if (count >= MAX_METADATA_KEYS) return;
    if (PII_KEYS.has(key.toLowerCase())) return;
    const safeKey = key.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
    if (!safeKey) return;
    if (typeof val === 'string') {
      out[safeKey] = val.replace(/[<>]/g, '').trim().slice(0, 120);
      count += 1;
    } else if (typeof val === 'number' && Number.isFinite(val)) {
      out[safeKey] = val;
      count += 1;
    } else if (typeof val === 'boolean') {
      out[safeKey] = val;
      count += 1;
    }
  };

  for (const [key, val] of Object.entries(raw)) {
    if (excluded.has(key)) continue;
    addEntry(key, val);
  }

  if (raw.metadata && typeof raw.metadata === 'object' && !Array.isArray(raw.metadata)) {
    for (const [key, val] of Object.entries(raw.metadata as Record<string, unknown>)) {
      addEntry(key, val);
    }
  }

  return count > 0 ? out : undefined;
}

/** Recebe `/api/quadra-visit` (rewrite em vercel.json): o plano gratuito não aceita uma 13ª função. */
async function handleQuadraVisit(
  req: ServerlessReq,
  res: ServerlessRes,
  raw: unknown,
): Promise<void> {
  const rl = await checkRateLimit('quadra_visit', clientIp(req), 10, 600);
  if (!rl.allowed) {
    res.status(429).json({ error: 'Muitos pedidos seguidos. Tente novamente em instantes.' });
    return;
  }
  const parsed = parseQuadraVisit(raw);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  try {
    await saveQuadraVisit(parsed.visit);
    res.status(201).json({ ok: true });
  } catch (error) {
    failInternal(res, 'quadra-visit', error, 'Nao foi possivel registrar a visita.');
  }
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  noStore(res);

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  const body = parseJsonBody(req.body);
  if (body?.visit) {
    await handleQuadraVisit(req, res, body.visit);
    return;
  }

  // Rate limit public analytics ingestion: max 120 events per IP per minute
  const rl = await checkRateLimit('analytics_event', clientIp(req), 120, 60);
  if (!rl.allowed) {
    res.status(429).json({ error: 'Muitas requisicoes. Tente novamente em instantes.' });
    return;
  }

  if (!body) {
    res.status(400).json({ error: 'Corpo da requisicao invalido.' });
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

  // Revenue/payment events (charge_created, paid, quadra_lead_converted) are server-only
  if (!CLIENT_ALLOWED_KPI_EVENTS.has(rawEventType as KpiEventType)) {
    res.status(403).json({ error: 'Evento financeiro restrito ao servidor.' });
    return;
  }

  // Always use server timestamp to avoid client backdating/future-dating metrics
  const timestamp = new Date().toISOString();

  const quantity =
    typeof body.quantity === 'number' && Number.isFinite(body.quantity) && body.quantity > 0
      ? Math.min(20, Math.trunc(body.quantity))
      : undefined;

  try {
    await appendKpiEvent({
      type: rawEventType as KpiEventType,
      timestamp,
      sessionId: sanitizeSafeToken(body.sessionId, 64),
      quantity,
      referralCode: sanitizeReferralCode(body.referralCode),
      leadHash: sanitizeSafeToken(body.leadHash, 64),
      alaId: sanitizeSafeToken(body.alaId, 48),
      metadata: sanitizeMetadata(body),
    });

    res.status(200).json({ ok: true });
  } catch (error) {
    failInternal(res, 'analytics/event', error, 'Erro ao registrar evento KPI.');
  }
}
