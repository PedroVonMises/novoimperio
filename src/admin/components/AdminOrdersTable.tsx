import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Eye, EyeOff, Filter, X } from 'lucide-react';
import { ActionButton } from '../../components/ui/ActionButton';
import type { AdminOrderDto } from '../types';
import { AdminOrderFilters, type AdminOrderFiltersProps } from './AdminOrderFilters';
import { AdminOrderRow } from './AdminOrderRow';

interface AdminOrdersTableProps extends AdminOrderFiltersProps {
  orders: readonly AdminOrderDto[];
  totalOrdersCount: number;
  maskCpfs: boolean;
  onToggleMaskCpfs: () => void;
  onClearFilters: () => void;
  onCancelOrder: (orderId: string) => Promise<void>;
}

const PAGE_SIZE = 25;

export function AdminOrdersTable({
  orders,
  totalOrdersCount,
  maskCpfs,
  onToggleMaskCpfs,
  onClearFilters,
  onCancelOrder,
  ...filterProps
}: AdminOrdersTableProps) {
  const { statusFilter, methodFilter, alaFilter, searchQuery, sortOrder } = filterProps;
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [expandedOrderIds, setExpandedOrderIds] = useState<Record<string, boolean>>({});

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
      <AdminOrderFilters {...filterProps} />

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
            <table role="table" className="admin-table admin-table--cards admin-table--orders">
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
                  <th role="columnheader" scope="col">Ações</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {paginatedOrders.map((order) => (
                  <AdminOrderRow
                    key={order.orderId}
                    order={order}
                    maskCpfs={maskCpfs}
                    isExpanded={Boolean(expandedOrderIds[order.orderId])}
                    onToggleExpand={handleToggleExpand}
                    onCancelOrder={onCancelOrder}
                  />
                ))}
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
