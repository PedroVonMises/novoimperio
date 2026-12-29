import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { ActionButton } from '../ui/ActionButton';
import { ReveillonPriceTicket } from '../ui/ReveillonAssets';
import { useDialogFocusTrap } from '../../hooks/useDialogFocusTrap';
import { useTheme } from '../../hooks/useThemeMode';
import { useReveillonPromo } from '../../hooks/useReveillonPromo';
import {
  ALAS_2027,
  formatBrl,
  LOW_STOCK_THRESHOLD,
  getTotalRemaining,
  type AlaItem,
} from '../../data/alas';
import '../../styles/reveillon-promo.css';
import type { GalleryInspectItem } from '../sections/Enredo2027Section';

interface CostumeLightboxProps {
  alas?: readonly AlaItem[];
  items: readonly GalleryInspectItem[];
  currentIndex: number;
  onChangeIndex: (nextIndex: number) => void;
  onClose: () => void;
  onReserveAla: (alaId?: string) => void;
}

export function CostumeLightbox({
  alas = ALAS_2027,
  items,
  currentIndex,
  onChangeIndex,
  onClose,
  onReserveAla,
}: CostumeLightboxProps) {
  const { theme } = useTheme();
  const reveillon = useReveillonPromo();
  const isOpen = currentIndex >= 0 && currentIndex < items.length;
  const dialogRef = useDialogFocusTrap(isOpen, onClose);
  const [photoTab, setPhotoTab] = useState<'studio' | 'quadra'>('studio');
  const [galleryIndex, setGalleryIndex] = useState<number>(0);

  useEffect(() => {
    setPhotoTab('studio');
    setGalleryIndex(0);
  }, [currentIndex]);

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
  const gallery = item.gallery && item.gallery.length > 1 ? item.gallery : undefined;
  const activeGalleryPhoto = gallery?.[galleryIndex] ?? gallery?.[0];
  const documentaryImage = (item as GalleryInspectItem & { documentaryImage?: string })
    .documentaryImage;
  const hasDocumentary = !gallery && Boolean(documentaryImage);
  const activeStageImage = activeGalleryPhoto
    ? activeGalleryPhoto.src
    : photoTab === 'quadra' && documentaryImage
      ? documentaryImage
      : item.image;
  const activeStageAlt = activeGalleryPhoto
    ? (activeGalleryPhoto.alt ?? `${item.title} - ${activeGalleryPhoto.label}`)
    : photoTab === 'quadra' && documentaryImage
      ? `${item.title} - Registro Real na Quadra`
      : item.title;
  const matchedAla = item.alaId ? alas.find((ala) => ala.id === item.alaId) : undefined;
  const isMatchedAlaSoldOut = matchedAla ? getTotalRemaining(matchedAla) <= 0 : false;
  const isMatchedAlaPromo = matchedAla ? reveillon.isAlaPromo(matchedAla.id) : false;

  return (
    <div
      className="ni-backdrop"
      data-polarity={theme}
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
          <img src={activeStageImage} alt={activeStageAlt} />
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

            {gallery && (
              <div
                className="lightbox-photo-tabs"
                role="tablist"
                aria-label="Alternar foto da fantasia"
              >
                {gallery.map((photo, idx) => (
                  <button
                    key={photo.src}
                    type="button"
                    role="tab"
                    aria-selected={galleryIndex === idx}
                    className="lightbox-photo-tabs__btn"
                    onClick={() => setGalleryIndex(idx)}
                  >
                    {photo.label}
                  </button>
                ))}
              </div>
            )}

            {hasDocumentary && (
              <div
                className="lightbox-photo-tabs"
                role="tablist"
                aria-label="Alternar foto da fantasia"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={photoTab === 'studio'}
                  className="lightbox-photo-tabs__btn"
                  onClick={() => setPhotoTab('studio')}
                >
                  Protótipo de Estúdio
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={photoTab === 'quadra'}
                  className="lightbox-photo-tabs__btn"
                  onClick={() => setPhotoTab('quadra')}
                >
                  Registro Real na Quadra
                </button>
              </div>
            )}

            <div>
              {isMatchedAlaPromo && matchedAla && (
                <div style={{ marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <ReveillonPriceTicket />
                  <span className="ala-price-regular">{formatBrl(matchedAla.priceBrl)}</span>
                </div>
              )}
              <h2 id="lightbox-title" className="t-h3">
                {item.title}
              </h2>
              <p className="muted" style={{ fontSize: '0.875rem', marginTop: '6px' }}>
                {isMatchedAlaPromo
                  ? 'Promoção de Réveillon até 31/12 às 23h59 · ' + item.subtitle
                  : item.subtitle}
              </p>
            </div>

            <p style={{ fontSize: '0.9375rem', lineHeight: 1.65 }}>{item.description}</p>

            <p className="muted" style={{ fontSize: '0.875rem' }}>{item.detailNote}</p>

            {matchedAla && (
              <div className="lightbox-stock" aria-label="Disponibilidade por tamanho">
                <div className="lightbox-stock__head">
                  <span className="t-eyebrow t-eyebrow--accent">Vagas por tamanho</span>
                  <span className="lightbox-stock__total">
                    {getTotalRemaining(matchedAla)} vagas no total
                  </span>
                </div>
                <div
                  className={
                    matchedAla.availableSizes.length > 5
                      ? 'lightbox-stock__grid lightbox-stock__grid--extended'
                      : 'lightbox-stock__grid'
                  }
                >
                  {matchedAla.availableSizes.map((size) => {
                    const count = matchedAla.stockBySize[size] ?? 0;
                    const isLow = count > 0 && count <= LOW_STOCK_THRESHOLD;
                    return (
                      <span
                        key={size}
                        className={`lightbox-stock__badge${
                          isLow ? ' lightbox-stock__badge--low' : ''
                        }`}
                      >
                        <strong>{size}</strong>
                        <span>{count > 0 ? `${count} vagas` : 'Esgotado'}</span>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div className="lightbox-cta-stack">
            <ActionButton
              intent="purchase"
              disabled={isMatchedAlaSoldOut}
              onClick={() => {
                if (isMatchedAlaSoldOut) return;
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
