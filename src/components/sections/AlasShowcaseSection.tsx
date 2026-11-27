import { useEffect, useState } from 'react';
import { CalendarClock, Info, RotateCcw } from 'lucide-react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useReducedMotion } from 'motion/react';
import { SectionShell } from '../ui/SectionShell';
import { ActionButton } from '../ui/ActionButton';
import { ScrollReveal } from '../ui/MotionPrimitives';
import { PaymentMethodsIcons } from '../ui/PaymentMethodsIcons';
import '../../styles/alas-social.css';
import {
  ALA_CATEGORIES,
  ALAS_2027,
  formatBrl,
  getLowStockNote,
  type AlaCategory,
  type AlaItem,
} from '../../data/alas';

interface AlasShowcaseSectionProps {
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
  onInspectAla,
  onReserveAla,
}: AlasShowcaseSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<AlaCategory>('Todas');
  const [cardViews, setCardViews] = useState<Record<string, 'studio' | 'quadra'>>({});
  const [gridRef] = useAutoAnimate<HTMLDivElement>({ duration: 240 });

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

  const filteredAlas =
    selectedCategory === 'Todas'
      ? ALAS_2027
      : ALAS_2027.filter((ala) => ala.category === selectedCategory);

  const hasActiveFilter = selectedCategory !== 'Todas';

  return (
    <SectionShell id="alas" ariaLabelledBy="alas-heading">
      <ScrollReveal>
        <div className="section-head">
          <div className="section-head__copy">
            <h2 id="alas-heading" className="t-h2">
              Fantasias & Alas 2027
            </h2>
            <p className="t-lead muted">
              Escolha sua fantasia para os 70 anos da escola. Pagamento simples por Pix, Cartão ou
              Boleto: você revisa tudo com calma antes de pagar.
            </p>
          </div>
        </div>
      </ScrollReveal>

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

      <div className="alas-toolbar" role="region" aria-label="Escolher tipo de fantasia">
        <div className="alas-filters">
          <span className="t-eyebrow muted" style={{ marginRight: '6px' }}>
            Tipo de ala:
          </span>
          {ALA_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              className="ni-pill"
              aria-pressed={selectedCategory === category}
              onClick={() => setSelectedCategory(category)}
            >
              {category}
            </button>
          ))}
        </div>

        {hasActiveFilter && (
          <ActionButton
            intent="cancel"
            size="sm"
            onClick={() => setSelectedCategory('Todas')}
          >
            <RotateCcw size={15} aria-hidden="true" />
            Mostrar Todas
          </ActionButton>
        )}
      </div>

      <div ref={gridRef} className="grid-3">
        {filteredAlas.map((ala, idx) => {
          const hasDocumentary = Boolean(ala.documentaryImage);
          const activeView = hasDocumentary ? (cardViews[ala.id] ?? 'studio') : 'studio';
          const displayedImage =
            activeView === 'quadra' && ala.documentaryImage ? ala.documentaryImage : ala.image;
          const lowStockNote = getLowStockNote(ala);

          return (
            <ScrollReveal key={ala.id} delay={idx * 0.06} className="ala-card interactive-card">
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
                  srcSet={`${displayedImage.replace('.webp', '-sm.webp')} 580w, ${displayedImage} 840w`}
                  sizes="(max-width: 599px) 92vw, (max-width: 900px) 46vw, 30vw"
                  alt={
                    activeView === 'quadra'
                      ? `Registro real na quadra da ala ${ala.title} (${ala.code}) da A.C.S.E.G.R.E.S. Novo Império`
                      : `Fantasia ${ala.title} (${ala.code}) da A.C.S.E.G.R.E.S. Novo Império para o Carnaval 2027`
                  }
                  width={840}
                  height={1120}
                  loading="lazy"
                  decoding="async"
                  style={{ objectPosition: activeView === 'quadra' ? '50% 25%' : ala.objectPosition }}
                />
                <div className="ala-card__scrim" aria-hidden="true" />
              </div>

              <div className="ala-card__body">
                <div>
                  <div className="ala-card__meta-row">
                    <span className="ala-card__meta-chip">
                      {ala.code} · {ala.category}
                    </span>
                    <span className="t-eyebrow t-eyebrow--accent">{ala.chapter}</span>
                  </div>
                  <h3 className="t-h3" style={{ marginTop: '8px' }}>
                    {ala.title}
                  </h3>
                </div>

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
                    <span className="t-eyebrow muted">VALOR DE REFERÊNCIA</span>
                    <p className="ala-price-value" data-assumed="true">
                      {formatBrl(ala.priceBrl)}
                    </p>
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
                    onClick={() => onReserveAla(ala.id)}
                  >
                    Comprar Fantasia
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
