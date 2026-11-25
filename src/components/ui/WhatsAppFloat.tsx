import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, PhoneCall, ShieldCheck, X } from 'lucide-react';
import { AnimatePresence, m, useReducedMotion } from 'motion/react';
import { ActionButton } from './ActionButton';
import { useDialogFocusTrap } from '../../hooks/useDialogFocusTrap';
import { buildWhatsAppUrl, PLACEHOLDER_WHATSAPP } from '../../data/placeholders';
import { ALAS_2027, formatBrl } from '../../data/alas';

interface WhatsAppFloatProps {
  /** Automatically hides floating corner pill when another full dialog is open (modals embed their own WhatsApp lifeline) */
  suppressed?: boolean;
  /** Optional active Ala context so the pre-filled message automatically names the costume */
  contextAlaId?: string;
}

export function WhatsAppIcon({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M16.04 3C8.86 3 3.03 8.82 3.03 15.99c0 2.3.6 4.55 1.75 6.53L3 29l6.67-1.75a12.95 12.95 0 0 0 6.37 1.66h.01c7.17 0 13-5.82 13-12.99A12.98 12.98 0 0 0 16.04 3Zm7.57 18.42c-.32.9-1.86 1.72-2.57 1.83-.66.1-1.5.14-2.42-.15-.56-.18-1.28-.42-2.2-.82-3.87-1.67-6.4-5.58-6.6-5.84-.19-.26-1.58-2.1-1.58-4.01 0-1.91 1-2.85 1.35-3.24.36-.39.78-.49 1.04-.49.26 0 .52 0 .75.01.24.01.56-.09.88.67.32.78 1.1 2.7 1.2 2.9.1.19.16.42.03.68-.13.26-.19.42-.39.65-.19.23-.41.5-.58.68-.2.2-.4.41-.17.81.23.39 1.02 1.68 2.19 2.72 1.51 1.34 2.78 1.76 3.17 1.96.39.19.62.16.85-.1.23-.26.98-1.14 1.24-1.53.26-.39.52-.33.88-.2.36.13 2.28 1.07 2.67 1.27.39.2.65.29.75.46.1.16.1.94-.22 1.84Z" />
    </svg>
  );
}

