import { useEffect } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { ActionButton } from '../ui/ActionButton';
import { useDialogFocusTrap } from '../../hooks/useDialogFocusTrap';
import type { GalleryInspectItem } from '../sections/Enredo2027Section';

interface CostumeLightboxProps {
  items: readonly GalleryInspectItem[];
  currentIndex: number;
  onChangeIndex: (nextIndex: number) => void;
  onClose: () => void;
  onReserveAla: (alaId?: string) => void;
}

export function CostumeLightbox({
  items,
  currentIndex,
  onChangeIndex,
  onClose,
  onReserveAla,
}: CostumeLightboxProps) {
  const isOpen = currentIndex >= 0 && currentIndex < items.length;
  const dialogRef = useDialogFocusTrap(isOpen, onClose);

  useEffect(() => {
    if (!isOpen || items.length <= 1) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        onChangeIndex((currentIndex + 1) % items.length);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        onChangeIndex((currentIndex - 1 + items.length) % items.length);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isOpen, currentIndex, items.length, onChangeIndex]);

  if (!isOpen) return null;
  const item = items[currentIndex];
  const hasMultiple = items.length > 1;

  return (
    <div
      className="ni-backdrop"
      data-polarity="dark"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="lightbox-title"
        className="ni-lightbox"
        tabIndex={-1}
      >
        <div className="ni-lightbox__stage">
          <img src={item.image} alt={item.title} />
        </div>

        <div className="ni-lightbox__panel">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <span className="t-eyebrow t-eyebrow--accent">
                {item.code} {hasMultiple ? `· ${currentIndex + 1}/${items.length}` : ''}
              </span>
              <ActionButton
                intent="cancel"
                size="sm"
                aria-label="Fechar galeria"
                onClick={onClose}
              >
                <X size={18} aria-hidden="true" />
                <span>Fechar</span>
              </ActionButton>
            </div>

            <div>
              <h2 id="lightbox-title" className="t-h3">
                {item.title}
              </h2>
              <p className="muted" style={{ fontSize: '0.875rem', marginTop: '6px' }}>
                {item.subtitle}
              </p>
            </div>

            <p style={{ fontSize: '0.9375rem', lineHeight: 1.65 }}>{item.description}</p>

            <p className="placeholder-tag">{item.detailNote}</p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginTop: '28px', paddingTop: '20px', borderTop: '1px solid var(--ni-obsidian-border)' }}>
            <ActionButton
              intent="confirm"
              onClick={() => {
                onClose();
                onReserveAla(item.alaId);
              }}
            >
              Comprar Fantasia 2027
            </ActionButton>

            {hasMultiple && (
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <ActionButton
                  intent="proceed"
                  size="sm"
                  style={{ flex: 1 }}
                  onClick={() => onChangeIndex((currentIndex - 1 + items.length) % items.length)}
                >
                  <ArrowLeft size={16} aria-hidden="true" />
                  Anterior
                </ActionButton>
                <ActionButton
                  intent="proceed"
                  size="sm"
                  style={{ flex: 1 }}
                  onClick={() => onChangeIndex((currentIndex + 1) % items.length)}
                >
                  Próxima
                  <ArrowRight size={16} aria-hidden="true" />
                </ActionButton>
              </div>
            )}

            <ActionButton intent="cancel" size="sm" onClick={onClose}>
              <ArrowLeft size={16} aria-hidden="true" />
              Voltar à Página
            </ActionButton>
          </div>
        </div>
      </div>
    </div>
  );
}
