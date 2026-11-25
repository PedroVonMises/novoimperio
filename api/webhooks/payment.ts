import { getPaymentProvider } from '../_lib/gateways/index.js';

interface ServerlessReq {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ServerlessRes {
  status(code: number): ServerlessRes;
  json(payload: unknown): void;
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Método não permitido.' });
    return;
  }

  const provider = getPaymentProvider();
  const payload = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;

  if (!provider.verifyWebhook(req.headers, payload)) {
    res.status(401).json({ error: 'Assinatura de webhook inválida.' });
    return;
  }

  // Persist confirmed payment to your chosen order ledger (Supabase / Turso / Sheets) here.
  res.status(200).json({ received: true, provider: provider.name });
}
