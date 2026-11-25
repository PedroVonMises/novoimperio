import { SERVER_ALA_CATALOG, VALID_SIZES } from '../_lib/catalog.js';
import { getPaymentProvider } from '../_lib/gateways/index.js';
import type { PaymentMethod } from '../_lib/gateways/types.js';

interface ServerlessReq {
  method?: string;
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

  try {
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) as {
      alaId?: string;
      size?: string;
      quantity?: number;
      paymentMethod?: PaymentMethod;
      installments?: number;
      buyer?: {
        name?: string;
        cpf?: string;
        whatsapp?: string;
        email?: string;
      };
    };

    const ala = body.alaId ? SERVER_ALA_CATALOG[body.alaId] : undefined;
    if (!ala) {
      res.status(400).json({ error: 'Ala inválida ou não encontrada.' });
      return;
    }

    const size = body.size && VALID_SIZES.has(body.size) ? body.size : null;
    if (!size) {
      res.status(400).json({ error: 'Tamanho da fantasia inválido.' });
      return;
    }

    const quantity = Number(body.quantity ?? 1);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 4) {
      res.status(400).json({ error: 'Quantidade permitida: entre 1 e 4 fantasias.' });
      return;
    }

    const method: PaymentMethod =
      body.paymentMethod === 'CREDIT_CARD' || body.paymentMethod === 'BOLETO'
        ? body.paymentMethod
        : 'PIX';

    const installments = Math.min(3, Math.max(1, Number(body.installments ?? 1)));
    const buyerName = String(body.buyer?.name ?? '').trim();
    const buyerCpf = String(body.buyer?.cpf ?? '').replace(/\D/g, '');
    const buyerWhatsapp = String(body.buyer?.whatsapp ?? '').replace(/\D/g, '');

    if (buyerName.length < 3 || buyerCpf.length !== 11 || buyerWhatsapp.length < 10) {
      res.status(400).json({ error: 'Dados do desfilante incompletos (nome, CPF e WhatsApp).' });
      return;
    }

    // Authoritative server-side total calculation (prevents client price tampering)
    const amountBrl = ala.priceBrl * quantity;
    const protocol = `NI2027-${Math.floor(1000 + Math.random() * 9000)}`;
    const orderId = `order_${Date.now()}_${protocol}`;

    const provider = getPaymentProvider();
    const charge = await provider.createCharge({
      orderId,
      protocol,
      description: `${quantity}x ${ala.code} ${ala.title} (Tam. ${size})`,
      amountBrl,
      method,
      installments,
      buyer: {
        name: buyerName,
        cpf: buyerCpf,
        whatsapp: buyerWhatsapp,
        email: body.buyer?.email,
      },
    });

    res.status(200).json(charge);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro interno ao gerar cobrança.';
    res.status(500).json({ error: message });
  }
}
