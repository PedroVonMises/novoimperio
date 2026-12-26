import { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  FileDown,
  FileSpreadsheet,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Type,
  X,
} from 'lucide-react';
import { ActionButton } from '../../components/ui/ActionButton';
import { BrandCrest } from '../../components/ui/BrandCrest';
import { PavilionStar } from '../../components/ui/PavilionStar';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { cancelAdminOrder, type CancelAdminOrderResult } from '../api';
import { downloadOrdersCsv } from '../csvExport';
import { formatBrl, formatDateTime } from '../format';
import { downloadOrdersPdfReport } from '../pdfReport';
import { useAdminReport } from '../hooks/useAdminReport';
import { AttentionView } from '../views/AttentionView';
import { FunnelView } from '../views/FunnelView';
import { HistoryView } from '../views/HistoryView';
import { PickupView } from '../views/PickupView';
import { ProductionView } from '../views/ProductionView';
import { StockView } from '../views/StockView';
import { VisitsView } from '../views/VisitsView';
import { filterAndSortOrders } from '../../../shared/orderFilters';
import type {
  AdminOrdersSort,
  AdminOrderStatus,
  AdminPaymentMethod,
  AdminSessionState,
} from '../types';
import { AdminCancelledOrders } from './AdminCancelledOrders';
import { AdminOrdersTable } from './AdminOrdersTable';
import { AdminNav, type AdminView } from './AdminNav';
import { AdminSalesCharts } from './AdminSalesCharts';

interface AdminDashboardProps {
  session: AdminSessionState;
  polarity: 'dark' | 'light';
  seniorMode: boolean;
  highContrastLight: boolean;
  onToggleTheme: () => void;
  onToggleSeniorMode: () => void;
  onToggleHighContrastLight: () => void;
  onUnauthorized: (message?: string) => void;
  onLogout: () => Promise<void>;
}

function describeCancelProblem(result: CancelAdminOrderResult): string | null {
  const problems: string[] = [];
  if (result.chargeOutcome === 'failed') {
    problems.push('a cobrança no Asaas não foi encerrada e ainda pode ser paga');
  }
  if (result.chargeOutcome === 'unsupported') {
    problems.push('a InfinitePay não permite encerrar a cobrança por aqui, e o link ainda pode ser pago');
  }
  if (result.stockReturnFailed) problems.push('as fantasias não voltaram ao estoque');
  if (problems.length === 0) return null;

  const retry =
    result.chargeOutcome === 'failed' || result.stockReturnFailed
      ? ' Use "Tentar de novo" em Transações canceladas.'
      : '';
  return `Pedido ${result.protocol} cancelado, mas ${problems.join(' e ')}.${retry}`;
}

