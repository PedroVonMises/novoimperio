import { ArrowDownRight, Clock, Sparkles } from 'lucide-react';
import { formatBrl } from '../../data/alas';
import type { ChristmasPromoState } from '../../hooks/useChristmasPromo';
import '../../styles/christmas-promo.css';

interface ChristmasPromoBannerProps {
  promo: ChristmasPromoState;
  variant?: 'section' | 'hero' | 'checkout';
  onAction?: () => void;
}

function padTwo(value: number): string {
  return String(Math.max(0, value)).padStart(2, '0');
}

function formatCompactCountdown(promo: ChristmasPromoState): string {
  return `${padTwo(promo.hours)}h ${padTwo(promo.minutes)}m ${padTwo(promo.seconds)}s`;
}

export function ChristmasPromoBanner({
  promo,
  variant = 'section',
  onAction,
}: ChristmasPromoBannerProps) {
  if (!promo.isVisible) return null;

  const isActive = promo.isActive;
  const priceLabel = formatBrl(promo.promoPriceBrl);
  const compactTimer = formatCompactCountdown(promo);

  if (variant === 'hero') {
    return (
      <button
        type="button"
        className="christmas-promo-strip"
        onClick={onAction}
        aria-label={
          isActive
            ? `Especial de Natal: todas as fantasias por ${priceLabel}. Promoção temporária termina em ${compactTimer}. Ver fantasias.`
            : `Especial de Natal hoje às 23h59: todas as fantasias por ${priceLabel}. Começa em ${compactTimer}. Ver fantasias.`
        }
      >
        <span className="christmas-promo-strip__badge">
          <Sparkles size={14} aria-hidden="true" />
          <span>{isActive ? 'Especial de Natal' : 'Natal hoje às 23h59'}</span>
        </span>
        <span className="christmas-promo-strip__copy">
          Todas as fantasias por <strong>{priceLabel}</strong>{' '}
          <span className="christmas-promo-strip__timer" aria-live="off">
            · {isActive ? 'Termina em' : 'Começa em'} {compactTimer}
          </span>
        </span>
        <ArrowDownRight size={16} className="christmas-promo-strip__arrow" aria-hidden="true" />
      </button>
    );
  }

  if (variant === 'checkout') {
    if (!isActive) return null;
    return (
      <div className="christmas-promo-checkout" role="status">
        <span className="christmas-promo-checkout__head">
          <Sparkles size={15} aria-hidden="true" />
          <strong>Especial de Natal ativo · {priceLabel} por fantasia</strong>
        </span>
        <span className="christmas-promo-checkout__meta" aria-live="off">
          <Clock size={14} aria-hidden="true" />
          <span>Oferta temporária até 25/12 às 23h59 · termina em {compactTimer}</span>
        </span>
      </div>
    );
  }

  return (
    <div
      className={`christmas-promo ${isActive ? 'christmas-promo--active' : 'christmas-promo--upcoming'}`}
      role="region"
      aria-label="Aviso de Promoção Especial de Natal"
    >
      <div className="christmas-promo__copy">
        <div className="christmas-promo__eyebrow-row">
          <span className="christmas-promo__tag">
            <Sparkles size={14} aria-hidden="true" />
            <span>
              {isActive
                ? 'PROMOÇÃO TEMPORÁRIA DE NATAL · ATIVA AGORA'
                : 'PROMOÇÃO TEMPORÁRIA DE NATAL · HOJE 23h59 ATÉ 25/12 23h59'}
            </span>
          </span>
        </div>

        <p className="christmas-promo__title">
          {isActive
            ? `Todas as fantasias por ${priceLabel} neste Natal`
            : `Todas as fantasias por ${priceLabel} a partir das 23h59 de hoje`}
        </p>

        <p className="christmas-promo__desc">
          {isActive
            ? 'Oferta especial por tempo limitado até 25/12 às 23h59. Ao encerrar a contagem, os valores retornam automaticamente ao preço normal.'
            : 'Desconto temporário válido das 23h59 de hoje (24/12) até 23h59 do dia 25/12 (Natal). Ao iniciar o período, o desconto é aplicado automaticamente.'}
        </p>
      </div>

      <div
        className="christmas-promo__countdown"
        aria-label={
          isActive
            ? 'Tempo restante até o término da promoção de Natal'
            : 'Tempo restante até o início da promoção de Natal'
        }
      >
        <span className="christmas-promo__countdown-heading">
          <Clock size={14} aria-hidden="true" />
          <span>{isActive ? 'O desconto termina em' : 'A promoção começa em'}</span>
        </span>

        <div className="christmas-promo__units" aria-live="off">
          <div className="christmas-promo__cell">
            <span className="christmas-promo__value">{padTwo(promo.hours)}</span>
            <span className="christmas-promo__label">horas</span>
          </div>
          <div className="christmas-promo__cell">
            <span className="christmas-promo__value">{padTwo(promo.minutes)}</span>
            <span className="christmas-promo__label">min</span>
          </div>
          <div className="christmas-promo__cell">
            <span className="christmas-promo__value">{padTwo(promo.seconds)}</span>
            <span className="christmas-promo__label">seg</span>
          </div>
        </div>
      </div>
    </div>
  );
}
