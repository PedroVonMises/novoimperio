import { Fragment, useEffect, useId, useMemo, useState } from 'react';
import {
  Ban,
  Banknote,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  Filter,
  Search,
  Tag,
  X,
} from 'lucide-react';
import { ActionButton } from '../../components/ui/ActionButton';
import { PixIcon } from '../../components/ui/PaymentMethodsIcons';
import type {
  AdminOrderDto,
  AdminOrdersSort,
  AdminOrderStatus,
  AdminPaymentMethod,
} from '../types';

interface AlaOption {
  alaId: string;
  label: string;
}

interface AdminOrdersTableProps {
  orders: readonly AdminOrderDto[];
  totalOrdersCount: number;
  alaOptions: readonly AlaOption[];
  statusFilter: '' | AdminOrderStatus;
  methodFilter: '' | AdminPaymentMethod;
  alaFilter: string;
  searchQuery: string;
  sortOrder: AdminOrdersSort;
  maskCpfs: boolean;
  onStatusFilterChange: (value: '' | AdminOrderStatus) => void;
  onMethodFilterChange: (value: '' | AdminPaymentMethod) => void;
  onAlaFilterChange: (value: string) => void;
  onSearchQueryChange: (value: string) => void;
  onSortOrderChange: (value: AdminOrdersSort) => void;
  onToggleMaskCpfs: () => void;
  onClearFilters: () => void;
  onCancelOrder: (orderId: string) => Promise<void>;
}

const PAGE_SIZE = 25;

const BRL = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

const STATUS_LABEL: Record<AdminOrderStatus, string> = {
  PAID: 'Pago',
  RESERVED: 'Reserva na Quadra',
  PENDING: 'Pendente',
  OVERDUE: 'Vencido',
  CANCELLED: 'Cancelado',
};

const METHOD_LABEL: Record<AdminPaymentMethod, string> = {
  PIX: 'Pix',
  CREDIT_CARD: 'Cartão',
  CASH: 'Dinheiro',
};

const PROVIDER_LABEL: Record<AdminOrderDto['provider'], string> = {
  asaas: 'Asaas',
  infinitepay: 'InfinitePay',
  quadra: 'Quadra (Presencial)',
};

