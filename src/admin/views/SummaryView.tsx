import { AdminSalesCharts } from '../components/AdminSalesCharts';
import { formatBrl } from '../format';
import type { AdminOrdersResponseDto, AdminOrderStatus } from '../types';

interface SummaryViewProps {
  data: AdminOrdersResponseDto;
  statusFilter: '' | AdminOrderStatus;
  onSelectStatus: (status: AdminOrderStatus) => void;
}

/** Indicadores e gráficos do período escolhido. */
export function SummaryView({ data, statusFilter, onSelectStatus }: SummaryViewProps) {
  const { summary } = data;
  return (
    <>
      <section className="admin-kpi-grid" aria-label="Indicadores principais de vendas">
        <article className="admin-kpi-card">
          <div className="admin-kpi-card__head">
            <span className="admin-kpi-card__label">Receita Confirmada</span>
            <span className="admin-status-chip admin-status-chip--paid">Pago</span>
          </div>
          <p className="admin-kpi-card__value">{formatBrl(summary.confirmedRevenueBrl)}</p>
          <p className="admin-kpi-card__sub">
            Pendente de baixa: <strong>{formatBrl(summary.pendingRevenueBrl)}</strong>
          </p>
        </article>

        <article className="admin-kpi-card">
          <div className="admin-kpi-card__head">
            <span className="admin-kpi-card__label">Pedidos Ativos / Pagos</span>
            <span className="admin-kpi-chip">{summary.filteredOrders} no período</span>
          </div>
          <p className="admin-kpi-card__value">
            {summary.activeOrders}{' '}
            <span className="admin-kpi-card__unit">/ {summary.paidOrders} pagos</span>
          </p>
          <p className="admin-kpi-card__sub">
            Pendente: <strong>{summary.pendingOrders}</strong> · Vencido:{' '}
            <strong>{summary.overdueOrders}</strong>
          </p>
          <p className="admin-kpi-card__meta">Cancelados: {summary.cancelledOrders}</p>
        </article>

        <article className="admin-kpi-card">
          <div className="admin-kpi-card__head">
            <span className="admin-kpi-card__label">Fantasias Vendidas</span>
            <span className="admin-kpi-chip">Carnaval 2027</span>
          </div>
          <p className="admin-kpi-card__value">
            {summary.totalCostumesActive}{' '}
            <span className="admin-kpi-card__unit">unid. ativas</span>
          </p>
          <p className="admin-kpi-card__sub">
            Pagas: <strong>{summary.paidCostumes}</strong> · Pendentes:{' '}
            <strong>{summary.pendingCostumes}</strong>
          </p>
        </article>

        <article className="admin-kpi-card">
          <div className="admin-kpi-card__head">
            <span className="admin-kpi-card__label">Ticket Médio &amp; Confirmação</span>
            <span className="admin-kpi-chip">
              {summary.conversionPaidRate.toFixed(1).replace('.', ',')}% pago
            </span>
          </div>
          <p className="admin-kpi-card__value">{formatBrl(summary.averageTicketBrl)}</p>
          <p className="admin-kpi-card__sub">
            Média por pedido pago · Taxa de confirmação:{' '}
            <strong>{summary.conversionPaidRate.toFixed(1).replace('.', ',')}%</strong>
          </p>
          <p className="admin-kpi-card__meta">
            Cupons usados: {summary.couponsUsedCount} ({formatBrl(summary.totalDiscountBrl)}{' '}
            desc.)
          </p>
        </article>
      </section>

      <AdminSalesCharts
        byPaymentMethod={data.byPaymentMethod}
        byStatus={data.byStatus}
        byAla={data.byAla}
        dailySales={data.dailySales}
        activeStatusFilter={statusFilter}
        onSelectStatus={onSelectStatus}
      />
    </>
  );
}
