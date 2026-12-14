import { useMemo } from 'react';
import { Banknote, BarChart3, CreditCard, Layers, PieChart, TrendingUp } from 'lucide-react';
import { PixIcon } from '../../components/ui/PaymentMethodsIcons';
import type {
  AdminAlaBreakdownDto,
  AdminDailySalesPointDto,
  AdminOrderStatus,
  AdminPaymentBreakdownDto,
  AdminPaymentMethod,
  AdminStatusBreakdownDto,
} from '../types';

interface AdminSalesChartsProps {
  byPaymentMethod: readonly AdminPaymentBreakdownDto[];
  byStatus: readonly AdminStatusBreakdownDto[];
  byAla: readonly AdminAlaBreakdownDto[];
  dailySales: readonly AdminDailySalesPointDto[];
  activeStatusFilter: '' | AdminOrderStatus;
  onSelectStatus: (status: AdminOrderStatus) => void;
}

const BRL = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

function formatBrl(value: number): string {
  return BRL.format(Number.isFinite(value) ? value : 0);
}

function formatShortDay(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

function renderMethodIcon(method: AdminPaymentMethod) {
  switch (method) {
    case 'PIX':
      return <PixIcon size={17} />;
    case 'CREDIT_CARD':
      return <CreditCard size={17} strokeWidth={1.85} aria-hidden="true" />;
    case 'CASH':
      return <Banknote size={17} strokeWidth={1.85} aria-hidden="true" />;
  }
}

function statusModifier(status: AdminOrderStatus): string {
  switch (status) {
    case 'PAID':
      return 'paid';
    case 'RESERVED':
      return 'reserved';
    case 'PENDING':
      return 'pending';
    case 'OVERDUE':
      return 'overdue';
    case 'CANCELLED':
      return 'cancelled';
  }
}

const SIZE_ORDER = ['PP', 'P', 'M', 'G', 'GG', 'EXG', 'XG', 'G1', 'G2', 'G3'];

function sortSizeEntries(sizeBreakdown: Record<string, number>): Array<[string, number]> {
  return Object.entries(sizeBreakdown).sort(([a], [b]) => {
    const idxA = SIZE_ORDER.indexOf(a);
    const idxB = SIZE_ORDER.indexOf(b);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.localeCompare(b);
  });
}

export function AdminSalesCharts({
  byPaymentMethod,
  byStatus,
  byAla,
  dailySales,
  activeStatusFilter,
  onSelectStatus,
}: AdminSalesChartsProps) {
  const visibleDailySales = useMemo(() => dailySales.slice(-14), [dailySales]);

  const maxDailyTotal = useMemo(() => {
    let max = 0;
    for (const point of visibleDailySales) {
      const total = point.confirmedRevenueBrl + point.reservedRevenueBrl + point.pendingRevenueBrl;
      if (total > max) max = total;
    }
    return max > 0 ? max : 100;
  }, [visibleDailySales]);

  const dailyAriaSummary = useMemo(() => {
    if (visibleDailySales.length === 0) {
      return 'Gráfico de evolução diária de vendas de fantasias sem movimentação no período selecionado.';
    }
    const totalConfirmed = visibleDailySales.reduce((acc, p) => acc + p.confirmedRevenueBrl, 0);
    const totalReserved = visibleDailySales.reduce((acc, p) => acc + p.reservedRevenueBrl, 0);
    const totalCostumes = visibleDailySales.reduce((acc, p) => acc + p.costumeCount, 0);
    return `Evolução diária de vendas nos últimos ${visibleDailySales.length} dias com movimento: ${totalCostumes} fantasias, ${formatBrl(totalConfirmed)} confirmados e ${formatBrl(totalReserved)} em reserva na quadra.`;
  }, [visibleDailySales]);

  const svgWidth = Math.max(560, visibleDailySales.length * 56 + 64);
  const svgHeight = 220;
  const chartPadTop = 18;
  const chartPadBottom = 42;
  const chartPadLeft = 16;
  const chartPadRight = 16;
  const plotHeight = svgHeight - chartPadTop - chartPadBottom;
  const plotWidth = svgWidth - chartPadLeft - chartPadRight;

  return (
    <section className="admin-analytics" aria-label="Demonstrativos de vendas e estoque de fantasias">
      <div className="admin-analytics-grid">
        {/* a) Por Forma de Pagamento */}
        <article className="admin-panel">
          <header className="admin-panel__head">
            <div className="admin-panel__title-row">
              <BarChart3 size={18} aria-hidden="true" />
              <h2 className="admin-panel__title">Por Forma de Pagamento</h2>
            </div>
            <p className="admin-muted">Distribuição de pedidos, fantasias e receita por modalidade.</p>
          </header>

          <div className="admin-method-list">
            {byPaymentMethod.map((item) => {
              const widthPct = Math.max(0, Math.min(100, item.sharePercent));
              return (
                <div key={item.method} className="admin-method-row">
                  <div className="admin-method-row__top">
                    <span className="admin-method-row__name">
                      <span className="admin-method-row__icon">{renderMethodIcon(item.method)}</span>
                      <span>{item.label}</span>
                    </span>
                    <span className="admin-method-row__share">
                      {item.sharePercent.toFixed(1).replace('.', ',')}%
                    </span>
                  </div>

                  <div className="admin-bar-track" aria-hidden="true">
                    <span
                      className={`admin-bar-fill admin-bar-fill--method-${item.method.toLowerCase()}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>

                  <div className="admin-method-row__stats">
                    <span>
                      <strong>{item.orderCount}</strong> pedidos ·{' '}
                      <strong>{item.costumeCount}</strong> fantasias
                    </span>
                    <span>
                      Confirmado: <strong>{formatBrl(item.confirmedRevenueBrl)}</strong>
                      {item.expectedRevenueBrl > 0 && (
                        <> · Previsto: {formatBrl(item.expectedRevenueBrl)}</>
                      )}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </article>

        {/* b) Por Status do Pedido */}
        <article className="admin-panel">
          <header className="admin-panel__head">
            <div className="admin-panel__title-row">
              <PieChart size={18} aria-hidden="true" />
              <h2 className="admin-panel__title">Por Status do Pedido</h2>
            </div>
            <p className="admin-muted">
              Clique em um status abaixo para filtrar imediatamente a tabela de pedidos.
            </p>
          </header>

          <div className="admin-segmented-bar" role="presentation" aria-hidden="true">
            {byStatus.map((item) => {
              if (item.sharePercent <= 0) return null;
              return (
                <span
                  key={item.status}
                  className={`admin-segmented-bar__seg admin-segmented-bar__seg--${statusModifier(item.status)}`}
                  style={{ width: `${Math.max(2, item.sharePercent)}%` }}
                  title={`${item.label}: ${item.orderCount} pedidos (${item.sharePercent.toFixed(1)}%)`}
                />
              );
            })}
          </div>

          <div className="admin-status-grid" role="group" aria-label="Filtrar pedidos por status">
            {byStatus.map((item) => {
              const isSelected = activeStatusFilter === item.status;
              const mod = statusModifier(item.status);
              return (
                <button
                  key={item.status}
                  type="button"
                  className={`admin-status-card ${isSelected ? 'admin-status-card--selected' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => onSelectStatus(item.status)}
                >
                  <div className="admin-status-card__head">
                    <span className={`admin-status-chip admin-status-chip--${mod}`}>
                      {item.label}
                    </span>
                    <span className="admin-status-card__pct">
                      {item.sharePercent.toFixed(1).replace('.', ',')}%
                    </span>
                  </div>
                  <div className="admin-status-card__body">
                    <strong className="admin-status-card__count">
                      {item.orderCount} {item.orderCount === 1 ? 'pedido' : 'pedidos'}
                    </strong>
                    <span className="admin-status-card__meta">
                      {item.costumeCount} {item.costumeCount === 1 ? 'fantasia' : 'fantasias'} ·{' '}
                      {formatBrl(item.amountBrl)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </article>
      </div>

      {/* d) Evolução Diária de Vendas */}
      <article className="admin-panel">
        <header className="admin-panel__head admin-panel__head--split">
          <div>
            <div className="admin-panel__title-row">
              <TrendingUp size={18} aria-hidden="true" />
              <h2 className="admin-panel__title">Evolução Diária de Vendas</h2>
            </div>
            <p className="admin-muted">
              Receita diária de fantasias (fuso de Vitória/Brasília) separada por confirmação.
            </p>
          </div>
          <div className="admin-chart-legend" aria-label="Legenda do gráfico diário">
            <span className="admin-legend-item">
              <span className="admin-legend-swatch admin-legend-swatch--confirmed" aria-hidden="true" />
              <span>Confirmada</span>
            </span>
            <span className="admin-legend-item">
              <span className="admin-legend-swatch admin-legend-swatch--reserved" aria-hidden="true" />
              <span>Reserva Quadra</span>
            </span>
            <span className="admin-legend-item">
              <span className="admin-legend-swatch admin-legend-swatch--pending" aria-hidden="true" />
              <span>Pendente</span>
            </span>
          </div>
        </header>

        {visibleDailySales.length === 0 ? (
          <p className="admin-empty-inline">
            Ainda não há movimentação diária registrada para o período selecionado.
          </p>
        ) : (
          <div className="admin-daily-chart-wrap">
            <div className="admin-svg-scroll">
              <svg
                className="admin-daily-svg"
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                role="img"
                aria-label={dailyAriaSummary}
              >
                {/* Horizontal guide lines */}
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = chartPadTop + plotHeight * (1 - ratio);
                  return (
                    <line
                      key={ratio}
                      x1={chartPadLeft}
                      y1={y}
                      x2={svgWidth - chartPadRight}
                      y2={y}
                      className="admin-svg-gridline"
                    />
                  );
                })}

                {visibleDailySales.map((point, index) => {
                  const slotWidth = plotWidth / visibleDailySales.length;
                  const barWidth = Math.min(34, Math.max(16, slotWidth * 0.58));
                  const x = chartPadLeft + index * slotWidth + (slotWidth - barWidth) / 2;

                  const confirmedH = (point.confirmedRevenueBrl / maxDailyTotal) * plotHeight;
                  const reservedH = (point.reservedRevenueBrl / maxDailyTotal) * plotHeight;
                  const pendingH = (point.pendingRevenueBrl / maxDailyTotal) * plotHeight;

                  const baseY = chartPadTop + plotHeight;
                  const yConfirmed = baseY - confirmedH;
                  const yReserved = yConfirmed - reservedH;
                  const yPending = yReserved - pendingH;

                  const totalDay =
                    point.confirmedRevenueBrl + point.reservedRevenueBrl + point.pendingRevenueBrl;

                  return (
                    <g key={point.date}>
                      <title>
                        {`${formatShortDay(point.date)}: ${point.orderCount} pedidos, ${point.costumeCount} fantasias · Total ${formatBrl(totalDay)} (Confirmado ${formatBrl(point.confirmedRevenueBrl)}, Reserva ${formatBrl(point.reservedRevenueBrl)}, Pendente ${formatBrl(point.pendingRevenueBrl)})`}
                      </title>
                      {confirmedH > 0 && (
                        <rect
                          x={x}
                          y={yConfirmed}
                          width={barWidth}
                          height={Math.max(2, confirmedH)}
                          rx={2}
                          className="admin-svg-bar admin-svg-bar--confirmed"
                        />
                      )}
                      {reservedH > 0 && (
                        <rect
                          x={x}
                          y={yReserved}
                          width={barWidth}
                          height={Math.max(2, reservedH)}
                          rx={2}
                          className="admin-svg-bar admin-svg-bar--reserved"
                        />
                      )}
                      {pendingH > 0 && (
                        <rect
                          x={x}
                          y={yPending}
                          width={barWidth}
                          height={Math.max(2, pendingH)}
                          rx={2}
                          className="admin-svg-bar admin-svg-bar--pending"
                        />
                      )}
                      <text
                        x={x + barWidth / 2}
                        y={baseY + 18}
                        textAnchor="middle"
                        className="admin-svg-axis-label"
                      >
                        {formatShortDay(point.date)}
                      </text>
                      <text
                        x={x + barWidth / 2}
                        y={baseY + 34}
                        textAnchor="middle"
                        className="admin-svg-axis-sub"
                      >
                        {point.costumeCount}u
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <details className="admin-chart-table-details">
              <summary className="admin-chart-table-summary">
                Ver tabela numérica da evolução diária ({visibleDailySales.length} dias)
              </summary>
              <div className="admin-table-scroll">
                <table className="admin-table admin-table--compact">
                  <thead>
                    <tr>
                      <th scope="col">Data</th>
                      <th scope="col">Pedidos</th>
                      <th scope="col">Fantasias</th>
                      <th scope="col">Confirmada</th>
                      <th scope="col">Reserva Quadra</th>
                      <th scope="col">Pendente</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleDailySales.map((point) => (
                      <tr key={point.date}>
                        <td className="admin-mono">{formatShortDay(point.date)}</td>
                        <td>{point.orderCount}</td>
                        <td>{point.costumeCount}</td>
                        <td className="admin-mono">{formatBrl(point.confirmedRevenueBrl)}</td>
                        <td className="admin-mono">{formatBrl(point.reservedRevenueBrl)}</td>
                        <td className="admin-mono">{formatBrl(point.pendingRevenueBrl)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </div>
        )}
      </article>

      {/* c) Desempenho & Estoque por Ala */}
      <article className="admin-panel">
        <header className="admin-panel__head">
          <div className="admin-panel__title-row">
            <Layers size={18} aria-hidden="true" />
            <h2 className="admin-panel__title">Desempenho &amp; Estoque por Ala (2027)</h2>
          </div>
          <p className="admin-muted">
            Unidades pagas, reservadas, pendentes, receita e saldo de estoque por tamanho em cada
            ala.
          </p>
        </header>

        <div className="admin-table-scroll">
          <table className="admin-table admin-table--alas">
            <thead>
              <tr>
                <th scope="col">Ala</th>
                <th scope="col">Valor</th>
                <th scope="col">Pagas</th>
                <th scope="col">Reserv.</th>
                <th scope="col">Pend.</th>
                <th scope="col">Receita Conf.</th>
                <th scope="col">Receita Res.</th>
                <th scope="col">Estoque Disp. / Res.</th>
                <th scope="col">Grade por Tamanho</th>
              </tr>
            </thead>
            <tbody>
              {byAla.map((ala) => {
                const hasLiveStockBySize = Boolean(
                  ala.stockBySize && Object.keys(ala.stockBySize).length > 0,
                );
                const sizeEntries = sortSizeEntries(
                  hasLiveStockBySize ? ala.stockBySize! : ala.sizeBreakdown,
                );
                const isSoldOut = ala.stockTotalRemaining <= 0;
                return (
                  <tr key={ala.alaId}>
                    <td>
                      <div className="admin-ala-cell">
                        <span className="admin-ala-code">{ala.code}</span>
                        <span className="admin-ala-title">{ala.title}</span>
                        {isSoldOut && (
                          <span className="admin-status-chip admin-status-chip--cancelled">
                            Esgotado
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="admin-mono">{formatBrl(ala.unitPriceBrl)}</td>
                    <td className="admin-num admin-num--strong">{ala.paidUnits}</td>
                    <td className="admin-num">{ala.reservedUnits}</td>
                    <td className="admin-num">{ala.pendingUnits}</td>
                    <td className="admin-mono">{formatBrl(ala.confirmedRevenueBrl)}</td>
                    <td className="admin-mono">{formatBrl(ala.reservedRevenueBrl)}</td>
                    <td className="admin-mono">
                      <strong>{ala.stockAvailable}</strong> / {ala.stockReserved}
                    </td>
                    <td>
                      <div className="admin-size-chips">
                        {sizeEntries.length > 0 ? (
                          sizeEntries.map(([size, qty]) => {
                            const soldUnits = ala.sizeBreakdown[size] ?? 0;
                            const chipTitle = hasLiveStockBySize
                              ? soldUnits > 0
                                ? `Tamanho ${size}: ${qty} disponível(is) em estoque · ${soldUnits} unidade(s) vendida(s)`
                                : `Tamanho ${size}: ${qty} disponível(is) em estoque`
                              : `Tamanho ${size}: ${qty} unidade(s)`;
                            return (
                              <span
                                key={size}
                                className={`admin-size-chip ${qty <= 0 ? 'admin-size-chip--zero' : ''}`}
                                title={chipTitle}
                              >
                                {size}: <strong>{qty}</strong>
                              </span>
                            );
                          })
                        ) : (
                          <span className="admin-muted">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  );
}
