import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, CalendarClock, CheckCircle, Info, RotateCcw } from 'lucide-react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useReducedMotion } from 'motion/react';
import { SectionShell } from '../ui/SectionShell';
import { ActionButton } from '../ui/ActionButton';
import { ScrollReveal } from '../ui/MotionPrimitives';
import { PaymentMethodsIcons } from '../ui/PaymentMethodsIcons';
import { ReveillonPriceTicket } from '../ui/ReveillonAssets';
import { ReveillonPromoBanner } from '../ui/ReveillonPromoBanner';
import { useReveillonPromo } from '../../hooks/useReveillonPromo';
import '../../styles/alas-social.css';
import '../../styles/reveillon-promo.css';
import {
  ALAS_2027,
  formatBrl,
  getTotalRemaining,
  getLowStockNote,
  type AlaItem,
} from '../../data/alas';

interface AlasShowcaseSectionProps {
  alas?: readonly AlaItem[];
  onInspectAla: (ala: AlaItem) => void;
  onReserveAla: (alaId: string) => void;
}

const PARADE_TARGET_MS = new Date('2027-01-30T22:00:00-03:00').getTime();

interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  hasArrived: boolean;
}

function computeCountdown(): CountdownParts {
  const diff = PARADE_TARGET_MS - Date.now();
  if (diff <= 0) {
    return { days: 0, hours: 0, minutes: 0, hasArrived: true };
  }
  const totalMinutes = Math.floor(diff / 60_000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  return { days, hours, minutes, hasArrived: false };
}

function useIsSeniorMode(): boolean {
  const [isSenior, setIsSenior] = useState<boolean>(
    () => typeof document !== 'undefined' && document.documentElement.dataset.senior === 'true',
  );

  useEffect(() => {
    const root = document.documentElement;
    const sync = () => setIsSenior(root.dataset.senior === 'true');
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['data-senior'] });
    return () => observer.disconnect();
  }, []);

  return isSenior;
}

