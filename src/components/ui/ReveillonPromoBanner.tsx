import { ArrowDown, CheckCircle } from 'lucide-react';
import { ActionButton } from './ActionButton';
import { ReveillonStarburstCrest } from './ReveillonAssets';
import type { ReveillonCountdown } from '../../hooks/useReveillonPromo';
import { formatBrl, type AlaItem } from '../../data/alas';
import '../../styles/reveillon-promo.css';

interface ReveillonPromoBannerProps {
  promoAlas: readonly AlaItem[];
  promoPriceBrl: number;
  remaining: ReveillonCountdown;
  isStaticDisplay: boolean;
  promoFilterActive: boolean;
  onTogglePromoFilter: () => void;
  onSelectPromoAla: (alaId: string) => void;
}

export function ReveillonPromoBanner({
  promoAlas,
  promoPriceBrl,
  remaining,
  isStaticDisplay,
  promoFilterActive,
  onTogglePromoFilter,
  onSelectPromoAla,
}: ReveillonPromoBannerProps) {
  return (
    <aside
      className="reveillon-banner"
      aria-label={`Promoção de Réveillon Novo Império — ${promoAlas.length} alas por R$ 100 até 31 de dezembro às 23h59`}
    >
      <div className="reveillon-banner__top">
        <div className="reveillon-banner__brand">
          <ReveillonStarburstCrest size={58} />
          <div className="reveillon-banner__copy">
            <p className="reveillon-banner__eyebrow">
              PROMOÇÃO DE RÉVEILLON · VÁLIDA ATÉ 31/12 ÀS 23H59
            </p>
            <h3 className="reveillon-banner__title">
              {promoAlas.length} Alas por{' '}
              <span className="reveillon-banner__price-highlight">
                {formatBrl(promoPriceBrl)}
              </span>{' '}
              cada
            </h3>
            <p className="reveillon-banner__desc">
              Virada de Ano Novo da Família Imperiana: <strong>50% OFF</strong> (de R$ 200 por{' '}
              {formatBrl(promoPriceBrl)}) nas alas selecionadas abaixo. Demais alas mantêm o valor
              regular.
            </p>
          </div>
        </div>

        <div className="reveillon-banner__timer-block">
          <span className="reveillon-banner__timer-label">TERMINA EM 31/12 · 23H59 (BRT)</span>
          <div
            className="reveillon-countdown"
            aria-live="off"
            aria-label={`Faltam ${remaining.days} dias, ${remaining.hours} horas e ${remaining.minutes} minutos para o fim da promoção`}
          >
            <div className="reveillon-countdown__cell">
              <span className="reveillon-countdown__val">
                {String(remaining.days).padStart(2, '0')}
              </span>
              <span className="reveillon-countdown__unit">dias</span>
            </div>
            <span className="reveillon-countdown__sep" aria-hidden="true">
              :
            </span>
            <div className="reveillon-countdown__cell">
              <span className="reveillon-countdown__val">
                {String(remaining.hours).padStart(2, '0')}
              </span>
              <span className="reveillon-countdown__unit">horas</span>
            </div>
            <span className="reveillon-countdown__sep" aria-hidden="true">
              :
            </span>
            <div className="reveillon-countdown__cell">
              <span className="reveillon-countdown__val">
                {String(remaining.minutes).padStart(2, '0')}
              </span>
              <span className="reveillon-countdown__unit">min</span>
            </div>
            {!isStaticDisplay && (
              <>
                <span className="reveillon-countdown__sep" aria-hidden="true">
                  :
                </span>
                <div className="reveillon-countdown__cell">
                  <span className="reveillon-countdown__val">
                    {String(remaining.seconds).padStart(2, '0')}
                  </span>
                  <span className="reveillon-countdown__unit">seg</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="reveillon-banner__foot">
        <div
          className="reveillon-banner__alas"
          role="group"
          aria-label={`Atalhos das ${promoAlas.length} alas na promoção de Réveillon`}
        >
          <span className="reveillon-banner__alas-label">Alas a R$ 100:</span>
          {promoAlas.map((ala) => (
            <button
              key={ala.id}
              type="button"
              className="reveillon-ala-chip"
              onClick={() => onSelectPromoAla(ala.id)}
              title={`Comprar ${ala.code} — ${ala.title} por ${formatBrl(promoPriceBrl)}`}
            >
              {ala.code}
            </button>
          ))}
        </div>

        <ActionButton
          intent="purchase"
          size="sm"
          aria-pressed={promoFilterActive}
          onClick={onTogglePromoFilter}
        >
          {promoFilterActive ? (
            <>
              <CheckCircle size={16} aria-hidden="true" />
              <span>Mostrando só as {promoAlas.length} Alas a R$ 100</span>
            </>
          ) : (
            <>
              <ArrowDown size={16} aria-hidden="true" />
              <span>Filtrar só as {promoAlas.length} Alas a R$ 100</span>
            </>
          )}
        </ActionButton>
      </div>
    </aside>
  );
}
