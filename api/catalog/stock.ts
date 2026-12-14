import {
  clientIp,
  failInternal,
  type ServerlessReq,
  type ServerlessRes,
} from '../_lib/http.js';
import { checkRateLimit } from '../_lib/rateLimit.js';
import {
  getReconciledStockSnapshot,
  toPublicCatalogStockDto,
} from '../_lib/stockSnapshot.js';

const RATE_LIMIT_MAX_REQUESTS = 120;
const RATE_LIMIT_WINDOW_SECONDS = 60;
const PUBLIC_CACHE_CONTROL = 'public, max-age=10, s-maxage=15, stale-while-revalidate=30';

/**
 * Public read-only catalog stock endpoint (GET /api/catalog/stock).
 *
 * Security hardening:
 * - Strictly GET only (405 + Allow: GET on other verbs).
 * - Ignores all query parameters, cookies, and auth headers (zero injection / auth surface).
 * - Rate-limited per IP (120 req/min) + CDN s-maxage caching against DoS amplification.
 * - Strict OWASP API3:2023 allowlist DTO: returns ONLY active alas and available counts.
 */
export default async function handler(req: ServerlessReq, res: ServerlessRes): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader?.('Allow', 'GET');
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  const ip = clientIp(req);
  const rl = await checkRateLimit(
    'catalog_stock',
    ip,
    RATE_LIMIT_MAX_REQUESTS,
    RATE_LIMIT_WINDOW_SECONDS,
  );
  if (!rl.allowed) {
    const retryAfterSeconds = Math.max(1, Math.ceil((rl.resetAtMs - Date.now()) / 1000));
    res.setHeader?.('Retry-After', String(retryAfterSeconds));
    res.status(429).json({
      error: 'Muitas consultas de estoque. Aguarde alguns segundos antes de tentar novamente.',
      retryAfterSeconds,
    });
    return;
  }

  try {
    const snapshot = await getReconciledStockSnapshot();
    res.setHeader?.('Cache-Control', PUBLIC_CACHE_CONTROL);
    res.status(200).json(toPublicCatalogStockDto(snapshot));
  } catch (error) {
    failInternal(res, 'catalog/stock', error, 'Erro ao consultar estoque das fantasias.');
  }
}
