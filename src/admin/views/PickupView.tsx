import { useMemo, useState } from 'react';
import { Camera, PackageCheck, RotateCcw, X } from 'lucide-react';
import { filterAndSortOrders } from '../../../shared/orderFilters';
import { ActionButton } from '../../components/ui/ActionButton';
import { setOrderDelivered } from '../api';
import { AdminOrderAlerts } from '../components/AdminOrderAlerts';
import { QrScanner } from '../components/QrScanner';
import { formatDateTime, STATUS_LABEL } from '../format';
import type { AdminOrderDto } from '../types';

interface PickupViewProps {
  orders: readonly AdminOrderDto[];
  onChanged: () => Promise<void>;
}

const MAX_RESULTS = 20;

export function PickupView({ orders, onChanged }: PickupViewProps) {
  const [search, setSearch] = useState('');
  const [scanning, setScanning] = useState(false);

  const paid = orders.filter((order) => order.status === 'PAID');
  const delivered = paid.filter((order) => order.deliveredAt).length;

  const results = useMemo(
    () => (search.trim() ? filterAndSortOrders(orders, { search }) : []),
    [orders, search],
  );

  return (
    <section className="admin-panel" aria-labelledby="admin-pickup-heading">
      <header className="admin-panel__head">
        <h2 id="admin-pickup-heading" className="admin-panel__title">
          Retirada de fantasias
        </h2>
        <p className="admin-muted">
          <strong>{delivered}</strong> de <strong>{paid.length}</strong> pedidos pagos já entregues.
        </p>
      </header>

      <div className="admin-pickup-search">
        <div className="ni-field">
          <label htmlFor="admin-pickup-input" className="ni-label">
            Protocolo, nome ou CPF
          </label>
          <input
            id="admin-pickup-input"
            type="search"
            className="ni-input"
            autoComplete="off"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <ActionButton
          intent={scanning ? 'cancel' : 'proceed'}
          onClick={() => setScanning((open) => !open)}
        >
          {scanning ? <X size={17} aria-hidden="true" /> : <Camera size={17} aria-hidden="true" />}
          <span>{scanning ? 'Fechar câmera' : 'Ler QR do comprovante'}</span>
        </ActionButton>
      </div>

      {scanning && (
        <QrScanner
          onRead={(text) => {
            setSearch(text.slice(0, 80));
            setScanning(false);
          }}
        />
      )}

      <div role="status">
        {search.trim() && results.length === 0 && (
          <p className="admin-empty-inline">Nenhum pedido encontrado para “{search.trim()}”.</p>
        )}
        {results.length > MAX_RESULTS && (
          <p className="admin-muted">
            Mostrando {MAX_RESULTS} de {results.length}. Digite mais para refinar.
          </p>
        )}
      </div>

      <ul className="admin-pickup-list">
        {results.slice(0, MAX_RESULTS).map((order) => (
          <PickupCard key={order.orderId} order={order} onChanged={onChanged} />
        ))}
      </ul>
    </section>
  );
}

function PickupCard({ order, onChanged }: { order: AdminOrderDto; onChanged: () => Promise<void> }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const change = async (action: Parameters<typeof setOrderDelivered>[1]): Promise<void> => {
    setSaving(true);
    setError(null);
    try {
      await setOrderDelivered(order.orderId, action);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar. Tente de novo.');
    }
    // Recarrega também no erro: outro aparelho pode ter acabado de entregar.
    await onChanged();
    setConfirming(false);
    setSaving(false);
  };

  return (
    <li className="admin-pickup-card">
      <div className="admin-pickup-card__head">
        <div>
          <h3 className="admin-pickup-card__name">{order.buyer.name}</h3>
          <p className="admin-mono">
            {order.protocol} · CPF {order.buyer.cpfMasked}
          </p>
        </div>
        <span className={`admin-status-chip admin-status-chip--${order.status.toLowerCase()}`}>
          {STATUS_LABEL[order.status]}
        </span>
      </div>

      <ul className="admin-pickup-card__items">
        {order.items.map((item, index) => (
          <li key={`${item.alaId}-${item.size}-${index}`}>
            <strong>{item.quantity}×</strong> {item.code} {item.title}, tamanho{' '}
            <strong>{item.size}</strong>
            {item.participantName ? ` (${item.participantName})` : ''}
          </li>
        ))}
      </ul>

      {/* A entrega já aparece com data e nome logo abaixo. */}
      <AdminOrderAlerts order={{ ...order, deliveredAt: undefined }} />

      {order.deliveredAt ? (
        <div className="admin-pickup-card__action">
          <p>
            Entregue em <strong>{formatDateTime(order.deliveredAt)}</strong> por{' '}
            <strong>{order.deliveredBy ?? 'Diretoria'}</strong>.
          </p>
          <ActionButton intent="cancel" size="sm" disabled={saving} onClick={() => void change('undo_delivery')}>
            <RotateCcw size={16} aria-hidden="true" />
            <span>{saving ? 'Salvando…' : 'Desfazer entrega'}</span>
          </ActionButton>
        </div>
      ) : order.status === 'PAID' && confirming ? (
        <div
          className="admin-pickup-card__action"
          role="group"
          aria-label="Confirmar entrega com pagamento contestado"
        >
          <p>
            O pagamento foi contestado ou estornado em parte. Confira no Asaas antes de entregar.
          </p>
          <ActionButton
            intent="confirm"
            disabled={saving}
            onClick={() => void change('deliver_disputed')}
          >
            <PackageCheck size={17} aria-hidden="true" />
            <span>{saving ? 'Salvando…' : 'Entregar mesmo assim'}</span>
          </ActionButton>
          <ActionButton intent="cancel" disabled={saving} onClick={() => setConfirming(false)}>
            <X size={17} aria-hidden="true" />
            <span>Não entregar agora</span>
          </ActionButton>
        </div>
      ) : order.status === 'PAID' ? (
        <div className="admin-pickup-card__action">
          <ActionButton
            intent="confirm"
            disabled={saving}
            onClick={() => (order.paymentDispute ? setConfirming(true) : void change('deliver'))}
          >
            <PackageCheck size={17} aria-hidden="true" />
            <span>{saving ? 'Salvando…' : 'Marcar como entregue'}</span>
          </ActionButton>
        </div>
      ) : (
        <p className="admin-pickup-card__blocked">
          Não entregar: o pagamento deste pedido não está confirmado.
        </p>
      )}

      {error && (
        <p className="admin-cancel-error" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}
