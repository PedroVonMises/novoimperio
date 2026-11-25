import { ArrowDownRight } from 'lucide-react';
import { ActionButton } from '../ui/ActionButton';
import { ENREDO_2027, SCHOOL_IDENTITY } from '../../data/heritage';

interface HeroSectionProps {
  onOpenRegistration: () => void;
}

export function HeroSection({ onOpenRegistration }: HeroSectionProps) {
  return (
    <section id="inicio" data-polarity="dark" className="hero" aria-labelledby="hero-heading">
      <div className="hero__media" aria-hidden="true">
        <img
          src="/assets/cinema/hero-imperio-morro.webp"
          alt="Porta-estandarte da A.C.S.E.G.R.E.S. Novo Império em cenário teatral iluminado do morro"
          width={1440}
          height={810}
          fetchPriority="high"
        />
      </div>
      <div className="hero__scrim" aria-hidden="true" />

      <div className="wrap hero__content">
        <div className="hero__copy">
          <p className="t-eyebrow t-eyebrow--accent hero-enter">
            CARATOÍRA · VITÓRIA–ES · DESDE {SCHOOL_IDENTITY.foundedYear} · {SCHOOL_IDENTITY.anniversary2027} ANOS
          </p>

          <h1 id="hero-heading" className="t-display hero-enter hero-enter-d1">
            {ENREDO_2027.title}.
          </h1>

          <p className="t-lead muted hero-enter hero-enter-d2">
            Sete vezes campeã do Grupo Especial do Carnaval de Vitória. Em{' '}
            <strong style={{ color: 'var(--ni-alabaster)' }}>{ENREDO_2027.paradeDate}</strong>, a{' '}
            {SCHOOL_IDENTITY.communityName} leva os 70 anos da {SCHOOL_IDENTITY.shortName} ao Sambão
            do Povo com assinatura do carnavalesco {ENREDO_2027.carnavalesco}.
          </p>

          <div className="hero__actions ni-btn-stack-mobile hero-enter hero-enter-d3">
            <ActionButton intent="confirm" onClick={onOpenRegistration}>
              Desfilar em 2027
            </ActionButton>
            <a href="#enredo-2027" className="ni-btn ni-btn--proceed">
              Conhecer o Enredo
              <ArrowDownRight size={17} aria-hidden="true" />
            </a>
          </div>
        </div>

        <dl className="hero__facts hero-enter hero-enter-d3">
          <div className="hero__fact">
            <dt className="hero__fact-label">FUNDAÇÃO</dt>
            <dd className="hero__fact-value">{SCHOOL_IDENTITY.foundedDate}</dd>
          </div>
          <div className="hero__fact">
            <dt className="hero__fact-label">GRUPO ESPECIAL</dt>
            <dd className="hero__fact-value">7× Campeã (1978–2022)</dd>
          </div>
          <div className="hero__fact">
            <dt className="hero__fact-label">SAMBÃO DO POVO</dt>
            <dd className="hero__fact-value">
              {ENREDO_2027.paradeDate} · {ENREDO_2027.paradeSlot}
            </dd>
          </div>
        </dl>
      </div>
    </section>
  );
}
