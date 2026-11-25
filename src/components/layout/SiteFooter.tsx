import { ArrowUp, ExternalLink } from 'lucide-react';
import { BrandCrest } from '../ui/BrandCrest';
import { ActionButton } from '../ui/ActionButton';
import { SCHOOL_IDENTITY } from '../../data/heritage';
import { buildWhatsAppUrl, PLACEHOLDER_CONTACTS, PLACEHOLDER_WHATSAPP } from '../../data/placeholders';

interface SiteFooterProps {
  onOpenRegistration: () => void;
  onOpenRsvp: () => void;
}

export function SiteFooter({ onOpenRegistration, onOpenRsvp }: SiteFooterProps) {
  return (
    <footer data-polarity="dark" className="site-footer">
      <img
        src="/assets/brand/logo-real.png"
        alt=""
        aria-hidden="true"
        width={420}
        height={320}
        className="site-footer__watermark"
        loading="lazy"
      />

      <div className="wrap">
        <div className="site-footer__grid">
          <div className="site-footer__col">
            <BrandCrest polarity="dark" />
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
            <a href="#bateria" className="site-footer__link">Orquestra (O.C.P.)</a>
            <a href="#historia" className="site-footer__link">História & 7 Estrelas</a>
            <a href="#quadra" className="site-footer__link">Quadra em Caratoíra</a>
            <a href="#projetos-sociais" className="site-footer__link">
              Projetos Sociais & Shows O.C.P.
            </a>
          </div>

          <div className="site-footer__col">
            <p className="site-footer__heading">Sede & Canais</p>
            <p style={{ fontSize: '0.9375rem' }}>{PLACEHOLDER_CONTACTS.quadraAddressDisplay}</p>
            <a
              href={SCHOOL_IDENTITY.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="link-positive"
            >
              Instagram {SCHOOL_IDENTITY.instagramHandle}
              <ExternalLink size={15} aria-hidden="true" />
            </a>
            <a
              href={buildWhatsAppUrl(
                `Olá, diretoria da ${SCHOOL_IDENTITY.shortName}! Gostaria de informações para contratar um show da ${SCHOOL_IDENTITY.bateriaAcronym} / evento.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="link-positive"
              data-assumed="true"
            >
              Contratar Show da O.C.P. / Eventos
              <ExternalLink size={15} aria-hidden="true" />
            </a>
            <p className="muted" style={{ fontSize: '0.875rem' }} data-assumed="true">
              WhatsApp oficial: {PLACEHOLDER_WHATSAPP.displayPhone} · {PLACEHOLDER_WHATSAPP.serviceHours}
            </p>
          </div>

          <div className="site-footer__col">
            <p className="site-footer__heading">Carnaval 2027</p>
            <p className="muted" style={{ fontSize: '0.875rem' }}>
              Garanta sua fantasia dos 70 anos via Pix, Cartão ou Boleto, ou confirme presença nos
              ensaios em Caratoíra.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '6px' }}>
              <ActionButton intent="confirm" size="sm" onClick={onOpenRegistration}>
                Comprar Fantasia 2027
              </ActionButton>
              <ActionButton intent="proceed" size="sm" onClick={onOpenRsvp}>
                Agendar Visita à Quadra
              </ActionButton>
            </div>
          </div>
        </div>

        <div className="site-footer__bottom">
          <span>
            © 2026-2027 {SCHOOL_IDENTITY.fullName} · Vitória-ES.
          </span>
          <span>
            Acervo visual: Arte Oficial Carnaval 2027, Registros da Quadra em Caratoíra & Estúdio Editorial.
          </span>
          <a href="#inicio" className="footer-top-btn">
            <ArrowUp size={16} aria-hidden="true" />
            Voltar ao Topo
          </a>
        </div>
      </div>
    </footer>
  );
}
