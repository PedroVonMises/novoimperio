import { ArrowDownRight } from 'lucide-react';
import { m, useReducedMotion } from 'motion/react';
import { ActionButton } from '../ui/ActionButton';
import { ChristmasPromoBanner } from '../ui/ChristmasPromoBanner';
import { ENREDO_2027, SCHOOL_IDENTITY } from '../../data/heritage';
import { useChristmasPromo, type ChristmasPromoState } from '../../hooks/useChristmasPromo';
import '../../styles/alas-social.css';

interface HeroSectionProps {
  onScrollToFantasias: () => void;
  christmasPromo?: ChristmasPromoState;
}

export function HeroSection({ onScrollToFantasias, christmasPromo }: HeroSectionProps) {
  const shouldReduceMotion = useReducedMotion();
  const internalPromo = useChristmasPromo();
  const activePromo = christmasPromo ?? internalPromo;

  const enterProps = (delay: number) =>
    shouldReduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.56, delay, ease: [0.22, 1, 0.36, 1] as const },
        };

  return (
    <section id="inicio" data-polarity="dark" className="hero" aria-labelledby="hero-heading">
      <div className="hero__media" aria-hidden="true">
        <img
          src="/assets/cinema/hero-v2.webp"
          srcSet="/assets/cinema/hero-v2-sm.webp 768w, /assets/cinema/hero-v2.webp 1122w"
          sizes="100vw"
          alt="Ala 13 - Olodum da A.C.S.E.G.R.E.S. Novo Império"
          width={1440}
          height={810}
          loading="eager"
          fetchPriority="high"
          style={{ imageRendering: 'auto', filter: 'contrast(1.08) saturate(1.12) brightness(1.02)' }}
        />
      </div>
      <div className="hero__festive-glow" aria-hidden="true" />
      <div className="hero__scrim" aria-hidden="true" />

      <div className="wrap hero__content">
        <div className="hero__copy">
          <m.p className="t-eyebrow t-eyebrow--accent" {...enterProps(0)}>
            CARATOÍRA, <span className="hero__eyebrow-rose">VITÓRIA</span> · 70 ANOS DE{' '}
            <span className="hero__eyebrow-rose">HISTÓRIA</span>
          </m.p>

          <m.h1 id="hero-heading" className="t-display" {...enterProps(0.08)}>
            {ENREDO_2027.title}.
          </m.h1>

          <m.p className="t-lead muted" {...enterProps(0.16)}>
            Sete vezes campeã do Grupo Especial do Carnaval de Vitória. Em{' '}
            <strong style={{ color: 'var(--ni-alabaster)' }}>{ENREDO_2027.paradeDate}</strong>, a{' '}
            {SCHOOL_IDENTITY.communityName} leva os 70 anos da {SCHOOL_IDENTITY.shortName} ao Sambão
            do Povo com assinatura do carnavalesco {ENREDO_2027.carnavalesco}.
          </m.p>

          <m.div className="hero__actions ni-btn-stack-mobile" {...enterProps(0.24)}>
            <ActionButton intent="purchase" onClick={onScrollToFantasias}>
              Comprar Fantasia 2027
            </ActionButton>
            <a href="#enredo-2027" className="ni-btn ni-btn--proceed">
              Conhecer o Enredo
              <ArrowDownRight size={17} aria-hidden="true" />
            </a>
          </m.div>

          {activePromo.isVisible && (
            <m.div {...enterProps(0.28)}>
              <ChristmasPromoBanner
                promo={activePromo}
                variant="hero"
                onAction={onScrollToFantasias}
              />
            </m.div>
          )}
        </div>

        <m.dl className="hero__facts" {...enterProps(0.3)}>
          <div className="hero__fact">
            <dt className="hero__fact-label">FUNDAÇÃO</dt>
            <dd className="hero__fact-value">{SCHOOL_IDENTITY.foundedDate}</dd>
          </div>
          <div className="hero__fact">
            <dt className="hero__fact-label">GRUPO ESPECIAL</dt>
            <dd className="hero__fact-value">7× Campeã (1978-2022)</dd>
          </div>
          <div className="hero__fact">
            <dt className="hero__fact-label">SAMBÃO DO POVO</dt>
            <dd className="hero__fact-value">
              {ENREDO_2027.paradeDate} · {ENREDO_2027.paradeSlot}
            </dd>
          </div>
        </m.dl>
      </div>
    </section>
  );
}
