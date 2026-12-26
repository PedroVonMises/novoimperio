import { MessageCircle, X } from 'lucide-react';
import { ActionButton } from '../../components/ui/ActionButton';
import { useDialogFocusTrap } from '../../hooks/useDialogFocusTrap';
import { formatPhoneInput } from '../../utils/phones';
import type { QuadraVisit } from '../../../shared/quadraVisit';
import { buyerWhatsappUrl } from '../attention';
import { formatDateTime, formatDay } from '../format';

interface VisitDayModalProps {
  day: string;
  visits: readonly QuadraVisit[];
  onClose: () => void;
}

export function VisitDayModal({ day, visits, onClose }: VisitDayModalProps) {
  const dialogRef = useDialogFocusTrap(true, onClose);
  const title = formatDay(day, { weekday: 'long', day: 'numeric', month: 'long' });
  const shortDay = formatDay(day, { day: '2-digit', month: '2-digit' });

  return (
    <div
      className="admin-modal-backdrop"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="visit-day-title"
        className="admin-modal"
        tabIndex={-1}
      >
        <header className="admin-modal__head">
          <div>
            <h2 id="visit-day-title" className="admin-panel__title">
              {title.charAt(0).toUpperCase() + title.slice(1)}
            </h2>
            <p className="admin-muted">
              {visits.length === 1 ? '1 visita pedida' : `${visits.length} visitas pedidas`}
            </p>
          </div>
          <ActionButton intent="cancel" size="icon" aria-label="Fechar" onClick={onClose}>
            <X size={20} aria-hidden="true" />
          </ActionButton>
        </header>
        <ul className="admin-visit-list">
          {visits.map((visit) => {
            const firstName = visit.name.split(' ')[0];
            const url = buyerWhatsappUrl(
              visit.whatsapp,
              `Olá, ${firstName}! Aqui é da Novo Império. Recebemos seu pedido de visita à quadra no dia ${shortDay} às ${visit.hour}.`,
            );
            return (
              <li key={visit.id}>
                <span className="admin-visit-list__hour admin-mono">{visit.hour}</span>
                <div className="admin-visit-list__person">
                  <strong>{visit.name}</strong>
                  <span className="admin-mono">{formatPhoneInput(visit.whatsapp)}</span>
                  <span className="admin-muted">Pedido em {formatDateTime(visit.createdAt)}</span>
                </div>
                {url && (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ni-btn ni-btn--confirm ni-btn--sm"
                    aria-label={`Chamar ${firstName} no WhatsApp`}
                  >
                    <MessageCircle size={17} aria-hidden="true" />
                    WhatsApp
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