function formatBrl(value: number): string {
  return BRL.format(Number.isFinite(value) ? value : 0);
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

function statusClassModifier(status: AdminOrderStatus): string {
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

function renderMethodIcon(method: AdminPaymentMethod) {
  switch (method) {
    case 'PIX':
      return <PixIcon size={15} />;
    case 'CREDIT_CARD':
      return <CreditCard size={15} strokeWidth={1.85} aria-hidden="true" />;
    case 'CASH':
      return <Banknote size={15} strokeWidth={1.85} aria-hidden="true" />;
  }
}

export function AdminOrdersTable({
  orders,
  totalOrdersCount,
  alaOptions,
  statusFilter,
  methodFilter,
  alaFilter,
  searchQuery,
  sortOrder,
  maskCpfs,
  onStatusFilterChange,
  onMethodFilterChange,
  onAlaFilterChange,
  onSearchQueryChange,
  onSortOrderChange,
  onToggleMaskCpfs,
  onClearFilters,
  onCancelOrder,
}: AdminOrdersTableProps) {
  const searchInputId = useId();
  const statusSelectId = useId();
  const methodSelectId = useId();
  const alaSelectId = useId();
  const sortSelectId = useId();

  const [localSearch, setLocalSearch] = useState<string>(searchQuery);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});
  const [copiedProtocol, setCopiedProtocol] = useState<string | null>(null);
  const [confirmingCancelId, setConfirmingCancelId] = useState<string | null>(null);
  const [cancellingOrderId, setCancellingOrderId] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<{ orderId: string; message: string } | null>(
    null,
  );

  // Sync external clears to local search input
  useEffect(() => {
    setLocalSearch(searchQuery);
  }, [searchQuery]);

  // Light debounce (180ms) for search input
  useEffect(() => {
    if (localSearch === searchQuery) return undefined;
    const timer = window.setTimeout(() => {
      onSearchQueryChange(localSearch);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [localSearch, searchQuery, onSearchQueryChange]);

  const totalPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE));

  // Reset to page 1 whenever filters or total pages shrink
  useEffect(() => {
    setCurrentPage(1);
  }, [statusFilter, methodFilter, alaFilter, searchQuery, sortOrder]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return orders.slice(start, start + PAGE_SIZE);
  }, [orders, currentPage]);

  const hasActiveFilters = Boolean(
    statusFilter || methodFilter || alaFilter || searchQuery.trim() || sortOrder !== 'newest',
  );

  const handleToggleExpand = (orderId: string): void => {
    setExpandedOrderIds((prev) => ({
      ...prev,
      [orderId]: !prev[orderId],
    }));
  };

  const handleCopyProtocol = async (protocol: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(protocol);
      setCopiedProtocol(protocol);
      window.setTimeout(() => {
        setCopiedProtocol((prev) => (prev === protocol ? null : prev));
      }, 2000);
    } catch {
      // Ignore clipboard permission denial
    }
  };

  const handleRequestCancel = (orderId: string): void => {
    setCancelError(null);
    setConfirmingCancelId(orderId);
  };

  const handleConfirmCancel = async (orderId: string): Promise<void> => {
    setCancellingOrderId(orderId);
    setCancelError(null);
    try {
      await onCancelOrder(orderId);
      setConfirmingCancelId(null);
    } catch (error) {
      setCancelError({
        orderId,
        message:
          error instanceof Error && error.message.trim().length > 0
            ? error.message
            : 'Não foi possível cancelar o pedido. Tente novamente.',
      });
    } finally {
      setCancellingOrderId(null);
    }
  };

  const handleDismissCancel = (): void => {
    setConfirmingCancelId(null);
    setCancelError(null);
  };

  const rangeStart = orders.length === 0 ? 0 : (currentPage - 1) * PAGE_SIZE + 1;
  const rangeEnd = Math.min(orders.length, currentPage * PAGE_SIZE);

  return (
    <section
      id="admin-pedidos-tabela"
      className="admin-panel admin-orders-section"
      aria-labelledby="admin-orders-heading"
    >
      <header className="admin-panel__head admin-panel__head--split">
        <div>
          <div className="admin-panel__title-row">
            <Filter size={18} aria-hidden="true" />
            <h2 id="admin-orders-heading" className="admin-panel__title">
              Lista de Pedidos de Fantasias
            </h2>
          </div>
          <p className="admin-muted">
            Exibindo <strong>{orders.length}</strong> de <strong>{totalOrdersCount}</strong> pedidos
            no período.
          </p>
        </div>

        <div className="admin-orders-head-actions">
          <button
            type="button"
            className="admin-cpf-toggle"
            aria-pressed={maskCpfs}
            onClick={onToggleMaskCpfs}
          >
            {maskCpfs ? (
              <EyeOff size={16} aria-hidden="true" />
            ) : (
              <Eye size={16} aria-hidden="true" />
            )}
            <span>Ocultar CPFs</span>
          </button>

          {hasActiveFilters && (
            <ActionButton intent="cancel" size="sm" onClick={onClearFilters}>
              <X size={15} aria-hidden="true" />
              <span>Limpar filtros</span>
            </ActionButton>
          )}
        </div>
      </header>

      {/* Barra de busca e filtros */}
      <div className="admin-filters-grid">
        <div className="ni-field admin-filter-search">
          <label htmlFor={searchInputId} className="ni-label">
            Buscar pedido
          </label>
          <div className="admin-search-wrap">
            <Search size={17} className="admin-search-wrap__icon" aria-hidden="true" />
            <input
              id={searchInputId}
              type="search"
              className="ni-input admin-search-wrap__input"
              placeholder="Protocolo, CPF, comprador, participante, ala ou cupom…"
              value={localSearch}
              onChange={(event) => setLocalSearch(event.target.value)}
            />
          </div>
        </div>

        <div className="ni-field">
          <label htmlFor={statusSelectId} className="ni-label">
            Status
          </label>
          <select
            id={statusSelectId}
            className="ni-select"
            value={statusFilter}
            onChange={(event) => onStatusFilterChange(event.target.value as '' | AdminOrderStatus)}
          >
            <option value="">Todos os status</option>
            <option value="PAID">Pago</option>
            <option value="RESERVED">Reserva na Quadra</option>
            <option value="PENDING">Pendente</option>
            <option value="OVERDUE">Vencido</option>
          </select>
        </div>

        <div className="ni-field">
          <label htmlFor={methodSelectId} className="ni-label">
            Forma de Pagamento
          </label>
          <select
            id={methodSelectId}
            className="ni-select"
            value={methodFilter}
            onChange={(event) =>
              onMethodFilterChange(event.target.value as '' | AdminPaymentMethod)
            }
          >
            <option value="">Todas as formas</option>
            <option value="PIX">Pix</option>
            <option value="CREDIT_CARD">Cartão</option>
            <option value="CASH">Dinheiro (Retirada)</option>
          </select>
        </div>

        <div className="ni-field">
          <label htmlFor={alaSelectId} className="ni-label">
            Ala
          </label>
          <select
            id={alaSelectId}
            className="ni-select"
            value={alaFilter}
            onChange={(event) => onAlaFilterChange(event.target.value)}
          >
            <option value="">Todas as alas</option>
            {alaOptions.map((option) => (
              <option key={option.alaId} value={option.alaId}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="ni-field">
          <label htmlFor={sortSelectId} className="ni-label">
            Ordenação
          </label>
          <select
            id={sortSelectId}
            className="ni-select"
            value={sortOrder}
            onChange={(event) => onSortOrderChange(event.target.value as AdminOrdersSort)}
          >
            <option value="newest">Mais recentes</option>
            <option value="oldest">Mais antigos</option>
            <option value="amount_desc">Maior valor</option>
            <option value="amount_asc">Menor valor</option>
          </select>
        </div>
      </div>

      {/* Estados vazios */}
      {totalOrdersCount === 0 ? (
        <div className="admin-empty-state">
          <h3 className="admin-empty-state__title">Nenhum pedido registrado neste período</h3>
          <p className="admin-muted">
            Assim que os primeiros pedidos de fantasias 2027 forem criados, eles aparecerão aqui com
            CPF, pagamento e status em tempo real.
          </p>
        </div>
      ) : orders.length === 0 ? (
        <div className="admin-empty-state">
          <h3 className="admin-empty-state__title">Nenhum pedido encontrado com estes filtros</h3>
          <p className="admin-muted">
            Ajuste o termo de busca ou limpe os filtros para visualizar todos os {totalOrdersCount}{' '}
            pedidos do período.
          </p>
          <ActionButton intent="cancel" size="sm" onClick={onClearFilters}>
            <X size={15} aria-hidden="true" />
            <span>Limpar filtros</span>
          </ActionButton>
        </div>
      ) : (
        <>
          <div className="admin-table-scroll" role="region" aria-label="Tabela de pedidos">
            <table className="admin-table admin-table--orders">
              <thead>
                <tr>
                  <th scope="col">Protocolo</th>
                  <th scope="col">Data/Hora</th>
                  <th scope="col">Comprador</th>
                  <th scope="col">CPF</th>
                  <th scope="col">Pagamento</th>
                  <th scope="col">Status</th>
                  <th scope="col">Fantasias</th>
                  <th scope="col">Valor</th>
                  <th scope="col">Ações</th>
                </tr>
              </thead>
              <tbody>
                {paginatedOrders.map((order) => {
                  const isExpanded = Boolean(expandedOrderIds[order.orderId]);
                  const isCopied = copiedProtocol === order.protocol;
                  const displayCpf = maskCpfs
                    ? order.buyer.cpfMasked
                    : order.buyer.cpfFormatted || order.buyer.cpf || 'Não registrado';
                  const statusMod = statusClassModifier(order.status);

                  return (
                    <Fragment key={order.orderId}>
                      <tr className={isExpanded ? 'admin-row-expanded-parent' : undefined}>
                        <td>
                          <div className="admin-protocol-cell">
                            <span className="admin-mono admin-protocol-code">{order.protocol}</span>
                            <button
                              type="button"
                              className="admin-copy-btn"
                              onClick={() => void handleCopyProtocol(order.protocol)}
                              aria-label={`Copiar protocolo ${order.protocol}`}
                              title={isCopied ? 'Copiado!' : 'Copiar protocolo'}
                            >
                              {isCopied ? (
                                <Check size={14} aria-hidden="true" />
                              ) : (
                                <Copy size={14} aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </td>

                        <td className="admin-mono admin-nowrap">
                          {formatDateTime(order.createdAt)}
                        </td>

                        <td>
                          <div className="admin-buyer-cell">
                            <strong className="admin-buyer-name">{order.buyer.name}</strong>
                            {order.buyer.whatsapp && (
                              <span className="admin-buyer-contact">{order.buyer.whatsapp}</span>
                            )}
                            {order.buyer.email && (
                              <span className="admin-buyer-contact">{order.buyer.email}</span>
                            )}
                          </div>
                        </td>

                        <td className="admin-mono admin-nowrap">{displayCpf}</td>

                        <td>
                          <span className="admin-method-badge">
                            {renderMethodIcon(order.method)}
                            <span>{METHOD_LABEL[order.method]}</span>
                          </span>
                        </td>

                        <td>
                          <span className={`admin-status-chip admin-status-chip--${statusMod}`}>
                            {STATUS_LABEL[order.status]}
                          </span>
                        </td>

                        <td>
                          <div className="admin-items-summary">
                            {order.items.slice(0, 2).map((item, idx) => (
                              <div
                                key={`${order.orderId}-${item.alaId}-${item.size}-${idx}`}
                                className="admin-item-line"
                              >
                                <strong>{item.quantity}×</strong> {item.code} {item.title}{' '}
                                <span className="admin-size-tag">{item.size}</span>
                                {item.participantName && (
                                  <span className="admin-participant-tag">
                                    · {item.participantName}
                                  </span>
                                )}
                              </div>
                            ))}
                            {order.items.length > 2 && (
                              <span className="admin-muted">
                                +{order.items.length - 2} item(ns) nos detalhes
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="admin-nowrap">
                          <div className="admin-amount-cell">
                            <strong className="admin-mono">{formatBrl(order.amountBrl)}</strong>
                            {(order.couponCode || order.discountBrl > 0) && (
                              <span className="admin-coupon-tag">
                                <Tag size={12} aria-hidden="true" />
                                <span>
                                  {order.couponCode ?? 'DESC'} (-{formatBrl(order.discountBrl)})
                                </span>
                              </span>
                            )}
                          </div>
                        </td>

                        <td>
                          <div className="admin-actions-group">
                            <button
                              type="button"
                              className="admin-details-btn"
                              aria-expanded={isExpanded}
                              aria-controls={`order-details-${order.orderId}`}
                              onClick={() => handleToggleExpand(order.orderId)}
                            >
                              <span>Detalhes</span>
                              {isExpanded ? (
                                <ChevronUp size={15} aria-hidden="true" />
                              ) : (
                                <ChevronDown size={15} aria-hidden="true" />
                              )}
                            </button>
                            {order.status !== 'PAID' && order.status !== 'CANCELLED' && (
                              <div className="admin-cancel-area">
                                {confirmingCancelId === order.orderId ? (
                                  <div
                                    className="admin-cancel-confirm"
                                    role="group"
                                    aria-label={`Confirmar cancelamento do pedido ${order.protocol}`}
                                  >
                                    <span className="admin-cancel-confirm__text">
                                      Cancelar este pedido?
                                    </span>
                                    <button
                                      type="button"
                                      className="admin-cancel-btn admin-cancel-btn--confirm"
                                      onClick={() => void handleConfirmCancel(order.orderId)}
                                      disabled={cancellingOrderId === order.orderId}
                                    >
                                      <Check size={15} aria-hidden="true" />
                                      <span>
                                        {cancellingOrderId === order.orderId
                                          ? 'Cancelando...'
                                          : 'Confirmar'}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      className="admin-cancel-btn"
                                      onClick={handleDismissCancel}
                                      disabled={cancellingOrderId === order.orderId}
                                    >
                                      <span>Voltar</span>
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    className="admin-cancel-btn"
                                    aria-label={`Cancelar pedido ${order.protocol}`}
                                    onClick={() => handleRequestCancel(order.orderId)}
                                  >
                                    <Ban size={15} aria-hidden="true" />
                                    <span>Cancelar</span>
                                  </button>
                                )}
                                {cancelError?.orderId === order.orderId && (
                                  <span className="admin-cancel-error" role="alert">
                                    {cancelError.message}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr
                          id={`order-details-${order.orderId}`}
                          className="admin-details-row"
                        >
                          <td colSpan={9}>
                            <div className="admin-details-box">
                              <div className="admin-details-meta-grid">
                                <div>
                                  <span className="admin-details-label">Pedido ID</span>
                                  <span className="admin-mono">{order.orderId}</span>
                                </div>
                                <div>
                                  <span className="admin-details-label">Provedor</span>
                                  <span>{PROVIDER_LABEL[order.provider]}</span>
                                </div>
                                <div>
                                  <span className="admin-details-label">Cobrança / Ref.</span>
                                  <span className="admin-mono">
                                    {order.providerChargeId || '—'}
                                  </span>
                                </div>
                                <div>
                                  <span className="admin-details-label">Indicação (Referral)</span>
                                  <span className="admin-mono">{order.referralCode || '—'}</span>
                                </div>
                                <div>
                                  <span className="admin-details-label">Atualizado em</span>
                                  <span className="admin-mono">
                                    {formatDateTime(order.updatedAt)}
                                  </span>
                                </div>
                                <div>
                                  <span className="admin-details-label">Pago em</span>
                                  <span className="admin-mono">{formatDateTime(order.paidAt)}</span>
                                </div>
                              </div>

                              <div className="admin-details-items">
                                <h3 className="admin-details-subtitle">
                                  Itens do pedido ({order.totalQuantity}{' '}
                                  {order.totalQuantity === 1 ? 'fantasia' : 'fantasias'})
                                </h3>
                                <ul className="admin-details-item-list">
                                  {order.items.map((item, idx) => (
                                    <li
                                      key={`${order.orderId}-detail-${item.alaId}-${item.size}-${idx}`}
                                      className="admin-details-item-row"
                                    >
                                      <span>
                                        <strong>{item.quantity}×</strong> {item.code} · {item.title}{' '}
                                        (Tam. <strong>{item.size}</strong>)
                                        {item.participantName
                                          ? ` — Componente: ${item.participantName}`
                                          : ''}
                                      </span>
                                      <span className="admin-mono">
                                        {formatBrl(item.unitPriceBrl)} un. →{' '}
                                        <strong>{formatBrl(item.subtotalBrl)}</strong>
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                                {order.discountBrl > 0 && (
                                  <p className="admin-details-discount">
                                    Subtotal: {formatBrl(order.subtotalBrl)} · Desconto:{' '}
                                    -{formatBrl(order.discountBrl)}
                                    {order.couponCode ? ` (Cupom ${order.couponCode})` : ''} · Total
                                    final: <strong>{formatBrl(order.amountBrl)}</strong>
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Paginação */}
          <nav className="admin-pagination" aria-label="Paginação dos pedidos">
            <p className="admin-muted">
              Mostrando <strong>{rangeStart}</strong>–<strong>{rangeEnd}</strong> de{' '}
              <strong>{orders.length}</strong> pedidos
            </p>
            <div className="admin-pagination__controls">
              <button
                type="button"
                className="admin-page-btn"
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                disabled={currentPage <= 1}
              >
                <ChevronLeft size={16} aria-hidden="true" />
                <span>Anterior</span>
              </button>
              <span className="admin-page-indicator">
                Página <strong>{currentPage}</strong> de <strong>{totalPages}</strong>
              </span>
              <button
                type="button"
                className="admin-page-btn"
                onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={currentPage >= totalPages}
              >
                <span>Próxima</span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          </nav>
        </>
      )}
    </section>
  );
}
