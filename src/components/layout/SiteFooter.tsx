import { ExternalLink } from 'lucide-react';
import { m, useReducedMotion } from 'motion/react';
import { BrandCrest } from '../ui/BrandCrest';
import { ActionButton } from '../ui/ActionButton';
import { SavedOrders } from '../ui/SavedOrders';
import { SCHOOL_IDENTITY } from '../../data/heritage';

import { useTheme } from '../../hooks/useThemeMode';
import type { StoredCheckoutData } from '../../utils/referral';

interface SiteFooterProps {
  onScrollToFantasias: () => void;
  onScrollToVisitForm: () => void;
  savedOrders?: readonly StoredCheckoutData[];
  onOpenSavedOrder?: (protocol: string) => void;
  onRemoveSavedOrder?: (protocol: string) => void;
}

export function SiteFooter({
  onScrollToFantasias,
  onScrollToVisitForm,
  savedOrders = [],
  onOpenSavedOrder = () => {},
  onRemoveSavedOrder = () => {},
}: SiteFooterProps) {
  const { theme } = useTheme();
  const shouldReduce = useReducedMotion();
  const heartMotion = shouldReduce
    ? { initial: { scale: 1, opacity: 1 }, animate: { scale: 1, opacity: 1 } }
    : {
        initial: { scale: 1, opacity: 1 },
        animate: { scale: [1, 1.25, 1], opacity: [1, 0.5, 1] },
        transition: { duration: 1.4, repeat: Infinity },
      };
  const heartMotionBlue = shouldReduce
    ? { initial: { scale: 1, opacity: 1 }, animate: { scale: 1, opacity: 1 } }
    : {
        initial: { scale: 1, opacity: 1 },
        animate: { scale: [1, 1.25, 1], opacity: [1, 0.5, 1] },
        transition: { duration: 1.1, repeat: Infinity, delay: 0.5 },
      };
  return (
    <footer data-polarity={theme} className="site-footer">
      <img
        src="/assets/brand/logo-real.png"
        alt=""
        aria-hidden="true"
        width={600}
        height={480}
        className="site-footer__watermark"
        loading="lazy"
      />

      <div className="wrap">
        <div className="site-footer__grid">
          <div className="site-footer__col">
            <BrandCrest polarity={theme} />
            <p className="muted" style={{ fontSize: '0.9375rem', marginTop: '8px' }}>
              Fundada em {SCHOOL_IDENTITY.foundedDate} ({SCHOOL_IDENTITY.originName}).{' '}
              {SCHOOL_IDENTITY.titlesCount}× campeã do Grupo Especial do Carnaval de Vitória.
            </p>
            <p className="t-eyebrow t-eyebrow--accent" style={{ marginTop: '4px' }}>
              {SCHOOL_IDENTITY.colorsLabel} · {SCHOOL_IDENTITY.communityName}
            </p>
          </div>

          <div className="site-footer__col">
            <p className="site-footer__heading">Navegação</p>
            <a href="#enredo-2027" className="site-footer__link">Enredo 2027</a>
            <a href="#alas" className="site-footer__link">Fantasias & Alas</a>
            <a href="#faq" className="site-footer__link">Perguntas Frequentes</a>
            <a href="#historia" className="site-footer__link">História & 7 Estrelas</a>
            <a href="#quadra" className="site-footer__link">Quadra em Caratoíra</a>
          </div>

          <div className="site-footer__col">
            <p className="site-footer__heading">Sede & Canais</p>
            <p style={{ fontSize: '0.9375rem' }}>
              Av. Santo Antônio - Mário Cypreste
              <br />
              Vitória - ES, CEP 29027-210
            </p>
            <a href="mailto:contato@novoimperio.org" className="link-positive">
              contato@novoimperio.org
            </a>
            <a
              href={SCHOOL_IDENTITY.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="link-positive"
            >
              Instagram {SCHOOL_IDENTITY.instagramHandle}
              <ExternalLink size={15} aria-hidden="true" />
            </a>
            
          </div>

          <div className="site-footer__col">
            <p className="site-footer__heading">Carnaval 2027</p>
            <p className="muted" style={{ fontSize: '0.875rem' }}>
              Garanta sua fantasia dos 70 anos via Pix ou Cartão, ou peça uma
              visita à quadra em Caratoíra.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '6px' }}>
              <ActionButton intent="purchase" size="sm" onClick={onScrollToFantasias}>
                Comprar Fantasia 2027
              </ActionButton>
              <ActionButton intent="proceed" size="sm" onClick={onScrollToVisitForm}>
                Agendar Visita à Quadra
              </ActionButton>
            </div>
            <SavedOrders
              orders={savedOrders}
              onOpen={onOpenSavedOrder}
              onRemove={onRemoveSavedOrder}
            />
          </div>
        </div>

        <div className="site-footer__bottom">
          <span>
            © 1956-2027 {SCHOOL_IDENTITY.fullName} · Vitória-ES.
          </span>
          <span className="site-footer__credit">
            <a
              href="https://github.com/PedroVonMises"
              target="_blank"
              rel="noopener noreferrer"
              className="link-positive"
              aria-label="Perfil do GitHub de Pedro Von Mises"
            >
              Desenvolvido para Capixabas, por um Capixaba.
              <ExternalLink size={15} aria-hidden="true" />
            </a>{' '}
            <m.span
              data-testid="footer-heart-pink"
              aria-label="coração rosa"
              style={{ display: 'inline-block', marginLeft: '4px' }}
              {...heartMotion}
            >
              🩷
            </m.span>{' '}
            <m.span
              data-testid="footer-heart-blue"
              aria-label="coração azul"
              style={{ display: 'inline-block', marginLeft: '4px' }}
              {...heartMotionBlue}
            >
              💙
            </m.span>
          </span>
        </div>
      </div>
    </footer>
  );
}
