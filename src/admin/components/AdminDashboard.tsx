import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  FileDown,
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
import {
  AdminApiError,
  cancelAdminOrder,
  fetchAdminOrders,
  type CancelAdminOrderResult,
} from '../api';
import { downloadOrdersPdfReport } from '../pdfReport';
import type {
  AdminOrderDto,
  AdminOrdersResponseDto,
  AdminOrdersSort,
  AdminOrderStatus,
  AdminPaymentMethod,
  AdminSessionState,
} from '../types';
import { AdminCancelledOrders } from './AdminCancelledOrders';
import { AdminOrdersTable } from './AdminOrdersTable';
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

const BRL_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

function formatBrl(value: number): string {
  return BRL_FORMATTER.format(Number.isFinite(value) ? value : 0);
}

function formatDateTime(iso: string | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(date);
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

function normalizeDigits(value: string): string {
  return value.replace(/\D/g, '');
}

function filterAndSortOrders(
  orders: readonly AdminOrderDto[],
  filters: {
    status: '' | AdminOrderStatus;
    method: '' | AdminPaymentMethod;
    alaId: string;
    search: string;
    sort: AdminOrdersSort;
  },
): AdminOrderDto[] {
  const searchTerm = filters.search.trim().toLowerCase();
  const searchDigits = normalizeDigits(searchTerm);

  const filtered = orders.filter((order) => {
    if (filters.status && order.status !== filters.status) return false;
    if (filters.method && order.method !== filters.method) return false;
    if (filters.alaId && !order.items.some((item) => item.alaId === filters.alaId)) return false;

    if (searchTerm) {
      const haystacks = [
        order.protocol,
        order.orderId,
        order.buyer.name,
        order.buyer.cpf,
        order.buyer.cpfFormatted,
        order.buyer.whatsapp ?? '',
        order.buyer.email ?? '',
        order.couponCode ?? '',
        order.referralCode ?? '',
        ...order.items.flatMap((item) => [
          item.code,
          item.title,
          item.size,
          item.participantName ?? '',
        ]),
      ];

      const matchesText = haystacks.some((field) => field.toLowerCase().includes(searchTerm));
      const matchesDigits =
        searchDigits.length >= 3 &&
        (normalizeDigits(order.buyer.cpf).includes(searchDigits) ||
          normalizeDigits(order.buyer.whatsapp ?? '').includes(searchDigits));

      if (!matchesText && !matchesDigits) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (filters.sort) {
      case 'oldest':
        return a.createdAt.localeCompare(b.createdAt);
      case 'amount_desc':
        return b.amountBrl - a.amountBrl || b.createdAt.localeCompare(a.createdAt);
      case 'amount_asc':
        return a.amountBrl - b.amountBrl || b.createdAt.localeCompare(a.createdAt);
      case 'newest':
      default:
        return b.createdAt.localeCompare(a.createdAt);
    }
  });

  return sorted;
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
  const [data, setData] = useState<AdminOrdersResponseDto | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState<boolean>(false);
  const [exportingReport, setExportingReport] = useState<boolean>(false);

  // Global period filters (fetched from API)
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  // Orders table filters (client-side interactive filtering over period dataset)
  const [statusFilter, setStatusFilter] = useState<'' | AdminOrderStatus>('');
  const [methodFilter, setMethodFilter] = useState<'' | AdminPaymentMethod>('');
  const [alaFilter, setAlaFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<AdminOrdersSort>('newest');
  const [maskCpfs, setMaskCpfs] = useState<boolean>(false);

  const loadOrders = useCallback(
    async (mode: 'initial' | 'refresh' = 'refresh'): Promise<void> => {
      if (mode === 'initial') {
        setLoading(true);
      } else {
        setRefreshing(true);
      }
      setErrorMessage(null);

      try {
        const response = await fetchAdminOrders({
          from: fromDate || undefined,
          to: toDate || undefined,
        });
        setData(response);
      } catch (err) {
        if (err instanceof AdminApiError && err.status === 401) {
          setData(null);
          onUnauthorized('Sua sessão expirou. Informe a chave administrativa novamente.');
          return;
        }
        if (err instanceof AdminApiError && err.status === 429) {
          const wait = err.retryAfterSeconds ? ` Aguarde ${err.retryAfterSeconds}s.` : '';
          setErrorMessage(`Limite temporário de consultas atingido.${wait}`);
        } else if (err instanceof AdminApiError) {
          setErrorMessage(err.message);
        } else {
          setErrorMessage('Falha ao carregar pedidos de fantasias. Tente atualizar.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [fromDate, toDate, onUnauthorized],
  );

  useEffect(() => {
    void loadOrders(data === null ? 'initial' : 'refresh');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromDate, toDate]);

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
      await loadOrders('refresh');
    },
    [loadOrders],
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
    setErrorMessage(null);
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
      setErrorMessage('Não foi possível gerar o relatório em PDF. Tente novamente.');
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
    setData(null);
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
              onClick={() => void loadOrders('refresh')}
              disabled={loading || refreshing}
            >
              <RefreshCw
                size={16}
                className={refreshing ? 'admin-spin' : undefined}
                aria-hidden="true"
              />
              <span>{refreshing ? 'Atualizando…' : 'Atualizar'}</span>
            </ActionButton>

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
        {/* Barra de período global */}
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

        {noticeMessage && (
          <div className="admin-alert admin-alert--success" role="status">
            <p>{noticeMessage}</p>
          </div>
        )}

        {warningMessage && (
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

        {loading && !data ? (
          <LoadingSkeleton label="Carregando demonstrativos" />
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
                  Taxa de confirmação:{' '}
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
