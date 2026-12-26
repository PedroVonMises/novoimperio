import { useState } from 'react';
import { Ban, History, RotateCcw } from 'lucide-react';
import { formatBrl, formatDateTime, PROVIDER_LABEL } from '../format';
import type { AdminOrderDto } from '../types';
import { AdminMethodBadge } from './AdminMethodBadge';
import { AdminOrderAlerts } from './AdminOrderAlerts';

interface AdminCancelledOrdersProps {
  orders: readonly AdminOrderDto[];
  totalCancelledCount: number;
  maskCpfs: boolean;
  onRetryCancel: (orderId: string) => Promise<void>;
}

/**
 * Separate list for cancelled transactions. They are intentionally excluded from every
 * analytical aggregate (KPIs, charts, daily sales) and kept apart from the active lists
 * (Pagos, Pendentes and Vencidos).
 */
export function AdminCancelledOrders({
  orders,
  totalCancelledCount,
  maskCpfs,
  onRetryCancel,
}: AdminCancelledOrdersProps) {
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<{ orderId: string; message: string } | null>(null);

  const handleRetry = async (orderId: string): Promise<void> => {
    setRetryingId(orderId);
    setRetryError(null);
    try {
      await onRetryCancel(orderId);
    } catch (error) {
      setRetryError({
        orderId,
        message: error instanceof Error ? error.message : 'Não foi possível concluir. Tente de novo.',
      });
    } finally {
      setRetryingId(null);
    }
  };

  const totalAmount = orders.reduce(
    (sum, order) => sum + (Number.isFinite(order.amountBrl) ? order.amountBrl : 0),
    0,
  );

  return (
    <section
      id="admin-pedidos-cancelados"
      className="admin-panel admin-cancelled-section"
      aria-labelledby="admin-cancelled-heading"
    >
      <header className="admin-panel__head admin-panel__head--split">
        <div>
          <div className="admin-panel__title-row">
            <History size={18} aria-hidden="true" />
            <h2 id="admin-cancelled-heading" className="admin-panel__title">
              Transações canceladas
            </h2>
          </div>
          <p className="admin-muted">
            Exibindo <strong>{orders.length}</strong> de <strong>{totalCancelledCount}</strong>{' '}
            transações canceladas no período. Elas ficam separadas da lista de pedidos ativos
            (Pagos, Pendentes e Vencidos) e não entram nos indicadores
            financeiros nem nos gráficos de receita, pagamento ou alas.
          </p>
        </div>
        {orders.length > 0 && (
          <p className="admin-cancelled-total" aria-label="Valor total cancelado no período">
            <Ban size={15} aria-hidden="true" />
            <span>
              Total cancelado: <strong>{formatBrl(totalAmount)}</strong>
            </span>
          </p>
        )}
      </header>

      {orders.length === 0 ? (
        <p className="admin-empty-inline">
          Nenhuma transação cancelada para os filtros atuais.
        </p>
      ) : (
        <div
          className="admin-table-scroll"
          role="region"
          aria-label="Tabela de transações canceladas"
        >
          <table role="table" className="admin-table admin-table--cards admin-table--orders admin-table--cancelled">
            <thead role="rowgroup">
              <tr role="row">
                <th role="columnheader" scope="col">Protocolo</th>
                <th role="columnheader" scope="col">Data/Hora</th>
                <th role="columnheader" scope="col">Comprador</th>
                <th role="columnheader" scope="col">CPF</th>
                <th role="columnheader" scope="col">Pagamento</th>
                <th role="columnheader" scope="col">Status</th>
                <th role="columnheader" scope="col">Fantasias</th>
                <th role="columnheader" scope="col">Valor</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {orders.map((order) => {
                const displayCpf = maskCpfs
                  ? order.buyer.cpfMasked
                  : order.buyer.cpfFormatted || order.buyer.cpf || 'Não registrado';

                return (
                  <tr role="row" key={order.orderId}>
                    <td role="cell" data-label="Protocolo">
                      <span className="admin-mono admin-protocol-code">{order.protocol}</span>
                    </td>
                    <td role="cell" data-label="Data/Hora" className="admin-mono admin-nowrap">{formatDateTime(order.createdAt)}</td>
                    <td role="cell" data-label="Comprador">
                      <div className="admin-buyer-cell">
                        <strong className="admin-buyer-name">{order.buyer.name}</strong>
                        {order.buyer.whatsapp && (
                          <span className="admin-buyer-contact">{order.buyer.whatsapp}</span>
                        )}
                      </div>
                    </td>
                    <td role="cell" data-label="CPF" className="admin-mono admin-nowrap">{displayCpf}</td>
                    <td role="cell" data-label="Pagamento">
                      <AdminMethodBadge method={order.method} installments={order.installments} />
                    </td>
                    <td role="cell" data-label="Status">
                      <span className="admin-status-chip admin-status-chip--cancelled">
                        Cancelado
                      </span>
                      <AdminOrderAlerts order={order} />
                      {(order.chargeCancelPending || order.stockReturnPending) && (
                        <button
                          type="button"
                          className="admin-details-btn"
                          aria-label={`Tentar de novo o cancelamento do pedido ${order.protocol}`}
                          disabled={retryingId === order.orderId}
                          onClick={() => void handleRetry(order.orderId)}
                        >
                          <RotateCcw size={15} aria-hidden="true" />
                          <span>
                            {retryingId === order.orderId ? 'Tentando...' : 'Tentar de novo'}
                          </span>
                        </button>
                      )}
                      {retryError?.orderId === order.orderId && (
                        <span className="admin-cancel-error" role="alert">
                          {retryError.message}
                        </span>
                      )}
                    </td>
                    <td role="cell" data-label="Fantasias">
                      <div className="admin-items-summary">
                        <span>
                          <strong>{order.totalQuantity}</strong>{' '}
                          {order.totalQuantity === 1 ? 'fantasia' : 'fantasias'}
                        </span>
                        <span className="admin-muted">
                          {PROVIDER_LABEL[order.provider]} · {order.description}
                        </span>
                      </div>
                    </td>
                    <td role="cell" data-label="Valor" className="admin-nowrap">
                      <strong className="admin-mono">{formatBrl(order.amountBrl)}</strong>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
