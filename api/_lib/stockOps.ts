import {
  COSTUME_CATALOG_PRICING,
  getAlaAvailableSizes,
  type CostumeAlaId,
} from '../../shared/costumeCatalog.js';
import { recordAudit } from './auditLog.js';
import { refuse, type ActionResult } from './delivery.js';
import { adjustStockQuantity } from './inventoryStore.js';
import { settlePaidOrderStock } from './orderStock.js';
import {
  acquireIdempotencyLock,
  getOrderRecord,
  patchOrderRecord,
  releaseIdempotencyLock,
} from './orderStore.js';
import { getReconciledStockSnapshot } from './stockSnapshot.js';

const MAX_ADJUSTMENT = 500;

export interface AlaStock {
  alaId: string;
  code: string;
  title: string;
  /** `available`: livre para venda. `held`: guardado para quem está pagando. */
  sizes: Array<{ size: string; available: number; held: number }>;
}

export async function listStock(): Promise<AlaStock[]> {
  const { byAla } = await getReconciledStockSnapshot();
  return (Object.keys(COSTUME_CATALOG_PRICING) as CostumeAlaId[]).map((alaId) => ({
    alaId,
    code: COSTUME_CATALOG_PRICING[alaId].code,
    title: COSTUME_CATALOG_PRICING[alaId].title,
    sizes: getAlaAvailableSizes(alaId).map((size) => {
      const available = byAla[alaId].availableBySize[size];
      return { size, available, held: byAla[alaId].remainingBySize[size] - available };
    }),
  }));
}

export async function adjustStock(
  input: Record<string, unknown>,
  operator: string,
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const { alaId, size, delta } = input;
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (typeof alaId !== 'string' || typeof size !== 'string') {
    return { ok: false, status: 400, error: 'Informe a ala e o tamanho.' };
  }
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta as number) > MAX_ADJUSTMENT) {
    return { ok: false, status: 400, error: `Informe um numero inteiro de ate ${MAX_ADJUSTMENT}, diferente de zero.` };
  }
  if (reason.length < 3 || reason.length > 120) {
    return { ok: false, status: 400, error: 'Informe o motivo, com 3 a 120 caracteres.' };
  }

  const units = delta as number;
  const result = await adjustStockQuantity(alaId, size, units);
  if (!result.ok) return { ok: false, status: 409, error: result.error ?? 'Ajuste recusado.' };

  const ala = COSTUME_CATALOG_PRICING[alaId as CostumeAlaId];
  await recordAudit({
    operator,
    action: 'STOCK_ADJUSTED',
    detail: `${ala.code} ${ala.title}, ${size}: ${units > 0 ? '+' : ''}${units}. ${reason}`,
  });
  return { ok: true };
}

/** Tenta de novo a baixa de um pedido pago, por exemplo depois de repor o estoque. */
export async function retryOrderStock(orderId: string, operator: string): Promise<ActionResult> {
  const order = await getOrderRecord(orderId);
  if (!order) return refuse(404, 'Pedido nao encontrado.');
  if (order.status !== 'PAID' || !order.stockIssue) return { ok: true, order };

  await settlePaidOrderStock(order);
  const updated = (await getOrderRecord(orderId)) ?? order;
  if (updated.stockIssue) {
    return refuse(409, 'A baixa ainda nao foi possivel. Confira se ha unidades desse tamanho.');
  }
  await recordAudit({ operator, action: 'STOCK_SETTLED', protocol: order.protocol });
  return { ok: true, order: updated };
}

/** A diretoria resolveu fora do sistema; `settlePaidOrderStock` não volta a avisar. */
export async function resolveOrderStock(orderId: string, operator: string): Promise<ActionResult> {
  const lockKey = `settle:${orderId}`;
  if (!(await acquireIdempotencyLock(lockKey))) {
    return refuse(409, 'Este pedido esta sendo atualizado. Tente de novo.');
  }
  try {
    const order = await getOrderRecord(orderId);
    if (!order) return refuse(404, 'Pedido nao encontrado.');
    if (order.status !== 'PAID' || (!order.stockIssue && !order.paidAfterCancel)) {
      return { ok: true, order };
    }
    const updated = await patchOrderRecord(orderId, {
      stockIssue: undefined,
      paidAfterCancel: undefined,
      stockResolvedAt: new Date().toISOString(),
    });
    if (!updated) return refuse(404, 'Pedido nao encontrado.');
    await recordAudit({ operator, action: 'STOCK_RESOLVED', protocol: order.protocol });
    return { ok: true, order: updated };
  } finally {
    await releaseIdempotencyLock(lockKey);
  }
}
