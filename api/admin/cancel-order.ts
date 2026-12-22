import {
  getAdminConfigStatus,
  readAdminSessionFromRequest,
} from '../_lib/adminAuth.js';
import { asaasProvider, cancelAsaasCharge } from '../_lib/gateways/asaas.js';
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
import { recordAudit } from '../_lib/auditLog.js';
import { returnOrderStock } from '../_lib/orderStock.js';
import {
  getOrderRecord,
  patchOrderRecord,
  updateOrderStatus,
  type OrderRecord,
} from '../_lib/orderStore.js';
import { checkRateLimit } from '../_lib/rateLimit.js';

interface CancelOrderBody {
  orderId?: unknown;
}

const MAX_ORDER_ID_LENGTH = 128;

/** `unsupported`: o provedor não permite encerrar a cobrança pela API. */
type ChargeOutcome = 'cancelled' | 'failed' | 'unsupported' | 'none' | 'paid';

async function closeCharge(order: OrderRecord): Promise<ChargeOutcome> {
  if (!order.providerChargeId) return 'none';
  if (order.provider !== 'asaas') return 'unsupported';
  try {
    if (await cancelAsaasCharge(order.providerChargeId, order.method)) return 'cancelled';
  } catch (error) {
    console.error(
      '[admin/cancel-order] Falha ao cancelar cobranca no Asaas:',
      error instanceof Error ? error.message : error,
    );
  }
  // O Asaas recusa excluir cobrança já excluída ou já paga: consulta para saber qual é o caso.
  try {
    const { status } = await asaasProvider.getChargeStatus(order.providerChargeId);
    if (status === 'CANCELLED') return 'cancelled';
    if (status === 'PAID') return 'paid';
  } catch {
    // Asaas fora do ar: fica registrado como falha para tentar de novo.
  }
  return 'failed';
}

/**
 * POST /api/admin/cancel-order
 *
 * Cancels a single order from the admin dashboard:
 * - blocks PAID orders (revenue already confirmed) and is idempotent for CANCELLED ones;
 * - cancels the pending Asaas charge; a failure never blocks the local cancellation, but is
 *   stored on the order (`chargeCancelPending`) and can be retried by calling this route again;
 * - releases the inventory reservation (`stockReturnPending` when that fails);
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

    const wasCancelled = existing.status === 'CANCELLED';
    if (wasCancelled && !existing.chargeCancelPending && !existing.stockReturnPending) {
      res.status(200).json({
        orderId: existing.orderId,
        protocol: existing.protocol,
        status: 'CANCELLED',
        alreadyCancelled: true,
        chargeOutcome: 'none',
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

    const chargeOutcome: ChargeOutcome =
      wasCancelled && !existing.chargeCancelPending ? 'none' : await closeCharge(existing);
    if (chargeOutcome === 'paid') {
      res.status(409).json({
        error:
          'Esta cobranca acabou de ser paga no Asaas. O pedido sera atualizado em instantes; para desfazer, estorne no provedor.',
      });
      return;
    }
    const providerCancelled = chargeOutcome === 'cancelled';

    const cancelled = await updateOrderStatus({ orderId: existing.orderId }, 'CANCELLED');
    const updated =
      cancelled &&
      (await patchOrderRecord(cancelled.orderId, {
        chargeCancelPending: chargeOutcome === 'failed' ? true : undefined,
      }));
    if (!updated) {
      res.status(404).json({ error: 'Pedido nao encontrado.' });
      return;
    }

    const stockReturned = await returnOrderStock(updated);
    const reservationReleased = Boolean(updated.reservationId) && stockReturned;

    await recordAudit({
      operator: session.operator,
      action: 'ORDER_CANCELLED',
      protocol: updated.protocol,
      ...(chargeOutcome === 'failed' ? { detail: 'cobrança não encerrada no Asaas' } : {}),
    });

    console.info('[admin/cancel-order] Pedido cancelado', {
      orderId: updated.orderId,
      protocol: updated.protocol,
      operator: session.operator,
      provider: updated.provider,
      chargeOutcome,
      reservationReleased,
    });

    res.status(200).json({
      orderId: updated.orderId,
      protocol: updated.protocol,
      status: 'CANCELLED',
      alreadyCancelled: wasCancelled,
      chargeOutcome,
      providerCancelled,
      reservationReleased,
      stockReturnFailed: !stockReturned,
      updatedAt: updated.updatedAt,
    });
  } catch (error) {
    failInternal(res, 'admin/cancel-order', error, 'Erro ao cancelar o pedido.');
  }
}