export function AdminDashboard({
  session,
  polarity,
  seniorMode,
  highContrastLight,
  onToggleTheme,
  onToggleSeniorMode,
  onToggleHighContrastLight,
  onUnauthorized,
  onLogout,
}: AdminDashboardProps) {
  const [view, setView] = useState<AdminView>('pedidos');
  const [exportError, setExportError] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState<boolean>(false);
  const [exportingReport, setExportingReport] = useState<boolean>(false);

  // Global period filters (fetched from API)
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  // O período vale só para a lista de pedidos; as outras telas usam tudo o que foi vendido.
  const isOrdersView = view === 'pedidos';
  const {
    data,
    matchesPeriod,
    loading,
    refreshing,
    errorMessage: loadError,
    refresh,
  } = useAdminReport(
    { from: isOrdersView ? fromDate : '', to: isOrdersView ? toDate : '' },
    onUnauthorized,
  );
  const errorMessage = loadError ?? exportError;

  // Orders table filters (client-side interactive filtering over period dataset)
  const [statusFilter, setStatusFilter] = useState<'' | AdminOrderStatus>('');
  const [methodFilter, setMethodFilter] = useState<'' | AdminPaymentMethod>('');
  const [alaFilter, setAlaFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<AdminOrdersSort>('newest');
  const [maskCpfs, setMaskCpfs] = useState<boolean>(true);

  const filteredOrders = useMemo(() => {
    if (!data) return [];
    return filterAndSortOrders(data.orders, {
      status: statusFilter,
      method: methodFilter,
      alaId: alaFilter,
      search: searchQuery,
      sort: sortOrder,
    });
  }, [data, statusFilter, methodFilter, alaFilter, searchQuery, sortOrder]);

  const cancelledOrders = data?.cancelledOrders ?? [];

  const filteredCancelledOrders = useMemo(() => {
    if (!data) return [];
    return filterAndSortOrders(cancelledOrders, {
      status: '',
      method: methodFilter,
      alaId: alaFilter,
      search: searchQuery,
      sort: sortOrder,
    });
  }, [data, cancelledOrders, methodFilter, alaFilter, searchQuery, sortOrder]);

  const handleCancelOrder = useCallback(
    async (orderId: string): Promise<void> => {
      const result = await cancelAdminOrder(orderId);
      const problem = describeCancelProblem(result);
      setWarningMessage(problem);
      setNoticeMessage(
        problem
          ? null
          : `Pedido ${result.protocol} cancelado. Ele saiu dos indicadores e dos gráficos e foi movido para Transações canceladas.`,
      );
      await refresh();
    },
    [refresh],
  );

  const alaOptions = useMemo(() => {
    if (!data) return [];
    return data.byAla.map((ala) => ({
      alaId: ala.alaId,
      label: `${ala.code} · ${ala.title}`,
    }));
  }, [data]);

  const handleSelectStatusFromChart = useCallback((status: AdminOrderStatus) => {
    if (status === 'CANCELLED') {
      const cancelledSection = document.getElementById('admin-pedidos-cancelados');
      if (cancelledSection) {
        cancelledSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      return;
    }
    setStatusFilter((prev) => (prev === status ? '' : status));
    const tableSection = document.getElementById('admin-pedidos-tabela');
    if (tableSection) {
      tableSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const handleClearTableFilters = useCallback(() => {
    setStatusFilter('');
    setMethodFilter('');
    setAlaFilter('');
    setSearchQuery('');
    setSortOrder('newest');
  }, []);

  const handleClearPeriod = useCallback(() => {
    setFromDate('');
    setToDate('');
  }, []);

  const handleExportReport = useCallback(async () => {
    if (!data || filteredOrders.length === 0 || exportingReport) return;
    setExportingReport(true);
    setExportError(null);
    try {
      const selectedAlaLabel = alaFilter
        ? alaOptions.find((option) => option.alaId === alaFilter)?.label
        : undefined;
      await downloadOrdersPdfReport(filteredOrders, {
        maskCpf: maskCpfs,
        operator: session.operator || 'Diretoria',
        dataUpdatedAt: data.generatedAt,
        totalOrdersInPeriod: data.orders.length,
        filters: {
          fromDate: fromDate || undefined,
          toDate: toDate || undefined,
          status: statusFilter,
          method: methodFilter,
          alaLabel: selectedAlaLabel,
          search: searchQuery || undefined,
          sort: sortOrder,
        },
      });
    } catch {
      setExportError('Não foi possível gerar o relatório em PDF. Tente novamente.');
    } finally {
      setExportingReport(false);
    }
  }, [
    alaFilter,
    alaOptions,
    data,
    exportingReport,
    filteredOrders,
    fromDate,
    maskCpfs,
    methodFilter,
    searchQuery,
    session.operator,
    sortOrder,
    statusFilter,
    toDate,
  ]);

  const handleLogoutClick = useCallback(async () => {
    setLoggingOut(true);
    await onLogout();
    setLoggingOut(false);
  }, [onLogout]);

  const summary = data?.summary;
  const hasPeriodFilter = Boolean(fromDate || toDate);

  return (
    <div className="admin-dashboard">
      <header className="admin-header">
        <div className="wrap admin-header__inner">
          <div className="admin-header__brand">
            <BrandCrest variant="compact" polarity={polarity} />
            <div className="admin-header__titles">
              <div className="admin-header__eyebrow-row">
                <span className="admin-restricted-badge">
                  <ShieldCheck size={14} aria-hidden="true" />
                  <span>Área Restrita · Diretoria</span>
                </span>
                <PavilionStar active size={18} />
              </div>
              <h1 className="admin-header__title">Pedidos de Fantasias 2027</h1>
              <p className="admin-header__meta">
                Operador: <strong>{session.operator || 'Diretoria'}</strong>
                <span aria-hidden="true"> · </span>
                Atualizado em:{' '}
                <time dateTime={data?.generatedAt ?? ''}>
                  {formatDateTime(data?.generatedAt)}
                </time>
                {data?.storageMode && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="admin-storage-tag">
                      Base: {data.storageMode === 'redis' ? 'Redis Produção' : 'Local'}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="admin-header__actions">
            <ThemeToggle seniorMode={seniorMode} onToggle={onToggleTheme} />

            <button
              type="button"
              className="admin-senior-btn"
              aria-pressed={seniorMode}
              onClick={onToggleSeniorMode}
              title="Ativar ou desativar Modo Leitura Ampliada"
            >
              <Type size={16} aria-hidden="true" />
              <span>Leitura Ampliada</span>
            </button>

            {seniorMode && (
              <button
                type="button"
                className="admin-senior-btn"
                aria-pressed={highContrastLight}
                onClick={onToggleHighContrastLight}
                title="Fundo claro de alto contraste"
              >
                <span>Alto Contraste Claro</span>
              </button>
            )}

            <ActionButton
              intent="proceed"
              size="sm"
              onClick={() => void refresh()}
              disabled={loading || refreshing}
            >
              <RefreshCw
                size={16}
                className={refreshing ? 'admin-spin' : undefined}
                aria-hidden="true"
              />
              <span>{refreshing ? 'Atualizando…' : 'Atualizar'}</span>
            </ActionButton>

            {isOrdersView && (
              <>
                <ActionButton
                  intent="confirm"
                  size="sm"
                  onClick={() => void handleExportReport()}
                  disabled={!data || filteredOrders.length === 0 || exportingReport}
                >
                  <FileDown size={16} aria-hidden="true" />
                  <span>{exportingReport ? 'Gerando PDF…' : 'Exportar relatório'}</span>
                </ActionButton>

                <ActionButton
                  intent="proceed"
                  size="sm"
                  onClick={() => downloadOrdersCsv(filteredOrders, { maskCpf: maskCpfs })}
                  disabled={!data || filteredOrders.length === 0}
                >
                  <FileSpreadsheet size={16} aria-hidden="true" />
                  <span>Exportar CSV</span>
                </ActionButton>
              </>
            )}

            <ActionButton
              intent="cancel"
              size="sm"
              onClick={() => void handleLogoutClick()}
              disabled={loggingOut}
            >
              <LogOut size={16} aria-hidden="true" />
              <span>{loggingOut ? 'Saindo…' : 'Sair'}</span>
            </ActionButton>
          </div>
        </div>
      </header>

      <main id="admin-conteudo-principal" className="wrap admin-main">
        <AdminNav view={view} onChange={setView} />

        {isOrdersView && (
          <section className="admin-period-bar" aria-label="Filtro de período global">
            <div className="admin-period-bar__label">
              <Calendar size={18} aria-hidden="true" />
              <div>
                <h2 className="admin-period-bar__title">Período de apuração</h2>
                <p className="admin-muted">
                  Aplica-se aos indicadores, demonstrativos de vendas e lista de pedidos.
                </p>
              </div>
            </div>

            <div className="admin-period-bar__controls">
              <label className="admin-inline-field">
                <span className="ni-label">De</span>
                <input
                  type="date"
                  className="ni-input admin-date-input"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={(event) => setFromDate(event.target.value)}
                />
              </label>

              <label className="admin-inline-field">
                <span className="ni-label">Até</span>
                <input
                  type="date"
                  className="ni-input admin-date-input"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={(event) => setToDate(event.target.value)}
                />
              </label>

              {hasPeriodFilter && (
                <ActionButton intent="cancel" size="sm" onClick={handleClearPeriod}>
                  <X size={15} aria-hidden="true" />
                  <span>Limpar período</span>
                </ActionButton>
              )}
            </div>
          </section>
        )}

        {isOrdersView && noticeMessage && (
          <div className="admin-alert admin-alert--success" role="status">
            <p>{noticeMessage}</p>
          </div>
        )}

        {isOrdersView && warningMessage && (
          <div className="admin-alert admin-alert--warning" role="alert">
            <AlertTriangle size={18} className="admin-alert__icon" aria-hidden="true" />
            <p>{warningMessage}</p>
          </div>
        )}

        {data?.dataComplete === false && (
          <div className="admin-alert admin-alert--warning" role="alert">
            <AlertTriangle size={18} className="admin-alert__icon" aria-hidden="true" />
            <p>
              <strong>Dados parciais.</strong> Nem todos os pedidos puderam ser lidos, então os
              totais abaixo podem estar menores que o real.
            </p>
          </div>
        )}

        {errorMessage && (
          <div className="admin-alert admin-alert--danger" role="alert">
            <AlertTriangle size={18} className="admin-alert__icon" aria-hidden="true" />
            <p>{errorMessage}</p>
          </div>
        )}

        {view === 'historico' ? (
          <HistoryView onUnauthorized={onUnauthorized} />
        ) : view === 'estoque' ? (
          <StockView onUnauthorized={onUnauthorized} />
        ) : view === 'visitas' ? (
          <VisitsView onUnauthorized={onUnauthorized} />
        ) : view === 'funil' ? (
          <FunnelView onUnauthorized={onUnauthorized} />
        ) : (loading && !data) || (!isOrdersView && data && !matchesPeriod) ? (
          <LoadingSkeleton label="Carregando demonstrativos" />
        ) : data && view === 'retirada' ? (
          <PickupView orders={[...data.orders, ...data.cancelledOrders]} onChanged={refresh} />
        ) : data && view === 'atencao' ? (
          <AttentionView orders={[...data.orders, ...data.cancelledOrders]} onChanged={refresh} />
        ) : data && view === 'producao' ? (
          <ProductionView orders={data.orders} />
        ) : data && summary ? (
          <>
            {/* Faixa de 4 KPIs principais */}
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

            {/* Demonstrativos de vendas e estoque */}
            <AdminSalesCharts
              byPaymentMethod={data.byPaymentMethod}
              byStatus={data.byStatus}
              byAla={data.byAla}
              dailySales={data.dailySales}
              activeStatusFilter={statusFilter}
              onSelectStatus={handleSelectStatusFromChart}
            />

            {/* Tabela completa de pedidos */}
            <AdminOrdersTable
              orders={filteredOrders}
              totalOrdersCount={data.orders.length}
              alaOptions={alaOptions}
              statusFilter={statusFilter}
              methodFilter={methodFilter}
              alaFilter={alaFilter}
              searchQuery={searchQuery}
              sortOrder={sortOrder}
              maskCpfs={maskCpfs}
              onStatusFilterChange={setStatusFilter}
              onMethodFilterChange={setMethodFilter}
              onAlaFilterChange={setAlaFilter}
              onSearchQueryChange={setSearchQuery}
              onSortOrderChange={setSortOrder}
              onToggleMaskCpfs={() => setMaskCpfs((prev) => !prev)}
              onClearFilters={handleClearTableFilters}
              onCancelOrder={handleCancelOrder}
            />

            {/* Lista separada de transações canceladas */}
            <AdminCancelledOrders
              orders={filteredCancelledOrders}
              totalCancelledCount={cancelledOrders.length}
              maskCpfs={maskCpfs}
              onRetryCancel={handleCancelOrder}
            />
          </>
        ) : null}
      </main>
    </div>
  );
}
