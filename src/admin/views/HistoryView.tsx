import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { fetchAdminHistory, type AdminAuditAction } from '../api';
import { formatDateTime } from '../format';
import { useOperationsView } from '../hooks/useOperationsView';

const ACTION_LABEL: Record<AdminAuditAction, string> = {
  LOGIN: 'Entrou no painel',
  ORDER_CANCELLED: 'Cancelou o pedido',
  ORDER_DELIVERED: 'Entregou o pedido',
  DELIVERY_UNDONE: 'Desfez a entrega',
  STOCK_SETTLED: 'Baixou o estoque do pedido',
  STOCK_RESOLVED: 'Marcou como resolvido o pedido',
  STOCK_ADJUSTED: 'Ajustou o estoque',
  DISPUTE_RESOLVED: 'Resolveu a contestação ou o estorno do pedido',
};

export function HistoryView({ onUnauthorized }: { onUnauthorized: (message?: string) => void }) {
  const { data: entries, error } = useOperationsView(fetchAdminHistory, onUnauthorized);

  return (
    <section className="admin-panel" aria-labelledby="admin-history-heading">
      <header className="admin-panel__head">
        <h2 id="admin-history-heading" className="admin-panel__title">
          Histórico
        </h2>
        <p className="admin-muted">
          Últimas 200 ações. A chave de acesso é compartilhada: o nome é o que a pessoa digitou ao
          entrar.
        </p>
      </header>

      {error ? (
        <p className="admin-alert admin-alert--danger" role="alert">
          {error}
        </p>
      ) : !entries ? (
        <LoadingSkeleton label="Carregando histórico" />
      ) : entries.length === 0 ? (
        <p className="admin-empty-inline">Nenhuma ação registrada ainda.</p>
      ) : (
        <div className="admin-table-scroll" role="region" aria-label="Tabela do histórico" tabIndex={0}>
          <table className="admin-table admin-table--compact admin-table--cards" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">Quando</th>
                <th scope="col" role="columnheader">Nome informado</th>
                <th scope="col" role="columnheader">Ação</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {entries.map((entry) => (
                <tr key={entry.id} role="row">
                  <td className="admin-mono" role="cell" data-label="Quando">{formatDateTime(entry.at)}</td>
                  <td role="cell" data-label="Nome">
                    {entry.operator}
                  </td>
                  <td role="cell" data-label="Ação">
                    {ACTION_LABEL[entry.action]}
                    {entry.protocol && <span className="admin-mono"> {entry.protocol}</span>}
                    {entry.detail && <span className="admin-muted"> ({entry.detail})</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
