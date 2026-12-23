import { AMIGOS_MAGIC_ALA_ID, isAlaActive } from '../../shared/costumeCatalog.js';
import {
  clientIp,
  noStore,
  parseJsonBody,
  type ServerlessReq,
  type ServerlessRes,
} from '../_lib/http.js';
import { isValidAmigosMagicToken, readMagicTokenFromRequest } from '../_lib/magicLink.js';
import { checkRateLimit } from '../_lib/rateLimit.js';

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  noStore(res);

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  // Rate limit magic-link validation attempts: max 20 per IP every 5 minutes
  const rl = await checkRateLimit('magic_access', clientIp(req), 20, 300);
  if (!rl.allowed) {
    res.status(429).json({
      ok: false,
      error: 'Muitas tentativas de validacao. Aguarde alguns minutos e tente novamente.',
    });
    return;
  }

  const parsed = req.body ? parseJsonBody(req.body) : null;
  const body = parsed as { magicToken?: unknown; token?: unknown } | null;
  const token =
    readMagicTokenFromRequest(req, body) ??
    (body && typeof body.token === 'string' ? body.token.trim() : undefined);

  if (!isAlaActive(AMIGOS_MAGIC_ALA_ID)) {
    res.status(403).json({
      ok: false,
      error:
        'Os links exclusivos da Ala Amigos do Império estão pausados no momento. Novas compras pelo site (Pix e Cartão) estão temporariamente indisponíveis — fale com a equipe no WhatsApp oficial.',
    });
    return;
  }

  if (!isValidAmigosMagicToken(token)) {
    res.status(403).json({
      ok: false,
      error:
        'Link exclusivo invalido ou renovado. Solicite o link oficial pelo WhatsApp da Novo Imperio.',
    });
    return;
  }

  res.status(200).json({
    ok: true,
    alaId: AMIGOS_MAGIC_ALA_ID,
  });
}
