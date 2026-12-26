import { useState } from 'react';
import { Ban, Check, ChevronDown, ChevronUp, Copy, Tag } from 'lucide-react';
import { formatBrl, formatDateTime, PROVIDER_LABEL, STATUS_LABEL } from '../format';
import type { AdminOrderDto } from '../types';
import { AdminMethodBadge } from './AdminMethodBadge';
import { AdminOrderAlerts } from './AdminOrderAlerts';

interface AdminOrderRowProps {
  order: AdminOrderDto;
  maskCpfs: boolean;
  isExpanded: boolean;
  onToggleExpand: (orderId: string) => void;
  onCancelOrder: (orderId: string) => Promise<void>;
}

export function AdminOrderRow({
  order,
  maskCpfs,
  isExpanded,
  onToggleExpand,
  onCancelOrder,
}: AdminOrderRowProps) {
  const [isCopied, setIsCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const displayCpf = maskCpfs
    ? order.buyer.cpfMasked
    : order.buyer.cpfFormatted || order.buyer.cpf || 'Não registrado';

  const handleCopyProtocol = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(order.protocol);
      setIsCopied(true);
      window.setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // Ignore clipboard permission denial
    }
  };

  const handleConfirmCancel = async (): Promise<void> => {
    setCancelling(true);
    setCancelError(null);
    try {
      await onCancelOrder(order.orderId);
      setConfirming(false);
    } catch (error) {
      setCancelError(
        error instanceof Error && error.message.trim().length > 0
          ? error.message
          : 'Não foi possível cancelar o pedido. Tente novamente.',
      );
    } finally {
      setCancelling(false);
    }
  };

  const handleDismissCancel = (): void => {
    setConfirming(false);
    setCancelError(null);
  };

  return (
    <>
      <tr role="row" className={isExpanded ? 'admin-row-expanded-parent' : undefined}>
        <td role="cell" data-label="Protocolo">
          <div className="admin-protocol-cell">
            <span className="admin-mono admin-protocol-code">{order.protocol}</span>
            <button
              type="button"
              className="admin-copy-btn"
              onClick={() => void handleCopyProtocol()}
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

        <td role="cell" data-label="Data/Hora" className="admin-mono admin-nowrap">
          {formatDateTime(order.createdAt)}
        </td>

        <td role="cell" data-label="Comprador">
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

        <td role="cell" data-label="CPF" className="admin-mono admin-nowrap">{displayCpf}</td>

        <td role="cell" data-label="Pagamento">
          <AdminMethodBadge method={order.method} installments={order.installments} />
        </td>

        <td role="cell" data-label="Status">
          <span className={`admin-status-chip admin-status-chip--${order.status.toLowerCase()}`}>
            {STATUS_LABEL[order.status]}
          </span>
          <AdminOrderAlerts order={order} />
        </td>

        <td role="cell" data-label="Fantasias">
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

        <td role="cell" data-label="Valor" className="admin-nowrap">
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

        <td role="cell" data-label="Ações">
          <div className="admin-actions-group">
            <button
              type="button"
              className="admin-details-btn"
              aria-expanded={isExpanded}
              aria-controls={`order-details-${order.orderId}`}
              onClick={() => onToggleExpand(order.orderId)}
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
                {confirming ? (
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
                      onClick={() => void handleConfirmCancel()}
                      disabled={cancelling}
                    >
                      <Check size={15} aria-hidden="true" />
                      <span>
                        {cancelling
                          ? 'Cancelando...'
                          : 'Confirmar'}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="admin-cancel-btn"
                      onClick={handleDismissCancel}
                      disabled={cancelling}
                    >
                      <span>Voltar</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="admin-cancel-btn"
                    aria-label={`Cancelar pedido ${order.protocol}`}
                    onClick={() => setConfirming(true)}
                  >
                    <Ban size={15} aria-hidden="true" />
                    <span>Cancelar</span>
                  </button>
                )}
                {cancelError && (
                  <span className="admin-cancel-error" role="alert">
                    {cancelError}
                  </span>
                )}
              </div>
            )}
          </div>
        </td>
      </tr>

      {isExpanded && (
        <tr
        role="row"
          id={`order-details-${order.orderId}`}
          className="admin-details-row"
        >
          <td role="cell" colSpan={9}>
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
    </>
  );
}
