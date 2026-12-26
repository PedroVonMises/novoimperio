import { useState } from 'react';
import { ReceiptText } from 'lucide-react';
import { ActionButton } from './ActionButton';
import type { StoredCheckoutData } from '../../utils/referral';

interface SavedOrdersProps {
  orders: readonly StoredCheckoutData[];
  onOpen: (protocol: string) => void;
  onRemove: (protocol: string) => void;
}

/** Pedidos guardados neste aparelho. Remover pede confirmação: o comprovante não volta. */
export function SavedOrders({ orders, onOpen, onRemove }: SavedOrdersProps) {
  const [confirmingProtocol, setConfirmingProtocol] = useState<string | null>(null);

  if (orders.length === 0) return null;

  return (
    <ul className="saved-orders" aria-label="Pedidos guardados neste aparelho">
      {orders.map(({ protocol, status }) => {
        const label = status === 'PAID' ? 'Meu comprovante' : 'Meu pedido';
        return (
          <li key={protocol} className="saved-orders__item">
            <p className="saved-orders__protocol">
              Pedido <strong>{protocol}</strong>
            </p>
            <ActionButton
              intent="confirm"
              size="sm"
              aria-label={`${label}, pedido ${protocol}`}
              onClick={() => onOpen(protocol)}
            >
              <ReceiptText size={18} aria-hidden="true" />
              <span>{label}</span>
            </ActionButton>

            {confirmingProtocol === protocol ? (
              <div role="group" aria-label={`Remover ${protocol} deste aparelho`}>
                <p className="muted saved-orders__warning" role="status">
                  Sem ele, você vai precisar do WhatsApp da escola para consultar o pedido. Remover?
                </p>
                <div className="saved-orders__choices">
                  <ActionButton intent="cancel" size="sm" onClick={() => onRemove(protocol)}>
                    Sim, remover
                  </ActionButton>
                  <ActionButton
                    intent="proceed"
                    size="sm"
                    autoFocus
                    onClick={() => setConfirmingProtocol(null)}
                  >
                    Manter
                  </ActionButton>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="saved-orders__remove"
                aria-label={`Remover deste aparelho o pedido ${protocol}`}
                onClick={() => setConfirmingProtocol(protocol)}
              >
                Remover deste aparelho
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
