import { useEffect, useId, useState } from 'react';
import { Search } from 'lucide-react';
import type { AdminOrdersSort, AdminOrderStatus, AdminPaymentMethod } from '../types';

export interface AdminOrderFiltersProps {
  alaOptions: ReadonlyArray<{ alaId: string; label: string }>;
  statusFilter: '' | AdminOrderStatus;
  methodFilter: '' | AdminPaymentMethod;
  alaFilter: string;
  searchQuery: string;
  sortOrder: AdminOrdersSort;
  onStatusFilterChange: (value: '' | AdminOrderStatus) => void;
  onMethodFilterChange: (value: '' | AdminPaymentMethod) => void;
  onAlaFilterChange: (value: string) => void;
  onSearchQueryChange: (value: string) => void;
  onSortOrderChange: (value: AdminOrdersSort) => void;
}

export function AdminOrderFilters({
  alaOptions,
  statusFilter,
  methodFilter,
  alaFilter,
  searchQuery,
  sortOrder,
  onStatusFilterChange,
  onMethodFilterChange,
  onAlaFilterChange,
  onSearchQueryChange,
  onSortOrderChange,
}: AdminOrderFiltersProps) {
  const searchInputId = useId();
  const statusSelectId = useId();
  const methodSelectId = useId();
  const alaSelectId = useId();
  const sortSelectId = useId();

  const [localSearch, setLocalSearch] = useState<string>(searchQuery);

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

  return (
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
  );
}