export function AlasShowcaseSection({
  alas = ALAS_2027,
  onInspectAla,
  onReserveAla,
}: AlasShowcaseSectionProps) {
  const [availableOnly, setAvailableOnly] = useState(false);
  const [promoOnly, setPromoOnly] = useState(false);
  const [sortOrder, setSortOrder] = useState<'none' | 'asc' | 'desc'>('none');
  const [cardViews, setCardViews] = useState<Record<string, 'studio' | 'quadra'>>({});
  const [cardGalleryIndex, setCardGalleryIndex] = useState<Record<string, number>>({});
  const [gridRef] = useAutoAnimate<HTMLDivElement>({ duration: 240 });

  const reveillon = useReveillonPromo();
  const prefersReducedMotion = useReducedMotion();
  const isSeniorMode = useIsSeniorMode();
  const staticCountdown = Boolean(prefersReducedMotion || isSeniorMode);
  const [countdown, setCountdown] = useState<CountdownParts>(() => computeCountdown());

  useEffect(() => {
    setCountdown(computeCountdown());
    if (staticCountdown) return;
    const timer = window.setInterval(() => {
      setCountdown(computeCountdown());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [staticCountdown]);

  const alaNumber = (ala: AlaItem) => Number(ala.code.replace(/\D/g, '')) || 0;
  const isSoldOut = (ala: AlaItem) => getTotalRemaining(ala) <= 0;

  const promoAlas = [...alas]
    .filter((ala) => reveillon.isAlaPromo(ala.id))
    .sort((a, b) => alaNumber(a) - alaNumber(b));

  const effectivePromoOnly = reveillon.isActive && promoOnly;

  let filteredAlas: AlaItem[] = [...alas];
  if (effectivePromoOnly) {
    filteredAlas = filteredAlas.filter((ala) => reveillon.isAlaPromo(ala.id));
  }
  if (availableOnly) {
    filteredAlas = filteredAlas.filter((ala) => getTotalRemaining(ala) > 0);
  }

  if (sortOrder === 'asc') {
    filteredAlas = [...filteredAlas].sort((a, b) => alaNumber(a) - alaNumber(b));
  } else if (sortOrder === 'desc') {
    filteredAlas = [...filteredAlas].sort((a, b) => alaNumber(b) - alaNumber(a));
  } else if (reveillon.isActive) {
    // Durante o Réveillon (até 31/12 23h59): as 7 alas promocionais vêm no topo em ordem numérica,
    // seguidas das demais alas disponíveis e por fim as esgotadas.
    filteredAlas = [...filteredAlas].sort((a, b) => {
      const aPromo = reveillon.isAlaPromo(a.id);
      const bPromo = reveillon.isAlaPromo(b.id);
      if (aPromo && !bPromo) return -1;
      if (!aPromo && bPromo) return 1;
      const aOut = isSoldOut(a);
      const bOut = isSoldOut(b);
      if (!aOut && bOut) return -1;
      if (aOut && !bOut) return 1;
      return alaNumber(a) - alaNumber(b);
    });
  } else if (availableOnly) {
    filteredAlas = [...filteredAlas].sort((a, b) => alaNumber(a) - alaNumber(b));
  } else {
    // Padrão fora da promoção: fantasias esgotadas no topo, depois em ordem numérica das Alas.
    filteredAlas = [...filteredAlas].sort((a, b) => {
      const aOut = isSoldOut(a);
      const bOut = isSoldOut(b);
      if (aOut && !bOut) return -1;
      if (!aOut && bOut) return 1;
      return alaNumber(a) - alaNumber(b);
    });
  }

  const hasActiveFilter = availableOnly || effectivePromoOnly || sortOrder !== 'none';

  return (
    <SectionShell id="alas" ariaLabelledBy="alas-heading">
      <ScrollReveal>
        <div className="section-head">
          <div className="section-head__copy">
            <h2 id="alas-heading" className="t-h2">
              Fantasias & Alas 2027
            </h2>
            <p className="t-lead muted">
              Escolha sua fantasia para os 70 anos da escola. Pagamento simples por Pix ou
              Cartão: você revisa tudo com calma antes de pagar.
            </p>
          </div>
        </div>
      </ScrollReveal>

      {reveillon.isActive ? (
        <ReveillonPromoBanner
          promoAlas={promoAlas}
          promoPriceBrl={reveillon.promoPriceBrl}
          remaining={reveillon.remaining}
          isStaticDisplay={reveillon.isStaticDisplay}
          promoFilterActive={effectivePromoOnly}
          onTogglePromoFilter={() => setPromoOnly((v) => !v)}
          onSelectPromoAla={(alaId) => onReserveAla(alaId)}
        />
      ) : (
        <div className="alas-briefing" aria-label="Contagem regressiva para o desfile 2027">
          <div className="parade-countdown">
            <div className="parade-countdown__head">
              <span className="t-eyebrow t-eyebrow--accent parade-countdown__title">
                <CalendarClock size={15} aria-hidden="true" />
                30 de janeiro de 2027 - Sambão do Povo
              </span>
            </div>

            {countdown.hasArrived ? (
              <p className="parade-countdown__arrived">
                Chegou o grande desfile dos 70 anos no Sambão do Povo!
              </p>
            ) : (
              <div className="parade-countdown__units" aria-live="off">
                <div className="parade-countdown__cell">
                  <span className="parade-countdown__value">
                    {String(countdown.days).padStart(2, '0')}
                  </span>
                  <span className="parade-countdown__label">dias</span>
                </div>
                <div className="parade-countdown__cell">
                  <span className="parade-countdown__value">
                    {String(countdown.hours).padStart(2, '0')}
                  </span>
                  <span className="parade-countdown__label">horas</span>
                </div>
                <div className="parade-countdown__cell">
                  <span className="parade-countdown__value">
                    {String(countdown.minutes).padStart(2, '0')}
                  </span>
                  <span className="parade-countdown__label">min</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="alas-toolbar" role="region" aria-label="Filtrar fantasias">
        <div className="alas-filters">
          <span className="t-eyebrow muted" style={{ marginRight: '6px' }}>
            Filtro:
          </span>
          {reveillon.isActive && (
            <button
              type="button"
              className="ni-pill"
              aria-pressed={effectivePromoOnly}
              onClick={() => setPromoOnly((v) => !v)}
            >
              Promoção Réveillon · {formatBrl(reveillon.promoPriceBrl)} ({promoAlas.length})
            </button>
          )}
          <button
            type="button"
            className="ni-pill"
            aria-pressed={availableOnly}
            onClick={() => setAvailableOnly((v) => !v)}
          >
            <CheckCircle size={15} aria-hidden="true" />
            Apenas fantasias disponíveis
          </button>
          <button
            type="button"
            className="ni-pill"
            aria-pressed={sortOrder === 'asc'}
            onClick={() => setSortOrder((v) => (v === 'asc' ? 'none' : 'asc'))}
          >
            <ArrowUp size={15} aria-hidden="true" />
            Ordem Crescente
          </button>
          <button
            type="button"
            className="ni-pill"
            aria-pressed={sortOrder === 'desc'}
            onClick={() => setSortOrder((v) => (v === 'desc' ? 'none' : 'desc'))}
          >
            <ArrowDown size={15} aria-hidden="true" />
            Ordem Decrescente
          </button>
        </div>

        {hasActiveFilter && (
          <ActionButton
            intent="cancel"
            size="sm"
            onClick={() => {
              setAvailableOnly(false);
              setPromoOnly(false);
              setSortOrder('none');
            }}
          >
            <RotateCcw size={15} aria-hidden="true" />
            Limpar Filtros
          </ActionButton>
        )}
      </div>

      <div ref={gridRef} className="grid-3">
        {filteredAlas.map((ala, idx) => {
          const gallery = ala.gallery && ala.gallery.length > 1 ? ala.gallery : undefined;
          const activeGalleryIdx = gallery ? (cardGalleryIndex[ala.id] ?? 0) : 0;
          const activeGalleryItem = gallery?.[activeGalleryIdx];
          const hasDocumentary = !gallery && Boolean(ala.documentaryImage);
          const activeView = hasDocumentary ? (cardViews[ala.id] ?? 'studio') : 'studio';
          const displayedImage = activeGalleryItem
            ? activeGalleryItem.src
            : activeView === 'quadra' && ala.documentaryImage
              ? ala.documentaryImage
              : ala.image;
          const displayedAlt = activeGalleryItem?.alt
            ? activeGalleryItem.alt
            : activeView === 'quadra'
              ? `Registro real na quadra da ala ${ala.title} (${ala.code}) da A.C.S.E.G.R.E.S. Novo Império`
              : `Fantasia ${ala.title} (${ala.code}) da A.C.S.E.G.R.E.S. Novo Império para o Carnaval 2027`;
          const displayedObjectPosition = activeGalleryItem?.objectPosition
            ? activeGalleryItem.objectPosition
            : activeView === 'quadra'
              ? '50% 25%'
              : ala.objectPosition;
          const lowStockNote = getLowStockNote(ala);
          const soldOut = getTotalRemaining(ala) <= 0;
          const isPromoAla = reveillon.isAlaPromo(ala.id);
          const effectivePrice = reveillon.getEffectivePrice(ala);

          return (
            <ScrollReveal
              key={ala.id}
              delay={idx * 0.06}
              className={`ala-card interactive-card${isPromoAla ? ' ala-card--reveillon' : ''}`}
            >
              <div
                className="media-frame ala-card__media"
                onClick={() => onInspectAla(ala)}
                role="button"
                tabIndex={0}
                aria-label={`Ampliar detalhes da ${ala.code} - ${ala.title}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onInspectAla(ala);
                  }
                }}
              >
                <img
                  src={displayedImage}
                  srcSet={
                    displayedImage.endsWith('.webp')
                      ? `${displayedImage.replace('.webp', '-sm.webp')} 580w, ${displayedImage} 840w`
                      : undefined
                  }
                  sizes="(max-width: 599px) 92vw, (max-width: 900px) 46vw, 30vw"
                  alt={displayedAlt}
                  width={840}
                  height={1120}
                  loading="lazy"
                  decoding="async"
                  style={{ objectPosition: displayedObjectPosition }}
                />
                <div className="ala-card__scrim" aria-hidden="true" />
              </div>

              <div className="ala-card__body">
                <div>
                  <div className="ala-card__meta-row">
                    <span className="ala-card__meta-chip">
                      {ala.code} · {ala.category}
                    </span>
                    {isPromoAla && !soldOut && <ReveillonPriceTicket />}
                    {soldOut && <span className="ala-card__soldout-badge">ESGOTADO</span>}
                  </div>
                  <h3 className="t-h3" style={{ marginTop: '8px' }}>
                    {ala.title}
                  </h3>
                </div>

                {gallery && (
                  <div
                    className="ala-view-toggle"
                    role="group"
                    aria-label={`Alternar foto da ${ala.title}`}
                  >
                    {gallery.map((photo, photoIdx) => (
                      <button
                        key={photo.src}
                        type="button"
                        className="ala-view-toggle__btn"
                        aria-pressed={activeGalleryIdx === photoIdx}
                        onClick={() =>
                          setCardGalleryIndex((prev) => ({ ...prev, [ala.id]: photoIdx }))
                        }
                      >
                        {photo.label}
                      </button>
                    ))}
                  </div>
                )}

                {hasDocumentary && (
                  <div
                    className="ala-view-toggle"
                    role="group"
                    aria-label={`Alternar foto da ${ala.title}`}
                  >
                    <button
                      type="button"
                      className="ala-view-toggle__btn"
                      aria-pressed={activeView === 'studio'}
                      onClick={() => setCardViews((prev) => ({ ...prev, [ala.id]: 'studio' }))}
                    >
                      Estúdio
                    </button>
                    <button
                      type="button"
                      className="ala-view-toggle__btn"
                      aria-pressed={activeView === 'quadra'}
                      onClick={() => setCardViews((prev) => ({ ...prev, [ala.id]: 'quadra' }))}
                    >
                      Na Quadra
                    </button>
                  </div>
                )}

                <p className="muted" style={{ fontSize: '1rem', lineHeight: 1.6 }}>
                  {ala.description}
                </p>

                {lowStockNote && (
                  <p className="ala-stock-note">
                    <Info size={16} aria-hidden="true" />
                    <span>{lowStockNote}</span>
                  </p>
                )}

                <div className="ala-price-row">
                  <div>
                    <span className="t-eyebrow muted">
                      {isPromoAla ? 'PROMOÇÃO DE RÉVEILLON' : 'VALOR DE REFERÊNCIA'}
                    </span>
                    {isPromoAla ? (
                      <div className="ala-price-compare">
                        <span className="ala-price-regular" aria-label={`Valor anterior ${formatBrl(ala.priceBrl)}`}>
                          {formatBrl(ala.priceBrl)}
                        </span>
                        <p className="ala-price-value ala-price-value--reveillon">
                          {formatBrl(effectivePrice)}
                        </p>
                      </div>
                    ) : (
                      <p className="ala-price-value" data-assumed="true">
                        {formatBrl(effectivePrice)}
                      </p>
                    )}
                  </div>
                  <PaymentMethodsIcons />
                </div>

                <div className="ala-card__actions">
                  <ActionButton
                    intent="proceed"
                    size="sm"
                    onClick={() => onInspectAla(ala)}
                  >
                    Ver Detalhes
                  </ActionButton>
                  <ActionButton
                    intent="purchase"
                    size="sm"
                    disabled={soldOut}
                    onClick={() => onReserveAla(ala.id)}
                  >
                    {soldOut ? 'Esgotado' : 'Comprar Fantasia'}
                  </ActionButton>
                </div>
              </div>
            </ScrollReveal>
          );
        })}
      </div>
    </SectionShell>
  );
}