export function WhatsAppFloat({ suppressed = false, contextAlaId }: WhatsAppFloatProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const floatRef = useRef<HTMLButtonElement>(null);
  const shouldReduceMotion = useReducedMotion();
  const sheetRef = useDialogFocusTrap(sheetOpen, () => setSheetOpen(false));

  useEffect(() => {
    if (!expanded) return;
    const handlePointerDownOutside = (event: PointerEvent) => {
      if (floatRef.current && !floatRef.current.contains(event.target as Node)) {
        setExpanded(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDownOutside);
    return () => document.removeEventListener('pointerdown', handlePointerDownOutside);
  }, [expanded]);

  if (suppressed && !sheetOpen) return null;

  const contextAla = contextAlaId ? ALAS_2027.find((a) => a.id === contextAlaId) : undefined;

  const quickIntents = [
    {
      label: contextAla
        ? `Quero ajuda para comprar a ${contextAla.code} (${contextAla.title})`
        : 'Quero ajuda para escolher e comprar minha fantasia 2027',
      message: contextAla
        ? `Olá, Família Imperiana! Estou no site oficial da Novo Império e gostaria de ajuda para comprar a fantasia ${contextAla.code} - ${contextAla.title} (${formatBrl(contextAla.priceBrl)}).`
        : 'Olá, Família Imperiana! Estou no site oficial da Novo Império e preciso de ajuda para escolher e comprar minha fantasia para o Carnaval 2027.',
    },
    {
      label: 'Preciso de ajuda para pagar no Pix, Cartão ou Boleto',
      message:
        'Olá, diretoria da Novo Império! Estou no site oficial e gostaria de orientação para finalizar o pagamento da minha fantasia 2027.',
    },
    {
      label: 'Quero saber horários da quadra e ensaios em Caratoíra',
      message:
        'Olá, Família Imperiana! Gostaria de confirmar os dias e horários dos próximos ensaios na quadra de Caratoíra.',
    },
  ];

  const handleFloatClick = () => {
    const isTouchPointer =
      typeof window !== 'undefined' && window.matchMedia('(hover: none)').matches;
    if (isTouchPointer && !expanded) {
      setExpanded(true);
      return;
    }
    setExpanded(false);
    setSheetOpen(true);
  };

  return (
    <>
      {!sheetOpen && (
        <button
          ref={floatRef}
          type="button"
          className={`wa-float ${expanded ? 'wa-float--expanded' : ''}`.trim()}
          aria-label="Precisa de ajuda? Abrir atendimento oficial no WhatsApp da Novo Império"
          aria-haspopup="dialog"
          aria-expanded={sheetOpen}
          onMouseEnter={() => setExpanded(true)}
          onMouseLeave={() => setExpanded(false)}
          onFocus={() => setExpanded(true)}
          onBlur={() => setExpanded(false)}
          onClick={handleFloatClick}
        >
          <span className="wa-float__pulse" aria-hidden="true" />
          <WhatsAppIcon className="wa-float__icon" />
          <span className="wa-float__text-wrap" aria-hidden={!expanded}>
            <span className="wa-float__text">
              <span className="wa-float__eyebrow">Precisa de ajuda?</span>
              <span className="wa-float__label">Fale no WhatsApp</span>
            </span>
          </span>
        </button>
      )}

      <AnimatePresence>
        {sheetOpen && (
          <m.div
            className="wa-sheet-backdrop"
            initial={shouldReduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setSheetOpen(false);
            }}
          >
            <m.div
              ref={sheetRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="wa-sheet-title"
              data-polarity="light"
              className="wa-sheet"
              tabIndex={-1}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 24, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={shouldReduceMotion ? undefined : { opacity: 0, y: 16, scale: 0.98 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            >
              <div className="wa-sheet__head">
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <WhatsAppIcon className="wa-float__icon" />
                  <div>
                    <h2 id="wa-sheet-title" className="t-h3" style={{ fontSize: '1.25rem', color: '#F3F2F7' }}>
                      Atendimento Oficial
                    </h2>
                    <p style={{ fontSize: '0.8125rem', opacity: 0.94 }}>
                      A.C.S.E.G.R.E.S. Novo Império · Caratoíra, Vitória-ES
                    </p>
                  </div>
                </div>
              </div>

              <div className="wa-sheet__body">
                <div className="wa-trust-box">
                  <p style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
                    <ShieldCheck size={18} style={{ color: 'var(--ni-whatsapp)', flexShrink: 0 }} aria-hidden="true" />
                    Canal verificado da Família Imperiana
                  </p>
                  <p style={{ marginTop: '4px' }}>
                    Toque em uma das opções abaixo para abrir o WhatsApp com sua mensagem já pronta,
                    sem precisar digitar nada.
                  </p>
                  <p style={{ marginTop: '6px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }} data-assumed="true">
                    <PhoneCall size={15} aria-hidden="true" />
                    {PLACEHOLDER_WHATSAPP.displayPhone} · {PLACEHOLDER_WHATSAPP.serviceHours}
                  </p>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {quickIntents.map((intent) => (
                    <a
                      key={intent.label}
                      href={buildWhatsAppUrl(intent.message)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="wa-intent-btn"
                    >
                      <span>{intent.label}</span>
                      <ArrowUpRight size={20} style={{ flexShrink: 0 }} aria-hidden="true" />
                    </a>
                  ))}
                </div>
              </div>

              <div className="wa-sheet__foot">
                <span className="muted" style={{ fontSize: '0.8125rem' }}>
                  Abre o aplicativo WhatsApp com segurança.
                </span>
                <ActionButton intent="cancel" size="sm" onClick={() => setSheetOpen(false)}>
                  <X size={16} aria-hidden="true" />
                  Fechar
                </ActionButton>
              </div>
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </>
  );
}
