import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { ActionButton } from '../ui/ActionButton';
import { useDialogFocusTrap } from '../../hooks/useDialogFocusTrap';
import { PLACEHOLDER_QUADRA_EVENTS } from '../../data/placeholders';
import { fireImperialConfetti } from '../../utils/celebrate';
import { trackCheckoutEvent } from '../../utils/referral';

interface QuadraRsvpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function QuadraRsvpModal({ isOpen, onClose }: QuadraRsvpModalProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedEventId, setSelectedEventId] = useState(PLACEHOLDER_QUADRA_EVENTS[0].id);
  const [visitorName, setVisitorName] = useState('');
  const [visitorEmail, setVisitorEmail] = useState('');
  const [guests, setGuests] = useState('1');
  const [stepError, setStepError] = useState<string | null>(null);
  const [confirmedCode, setConfirmedCode] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setStepError(null);
      setConfirmedCode(null);
    }
  }, [isOpen]);

  const dialogRef = useDialogFocusTrap(isOpen, onClose);

  if (!isOpen) return null;

  const selectedEvent =
    PLACEHOLDER_QUADRA_EVENTS.find((ev) => ev.id === selectedEventId) ??
    PLACEHOLDER_QUADRA_EVENTS[0];

  const handleNext = () => {
    if (step === 1) {
      setStepError(null);
      setStep(2);
      return;
    }

    if (step === 2) {
      if (visitorName.trim().length < 3) {
        setStepError('Informe seu nome completo para avançar à revisão.');
        return;
      }
      if (!visitorEmail.includes('@') || visitorEmail.trim().length < 6) {
        setStepError('Informe um e-mail válido para receber a confirmação.');
        return;
      }
      setStepError(null);
      setStep(3);
    }
  };

  const handleConfirm = () => {
    const protocol = `QUADRA-${Math.floor(100 + Math.random() * 900)}`;
    setConfirmedCode(protocol);

    try {
      const existingRaw = window.localStorage.getItem('ni_quadra_leads');
      const existing = existingRaw ? (JSON.parse(existingRaw) as unknown[]) : [];
      const newLead = {
        source: 'modal',
        protocol,
        name: visitorName.trim(),
        email: visitorEmail.trim(),
        guests: Number(guests),
        eventId: selectedEvent.id,
        eventTitle: selectedEvent.title,
        createdAt: new Date().toISOString(),
      };
      window.localStorage.setItem('ni_quadra_leads', JSON.stringify([newLead, ...existing].slice(0, 20)));
    } catch {
      // Ignore storage restrictions
    }

    trackCheckoutEvent('quadra_lead_submitted', {
      source: 'modal',
      eventId: selectedEvent.id,
      guests: Number(guests),
    });

    fireImperialConfetti();
  };

  return (
    <div
      className="ni-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Light Polarity (#F3F2F7) explicitly demonstrates WCAG-AAA Pink Cancel/Back on Light Canvas */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rsvp-modal-title"
        data-polarity="light"
        className="ni-modal ni-modal--light"
        tabIndex={-1}
      >
        <div className="ni-modal__head">
          <div>
            <p className="t-eyebrow t-eyebrow--accent">
              {confirmedCode ? 'PRESENÇA CONFIRMADA' : `QUADRA EM CARATOÍRA · ETAPA ${step} DE 3`}
            </p>
            <h2 id="rsvp-modal-title" className="t-h3" style={{ marginTop: '4px' }}>
              {confirmedCode ? 'Nos vemos em Caratoíra' : 'Agendar Visita à Quadra'}
            </h2>
          </div>

          <ActionButton
            intent="cancel"
            size="sm"
            aria-label="Cancelar agendamento e fechar"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
            <span>Fechar</span>
          </ActionButton>
        </div>

        <div className="ni-modal__body">
          {!confirmedCode && (
            <div className="rsvp-stepper" aria-hidden="true">
              <span className={`rsvp-stepper__bar ${step >= 1 ? 'rsvp-stepper__bar--active' : ''}`} />
              <span className={`rsvp-stepper__bar ${step >= 2 ? 'rsvp-stepper__bar--active' : ''}`} />
              <span className={`rsvp-stepper__bar ${step >= 3 ? 'rsvp-stepper__bar--active' : ''}`} />
            </div>
          )}

          {confirmedCode ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div
                className="rsvp-summary-card rsvp-summary-card--confirmed"
              >
                <p className="t-eyebrow t-eyebrow--accent" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Check size={15} aria-hidden="true" /> CÓDIGO {confirmedCode}
                </p>
                <p style={{ fontWeight: 700, fontSize: '1.0625rem' }}>{selectedEvent.title}</p>
                <p className="muted" style={{ fontSize: '0.9375rem' }}>
                  {visitorName} · {guests} {guests === '1' ? 'pessoa' : 'pessoas'} · {selectedEvent.location}
                </p>
              </div>
            </div>
          ) : step === 1 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <p className="muted" style={{ fontSize: '0.9375rem' }}>
                Selecione o encontro na quadra de Caratoíra que você deseja acompanhar:
              </p>
              {PLACEHOLDER_QUADRA_EVENTS.map((ev) => {
                const selected = ev.id === selectedEventId;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    className={`rsvp-event-option ${selected ? 'rsvp-event-option--selected' : ''}`}
                    aria-pressed={selected}
                    onClick={() => setSelectedEventId(ev.id)}
                  >
                    <span className="rsvp-event-option__title">{ev.title}</span>
                    <span className="t-eyebrow t-eyebrow--accent" style={{ marginTop: '2px' }} data-assumed="true">
                      {ev.schedule}
                    </span>
                    <span className="muted" style={{ fontSize: '0.875rem' }}>
                      {ev.note}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : step === 2 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div className="ni-field">
                <label htmlFor="rsvp-name" className="ni-label">
                  Seu nome completo
                </label>
                <input
                  id="rsvp-name"
                  type="text"
                  className="ni-input"
                  placeholder="Ex.: Carlos Henrique"
                  value={visitorName}
                  onChange={(e) => {
                    setVisitorName(e.target.value);
                    setStepError(null);
                  }}
                />
              </div>

              <div className="ni-field">
                <label htmlFor="rsvp-email" className="ni-label">
                  E-mail para confirmação
                </label>
                <input
                  id="rsvp-email"
                  type="email"
                  className="ni-input"
                  placeholder="nome@exemplo.example"
                  value={visitorEmail}
                  onChange={(e) => {
                    setVisitorEmail(e.target.value);
                    setStepError(null);
                  }}
                />
              </div>

              <div className="ni-field">
                <label htmlFor="rsvp-guests" className="ni-label">
                  Número de pessoas (incluindo você)
                </label>
                <select
                  id="rsvp-guests"
                  className="ni-select"
                  value={guests}
                  onChange={(e) => setGuests(e.target.value)}
                >
                  <option value="1">1 pessoa</option>
                  <option value="2">2 pessoas</option>
                  <option value="3">3 pessoas</option>
                  <option value="4">4 pessoas</option>
                </select>
              </div>

              {stepError && (
                <p className="ni-error" role="alert">
                  {stepError}
                </p>
              )}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <p className="muted" style={{ fontSize: '0.9375rem' }}>
                Revise os dados antes de confirmar sua presença:
              </p>
              <dl className="rsvp-summary-card">
                <div>
                  <dt className="t-eyebrow muted">ENCONTRO</dt>
                  <dd style={{ fontWeight: 700 }}>{selectedEvent.title}</dd>
                </div>
                <div>
                  <dt className="t-eyebrow muted">HORÁRIO & LOCAL</dt>
                  <dd>{selectedEvent.schedule} · {selectedEvent.location}</dd>
                </div>
                <div>
                  <dt className="t-eyebrow muted">VISITANTE</dt>
                  <dd>{visitorName} ({visitorEmail}) · {guests} {guests === '1' ? 'pessoa' : 'pessoas'}</dd>
                </div>
              </dl>
            </div>
          )}
        </div>

        <div className="ni-modal__foot">
          {confirmedCode ? (
            <>
              <ActionButton intent="cancel" onClick={onClose}>
                Fechar
              </ActionButton>
              <ActionButton intent="confirm" onClick={onClose}>
                Concluir Agendamento
              </ActionButton>
            </>
          ) : (
            <>
              <ActionButton
                intent="cancel"
                onClick={() => {
                  if (step === 1) {
                    onClose();
                  } else {
                    setStepError(null);
                    setStep((prev) => (prev === 3 ? 2 : 1));
                  }
                }}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                {step === 1 ? 'Cancelar' : 'Voltar Etapa'}
              </ActionButton>

              {step < 3 ? (
                <ActionButton intent="confirm" onClick={handleNext}>
                  Avançar Etapa
                  <ArrowRight size={16} aria-hidden="true" />
                </ActionButton>
              ) : (
                <ActionButton intent="confirm" onClick={handleConfirm}>
                  Confirmar Presença
                </ActionButton>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
