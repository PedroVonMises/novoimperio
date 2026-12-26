import { formatBrl } from '../format';
import type { AdminOrderDto } from '../types';

function alertsFor(order: AdminOrderDto): string[] {
  const alerts: string[] = [];
  const dispute = order.paymentDispute;
  if (dispute?.kind === 'CHARGEBACK_REQUESTED') alerts.push('Compra contestada no cartão');
  if (dispute?.kind === 'CHARGEBACK_DISPUTE') alerts.push('Contestação em análise');
  if (dispute?.kind === 'PARTIAL_REFUND') {
    const amount = dispute.refundedBrl ? ` de ${formatBrl(dispute.refundedBrl)}` : '';
    alerts.push(`Estorno parcial${amount}`);
  }
  if (order.stockIssue === 'SHORTAGE') alerts.push('Pago sem estoque');
  if (order.stockIssue === 'UNCONFIRMED') alerts.push('Conferir baixa no estoque');
  if (order.paidAfterCancel) alerts.push('Pago após cancelamento');
  if (order.chargeCancelPending) alerts.push('Cobrança ainda aberta');
  if (order.stockReturnPending) alerts.push('Estoque não devolvido');
  if (order.cancelReason === 'SOLD_OUT') alerts.push('Esgotou antes do pagamento');
  if (order.deliveredAt) {
    alerts.push(order.status === 'PAID' ? 'Entregue' : 'Cancelado depois de entregue');
  }
  return alerts;
}

/** Avisos que a diretoria precisa ver junto do status do pedido. */
export function AdminOrderAlerts({ order }: { order: AdminOrderDto }) {
  const alerts = alertsFor(order);
  if (alerts.length === 0) return null;
  return (
    <ul className="admin-order-alerts" aria-label="Avisos do pedido">
      {alerts.map((alert) => (
        <li key={alert}>{alert}</li>
      ))}
    </ul>
  );
}
