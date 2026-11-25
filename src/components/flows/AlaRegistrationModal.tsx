import { useEffect, useState, type FormEvent } from 'react';
import { Check, X } from 'lucide-react';
import { ActionButton } from '../ui/ActionButton';
import { useDialogFocusTrap } from '../../hooks/useDialogFocusTrap';
import { ALAS_2027 } from '../../data/alas';
import { ENREDO_2027 } from '../../data/heritage';

interface AlaRegistrationModalProps {
  isOpen: boolean;
  initialAlaId?: string;
  onClose: () => void;
}

interface FormErrors {
  fullName?: string;
  contact?: string;
}

export function AlaRegistrationModal({
  isOpen,
  initialAlaId,
  onClose,
}: AlaRegistrationModalProps) {
  const [alaId, setAlaId] = useState(initialAlaId || ALAS_2027[0].id);
  const [fullName, setFullName] = useState('');
  const [contact, setContact] = useState('');
  const [size, setSize] = useState('M');
  const [experience, setExperience] = useState('familia');
  const [errors, setErrors] = useState<FormErrors>({});
  const [showDiscardGuard, setShowDiscardGuard] = useState(false);
  const [protocol, setProtocol] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setAlaId(initialAlaId || ALAS_2027[0].id);
      setErrors({});
      setShowDiscardGuard(false);
      setProtocol(null);
    }
  }, [isOpen, initialAlaId]);

  const isDirty = (fullName.trim().length > 0 || contact.trim().length > 0) && !protocol;

  const requestClose = () => {
    if (isDirty && !showDiscardGuard) {
      setShowDiscardGuard(true);
      return;
    }
    setFullName('');
    setContact('');
    setShowDiscardGuard(false);
    setProtocol(null);
    onClose();
  };

  const dialogRef = useDialogFocusTrap(isOpen, requestClose);

  if (!isOpen) return null;

  const selectedAla = ALAS_2027.find((a) => a.id === alaId) ?? ALAS_2027[0];

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: FormErrors = {};

    if (fullName.trim().length < 3) {
      nextErrors.fullName = 'Informe seu nome completo (mínimo de 3 caracteres).';
    }
    if (contact.trim().length < 8) {
      nextErrors.contact = 'Informe um WhatsApp ou e-mail válido para retorno da diretoria.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    const code = `NI2027-${Math.floor(1000 + Math.random() * 9000)}`;
    setProtocol(code);
  };

  return (
    <div
      className="ni-backdrop"
      data-polarity="dark"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ala-modal-title"
        className="ni-modal ni-modal--dark"
        tabIndex={-1}
      >
        <div className="ni-modal__head">
          <div>
            <p className="t-eyebrow t-eyebrow--accent">DESFILE CARNAVAL 2027 · SAMBÃO DO POVO</p>
            <h2 id="ala-modal-title" className="t-h3" style={{ marginTop: '4px' }}>
              {protocol ? 'Pré-Inscrição Registrada' : 'Inscrição de Ala — 70 Anos'}
            </h2>
          </div>

          <ActionButton
            intent="cancel"
            size="icon"
            aria-label="Fechar formulário de inscrição"
            onClick={requestClose}
          >
            <X size={20} aria-hidden="true" />
          </ActionButton>
        </div>

        {protocol ? (
          <>
            <div className="ni-modal__body">
              <div
                style={{
                  padding: '20px',
                  border: '1.5px solid var(--ni-cerulean)',
                  backgroundColor: 'rgba(49, 150, 206, 0.1)',
                  borderRadius: 'var(--radius-sm)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                }}
              >
                <p className="t-eyebrow t-eyebrow--accent" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Check size={15} aria-hidden="true" /> PROTOCOLO PROVISÓRIO {protocol}
                </p>
                <p style={{ fontWeight: 700, fontSize: '1.125rem' }}>
                  {fullName} — {selectedAla.code} ({selectedAla.title})
                </p>
                <p className="muted" style={{ fontSize: '0.9375rem' }}>
                  Tamanho selecionado: {size} · Desfile em {ENREDO_2027.paradeDate}.
                </p>
              </div>

              <p className="placeholder-tag" data-assumed="true">
                Envio demonstrativo local — conectar ao canal oficial da diretoria antes da
                publicação final.
              </p>
            </div>

            <div className="ni-modal__foot">
              <ActionButton intent="cancel" onClick={requestClose}>
                Fechar Janela
              </ActionButton>
              <ActionButton intent="confirm" onClick={requestClose}>
                Concluir e Voltar ao Site
              </ActionButton>
            </div>
          </>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <div className="ni-modal__body">
              {showDiscardGuard && (
                <div className="discard-guard" role="alert">
                  <p style={{ fontWeight: 700, color: 'var(--ni-rose)' }}>
                    Descartar os dados preenchidos nesta inscrição?
                  </p>
                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <ActionButton
                      intent="cancel-solid"
                      size="sm"
                      onClick={() => {
                        setFullName('');
                        setContact('');
                        setShowDiscardGuard(false);
                        onClose();
                      }}
                    >
                      Sim, Cancelar Inscrição
                    </ActionButton>
                    <ActionButton
                      intent="proceed"
                      size="sm"
                      onClick={() => setShowDiscardGuard(false)}
                    >
                      Continuar Preenchendo
                    </ActionButton>
                  </div>
                </div>
              )}

              <div className="ni-field">
                <label htmlFor="ala-select" className="ni-label">
                  Ala desejada
                </label>
                <select
                  id="ala-select"
                  className="ni-select"
                  value={alaId}
                  onChange={(e) => setAlaId(e.target.value)}
                >
                  {ALAS_2027.map((ala) => (
                    <option key={ala.id} value={ala.id}>
                      {ala.code} — {ala.title} ({ala.category})
                    </option>
                  ))}
                </select>
              </div>

              <div className="ni-field">
                <label htmlFor="ala-fullname" className="ni-label">
                  Nome completo
                </label>
                <input
                  id="ala-fullname"
                  type="text"
                  className="ni-input"
                  placeholder="Ex.: Mariana Souza"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (errors.fullName) setErrors((prev) => ({ ...prev, fullName: undefined }));
                  }}
                  aria-invalid={Boolean(errors.fullName)}
                  aria-describedby={errors.fullName ? 'ala-fullname-error' : undefined}
                />
                {errors.fullName && (
                  <p id="ala-fullname-error" className="ni-error" role="alert">
                    {errors.fullName}
                  </p>
                )}
              </div>

              <div className="ni-field">
                <label htmlFor="ala-contact" className="ni-label">
                  WhatsApp ou e-mail para retorno
                </label>
                <input
                  id="ala-contact"
                  type="text"
                  className="ni-input"
                  placeholder="Ex.: nome@exemplo.example"
                  value={contact}
                  onChange={(e) => {
                    setContact(e.target.value);
                    if (errors.contact) setErrors((prev) => ({ ...prev, contact: undefined }));
                  }}
                  aria-invalid={Boolean(errors.contact)}
                  aria-describedby={errors.contact ? 'ala-contact-error' : undefined}
                />
                {errors.contact && (
                  <p id="ala-contact-error" className="ni-error" role="alert">
                    {errors.contact}
                  </p>
                )}
              </div>

              <div className="grid-2">
                <div className="ni-field">
                  <label htmlFor="ala-size" className="ni-label">
                    Tamanho da fantasia
                  </label>
                  <select
                    id="ala-size"
                    className="ni-select"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                  >
                    <option value="P">P</option>
                    <option value="M">M</option>
                    <option value="G">G</option>
                    <option value="GG">GG</option>
                    <option value="EXG">EXG</option>
                  </select>
                </div>

                <div className="ni-field">
                  <label htmlFor="ala-experience" className="ni-label">
                    Vínculo com a escola
                  </label>
                  <select
                    id="ala-experience"
                    className="ni-select"
                    value={experience}
                    onChange={(e) => setExperience(e.target.value)}
                  >
                    <option value="familia">Já sou Família Imperiana</option>
                    <option value="primeira">Primeiro desfile na Novo Império</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="ni-modal__foot">
              <ActionButton intent="cancel" onClick={requestClose}>
                Cancelar Inscrição
              </ActionButton>
              <ActionButton intent="confirm" type="submit">
                Confirmar Inscrição
              </ActionButton>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
