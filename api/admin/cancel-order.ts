import {
  getAdminConfigStatus,
  readAdminSessionFromRequest,
} from '../_lib/adminAuth.js';
import { cancelAsaasCharge } from '../_lib/gateways/asaas.js';
import {
  clientIp,
  failInternal,
  isTrustedSameOrigin,
  noStorePrivate,
  parseJsonBody,
  rejectQueryCredentials,
  type ServerlessReq,
  type ServerlessRes,
} from '../_lib/http.js';
import { releaseReservation, restockConfirmedReservation } from '../_lib/inventoryStore.js';
import { getOrderRecord, updateOrderStatus } from '../_lib/orderStore.js';
import { checkRateLimit } from '../_lib/rateLimit.js';

interface CancelOrderBody {
  orderId?: unknown;
}

const MAX_ORDER_ID_LENGTH = 128;

/**
 * POST /api/admin/cancel-order
 *
 * Cancels a single order from the admin dashboard:
 * - blocks PAID orders (revenue already confirmed) and is idempotent for CANCELLED ones;
 * - best-effort cancels the pending Asaas charge so its Pix/boleto can no longer be paid;
 * - releases the inventory reservation so the costume returns to the public stock;
 * - persists status CANCELLED, which removes the order from every analytical aggregate
 *   and moves it to the separate "Transações canceladas" list.
 */
export default async function handler(req: ServerlessReq, res: ServerlessRes): Promise<void> {
  noStorePrivate(res);

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Metodo nao permitido.' });
    return;
  }

  if (rejectQueryCredentials(req)) {
    res.status(401).json({ error: 'Credenciais na URL nao sao permitidas.' });
    return;
  }

  const rl = await checkRateLimit('admin_cancel_order', clientIp(req), 30, 60);
  if (!rl.allowed) {
    const retryAfterSeconds = Math.max(1, Math.ceil((rl.resetAtMs - Date.now()) / 1000));
    res.setHeader?.('Retry-After', String(retryAfterSeconds));
    res.status(429).json({
      error: 'Muitos cancelamentos em sequencia. Aguarde um momento.',
      retryAfterSeconds,
    });
    return;
  }

  const config = getAdminConfigStatus();
  if (!config.configured) {
    res.status(503).json({ error: config.reason });
    return;
  }

  if (!isTrustedSameOrigin(req)) {
    res.status(403).json({ error: 'Origem da requisicao nao autorizada.' });
    return;
  }

  const session = await readAdminSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Sessao administrativa invalida ou expirada.' });
    return;
  }

  const parsed = parseJsonBody(req.body);
  if (!parsed) {
    res.status(400).json({ error: 'Corpo da requisicao invalido.' });
    return;
  }

  const body = parsed as CancelOrderBody;
  const orderId =
    typeof body.orderId === 'string' ? body.orderId.trim().slice(0, MAX_ORDER_ID_LENGTH) : '';
  if (!orderId) {
    res.status(400).json({ error: 'orderId obrigatorio.' });
    return;
  }

  try {
    const existing = await getOrderRecord(orderId);
    if (!existing) {
      res.status(404).json({ error: 'Pedido nao encontrado.' });
      return;
    }

    if (existing.status === 'CANCELLED') {
      res.status(200).json({
        orderId: existing.orderId,
        protocol: existing.protocol,
        status: 'CANCELLED',
        alreadyCancelled: true,
        providerCancelled: false,
        reservationReleased: false,
        updatedAt: existing.updatedAt,
      });
      return;
    }

    if (existing.status === 'PAID') {
      res.status(409).json({
        error:
          'Pedido com pagamento confirmado nao pode ser cancelado por esta acao. Estorne no provedor antes.',
      });
      return;
    }

    // Best-effort provider cancellation: never block the local cancellation if Asaas is unreachable.
    let providerCancelled = false;
    if (existing.provider === 'asaas' && existing.providerChargeId) {
      try {
        providerCancelled = await cancelAsaasCharge(existing.providerChargeId);
      } catch (error) {
        console.error(
          '[admin/cancel-order] Falha ao cancelar cobranca no Asaas:',
          error instanceof Error ? error.message : error,
        );
      }
    }

    const updated = await updateOrderStatus({ orderId: existing.orderId }, 'CANCELLED');
    if (!updated) {
      res.status(404).json({ error: 'Pedido nao encontrado.' });
      return;
    }

    let reservationReleased = false;
    if (updated.reservationId) {
      try {
        const released = await releaseReservation(updated.reservationId);
        // A confirmed reservation cannot be released: its units already left the stock.
        const settled = released.ok
          ? released
          : await restockConfirmedReservation(updated.reservationId);
        reservationReleased = settled.ok;
      } catch (error) {
        console.error(
          '[admin/cancel-order] Falha ao liberar reserva de estoque:',
          error instanceof Error ? error.message : error,
        );
      }
    }

    console.info('[admin/cancel-order] Pedido cancelado', {
      orderId: updated.orderId,
      protocol: updated.protocol,
      operator: session.operator,
      provider: updated.provider,
      providerCancelled,
      reservationReleased,
    });

    res.status(200).json({
      orderId: updated.orderId,
      protocol: updated.protocol,
      status: 'CANCELLED',
      alreadyCancelled: false,
      providerCancelled,
      reservationReleased,
      updatedAt: updated.updatedAt,
    });
  } catch (error) {
    failInternal(res, 'admin/cancel-order', error, 'Erro ao cancelar o pedido.');
  }
}
