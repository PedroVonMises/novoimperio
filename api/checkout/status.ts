import { getPaymentProvider } from '../_lib/gateways/index.js';

interface ServerlessReq {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface ServerlessRes {
  status(code: number): ServerlessRes;
  json(payload: unknown): void;
}

export default async function handler(req: ServerlessReq, res: ServerlessRes) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Método não permitido.' });
    return;
  }

  const rawId = req.query?.chargeId;
  const chargeId = Array.isArray(rawId) ? rawId[0] : rawId;

  if (!chargeId) {
    res.status(400).json({ error: 'chargeId obrigatório.' });
    return;
  }

  try {
    const provider = getPaymentProvider();
    const status = await provider.getChargeStatus(chargeId);
    res.status(200).json(status);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro ao consultar pagamento.';
    res.status(500).json({ error: message });
  }
}
