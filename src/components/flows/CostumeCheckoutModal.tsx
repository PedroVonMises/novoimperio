import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Barcode,
  Check,
  Copy,
  CreditCard,
  QrCode,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ActionButton } from '../ui/ActionButton';
import { WhatsAppIcon } from '../ui/WhatsAppFloat';
import { useDialogFocusTrap } from '../../hooks/useDialogFocusTrap';
import { ALAS_2027, COSTUME_SIZES, formatBrl, type CostumeSize } from '../../data/alas';
import { ENREDO_2027 } from '../../data/heritage';
import { buildWhatsAppUrl, PLACEHOLDER_WHATSAPP } from '../../data/placeholders';

export type PaymentMethod = 'PIX' | 'CREDIT_CARD' | 'BOLETO';

interface CheckoutChargeResult {
  orderId: string;
  protocol: string;
  provider: 'asaas' | 'infinitepay' | 'demo';
  method: PaymentMethod;
  amountBrl: number;
  status: 'PENDING' | 'PAID';
  pixPayload?: string;
  boletoLine?: string;
  checkoutUrl?: string;
  expiresInMinutes: number;
}

interface CostumeCheckoutModalProps {
  isOpen: boolean;
  initialAlaId?: string;
  onClose: () => void;
}

function formatCpfInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

function formatPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/** Deterministic crisp SVG visual for demo Pix QR preview (live Asaas returns real qrCodeBase64) */
function PixQrPreviewSvg({ seed }: { seed: string }) {
  const cells = useMemo(() => {
    const grid: boolean[] = [];
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i++) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    for (let r = 0; r < 21; r++) {
      for (let c = 0; c < 21; c++) {
        const inTopLeft = r < 7 && c < 7;
        const inTopRight = r < 7 && c >= 14;
        const inBottomLeft = r >= 14 && c < 7;
        if (inTopLeft || inTopRight || inBottomLeft) {
          const lr = r < 7 ? r : r - 14;
          const lc = c < 7 ? c : c - 14;
          const border = lr === 0 || lr === 6 || lc === 0 || lc === 6;
          const center = lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4;
          grid.push(border || center);
        } else {
          hash ^= (r * 31 + c * 17) & 0xff;
          hash = Math.imul(hash, 16777619);
          grid.push((hash >>> 0) % 2 === 0);
        }
      }
    }
    return grid;
  }, [seed]);

  return (
    <svg
      width={196}
      height={196}
      viewBox="0 0 21 21"
      shapeRendering="crispEdges"
      role="img"
      aria-label="Código QR Pix para pagamento da fantasia Novo Império"
    >
      <rect width="21" height="21" fill="#FFFFFF" />
      {cells.map((filled, idx) =>
        filled ? (
          <rect
            key={idx}
            x={idx % 21}
            y={Math.floor(idx / 21)}
            width="1"
            height="1"
            fill="#121212"
          />
        ) : null,
      )}
    </svg>
  );
}

export function CostumeCheckoutModal({
  isOpen,
  initialAlaId,
  onClose,
}: CostumeCheckoutModalProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [alaId, setAlaId] = useState(initialAlaId || ALAS_2027[0].id);
  const [size, setSize] = useState<CostumeSize>('M');
  const [quantity, setQuantity] = useState(1);

  const [buyerName, setBuyerName] = useState('');
  const [buyerCpf, setBuyerCpf] = useState('');
  const [buyerWhatsapp, setBuyerWhatsapp] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('PIX');
  const [installments, setInstallments] = useState(1);

  const [stepError, setStepError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDiscardGuard, setShowDiscardGuard] = useState(false);
  const [charge, setCharge] = useState<CheckoutChargeResult | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setAlaId(initialAlaId || ALAS_2027[0].id);
      setStepError(null);
      setShowDiscardGuard(false);
      setCharge(null);
      setCopiedCode(false);
    }
  }, [isOpen, initialAlaId]);

  const selectedAla = ALAS_2027.find((item) => item.id === alaId) ?? ALAS_2027[0];
  const totalAmount = selectedAla.priceBrl * quantity;

  const isDirty =
    (buyerName.trim().length > 0 || buyerCpf.trim().length > 0 || buyerWhatsapp.trim().length > 0) &&
    step < 4;

  const requestClose = () => {
    if (isDirty && !showDiscardGuard) {
      setShowDiscardGuard(true);
      return;
    }
    setBuyerName('');
    setBuyerCpf('');
    setBuyerWhatsapp('');
    setBuyerEmail('');
    setShowDiscardGuard(false);
    setCharge(null);
    onClose();
  };

  const dialogRef = useDialogFocusTrap(isOpen, requestClose);

  if (!isOpen) return null;

  const helpMessage = `Olá, diretoria da Novo Império! Preciso de ajuda para finalizar a compra da fantasia ${selectedAla.code} — ${selectedAla.title} (Tamanho ${size}, Qtd ${quantity}, ${formatBrl(totalAmount)}).`;

  const handleAdvanceFromStep2 = () => {
    const cpfDigits = buyerCpf.replace(/\D/g, '');
    const phoneDigits = buyerWhatsapp.replace(/\D/g, '');

    if (buyerName.trim().length < 3) {
      setStepError('Digite seu nome completo para identificar a retirada da fantasia.');
      return;
    }
    if (cpfDigits.length !== 11) {
      setStepError('Digite os 11 números do seu CPF (obrigatório para emitir Pix, Cartão ou Boleto).');
      return;
    }
    if (phoneDigits.length < 10) {
      setStepError('Digite seu número de WhatsApp com DDD (ex.: 27 99999-0000).');
      return;
    }

    setStepError(null);
    setStep(3);
  };

  const handleCreateCharge = async () => {
    setIsSubmitting(true);
    setStepError(null);

    try {
      const response = await fetch('/api/checkout/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          alaId: selectedAla.id,
          size,
          quantity,
          paymentMethod,
          installments: paymentMethod === 'CREDIT_CARD' ? installments : 1,
          buyer: {
            name: buyerName.trim(),
            cpf: buyerCpf.replace(/\D/g, ''),
            whatsapp: buyerWhatsapp.replace(/\D/g, ''),
            email: buyerEmail.trim() || undefined,
          },
        }),
      });

      if (response.ok) {
        const data = (await response.json()) as CheckoutChargeResult;
        setCharge(data);
        setStep(4);
        return;
      }
    } catch {
      // Local static Vite preview has no live /api serverless route; fall through to interactive preview
    } finally {
      setIsSubmitting(false);
    }

    const protocol = `NI2027-${Math.floor(1000 + Math.random() * 9000)}`;
    const demoPixPayload = `00020126580014BR.GOV.BCB.PIX0136asaas-novo-imperio-${protocol.toLowerCase()}5204000053039865406${totalAmount.toFixed(2)}5802BR5925ACSEGRES NOVO IMPERIO6007VITORIA62070503***6304DEMO`;
    const demoBoletoLine = `46191.11000 00000.202704 00000.${Math.floor(100000 + Math.random() * 899999)} 1 999900000${Math.round(totalAmount * 100)}`;

    setCharge({
      orderId: `demo_${protocol}`,
      protocol,
      provider: 'demo',
      method: paymentMethod,
      amountBrl: totalAmount,
      status: 'PENDING',
      pixPayload: paymentMethod === 'PIX' ? demoPixPayload : undefined,
      boletoLine: paymentMethod === 'BOLETO' ? demoBoletoLine : undefined,
      expiresInMinutes: 30,
    });
    setStep(4);
  };

  const handleCopyCode = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback still gives clear visual confirmation
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 6000);
  };

  const handleSimulatePaid = () => {
    setCharge((prev) => (prev ? { ...prev, status: 'PAID' } : prev));
  };

  return (
    <div
      className="ni-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      {/* Light Polarity (#F3F2F7) for calm 60+ legibility and WCAG AAA Pink Cancel/Back clarity */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="checkout-modal-title"
        data-polarity="light"
        className="ni-modal ni-modal--light"
        style={{ maxWidth: '640px' }}
        tabIndex={-1}
      >
        <div className="ni-modal__head">
          <div>
            <p className="t-eyebrow t-eyebrow--accent">
              {step === 4
                ? charge?.status === 'PAID'
                  ? 'PEDIDO CONFIRMADO · CARNAVAL 2027'
                  : 'FINALIZAR PAGAMENTO SEGURO'
                : `COMPRA DE FANTASIA · ETAPA ${step} DE 3`}
            </p>
            <h2 id="checkout-modal-title" className="t-h3" style={{ marginTop: '4px' }}>
              {step === 1 && '1. Escolha sua Fantasia e Tamanho'}
              {step === 2 && '2. Seus Dados para Retirada'}
              {step === 3 && '3. Escolha Como Prefere Pagar'}
              {step === 4 &&
                (charge?.status === 'PAID'
                  ? 'Pagamento Confirmado!'
                  : 'Conclua seu Pagamento com Calma')}
            </h2>
          </div>

          <ActionButton
            intent="cancel"
            size="sm"
            aria-label="Fechar janela de compra"
            onClick={requestClose}
          >
            <X size={18} aria-hidden="true" />
            <span>Fechar</span>
          </ActionButton>
        </div>

        <div className="ni-modal__body">
          {step <= 3 && (
            <div className="rsvp-stepper" aria-hidden="true">
              <span className={`rsvp-stepper__bar ${step >= 1 ? 'rsvp-stepper__bar--active' : ''}`} />
              <span className={`rsvp-stepper__bar ${step >= 2 ? 'rsvp-stepper__bar--active' : ''}`} />
              <span className={`rsvp-stepper__bar ${step >= 3 ? 'rsvp-stepper__bar--active' : ''}`} />
            </div>
          )}

          {showDiscardGuard && (
            <div className="discard-guard" role="alert">
              <p style={{ fontWeight: 700, color: 'var(--ni-obsidian)' }}>
                Deseja realmente cancelar e sair desta compra? Nenhum valor foi cobrado ainda.
              </p>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <ActionButton
                  intent="cancel"
                  size="sm"
                  onClick={() => {
                    setBuyerName('');
                    setBuyerCpf('');
                    setBuyerWhatsapp('');
                    setBuyerEmail('');
                    setShowDiscardGuard(false);
                    onClose();
                  }}
                >
                  Sim, Cancelar e Sair
                </ActionButton>
                <ActionButton
                  intent="confirm"
                  size="sm"
                  onClick={() => setShowDiscardGuard(false)}
                >
                  Continuar Compra
                </ActionButton>
              </div>
            </div>
          )}

          {/* STEP 1: Costume, Size Tiles & Transparent Total */}
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <div className="ni-field">
                <label htmlFor="checkout-ala" className="ni-label">
                  Qual fantasia você deseja comprar?
                </label>
                <select
                  id="checkout-ala"
                  className="ni-select"
                  value={alaId}
                  onChange={(e) => setAlaId(e.target.value)}
                >
                  {ALAS_2027.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.code} — {item.title} ({formatBrl(item.priceBrl)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="ni-field">
                <span className="ni-label">Selecione o tamanho (toque no botão):</span>
                <div className="size-tile-grid" role="group" aria-label="Tamanhos da fantasia">
                  {COSTUME_SIZES.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className="size-tile"
                      aria-pressed={size === s}
                      onClick={() => setSize(s)}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <p className="muted" style={{ fontSize: '0.875rem', marginTop: '4px' }}>
                  Guia simples: {selectedAla.sizeGuide}
                </p>
              </div>

              <div className="ni-field">
                <label htmlFor="checkout-qty" className="ni-label">
                  Quantidade de fantasias
                </label>
                <select
                  id="checkout-qty"
                  className="ni-select"
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                >
                  <option value={1}>1 fantasia — {formatBrl(selectedAla.priceBrl)}</option>
                  <option value={2}>2 fantasias — {formatBrl(selectedAla.priceBrl * 2)}</option>
                  <option value={3}>3 fantasias — {formatBrl(selectedAla.priceBrl * 3)}</option>
                  <option value={4}>4 fantasias — {formatBrl(selectedAla.priceBrl * 4)}</option>
                </select>
              </div>

              <div className="cnpj-verify-box">
                <p style={{ fontWeight: 800, fontSize: '1.125rem' }}>
                  Total a pagar: {formatBrl(totalAmount)}
                </p>
                <p className="muted" style={{ fontSize: '0.875rem' }}>
                  Sem taxas escondidas. Você poderá revisar tudo com calma antes de pagar.
                </p>
              </div>
            </div>
          )}

          {/* STEP 2: Calm 4-Field Guest Details (Zero Password Wall) */}
          {step === 2 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <p className="muted" style={{ fontSize: '0.9375rem' }}>
                Não precisa criar senha nem cadastro longo. Preencha apenas os dados para o seu
                comprovante de retirada na quadra:
              </p>

              <div className="ni-field">
                <label htmlFor="buyer-name" className="ni-label">
                  Seu nome completo
                </label>
                <input
                  id="buyer-name"
                  type="text"
                  autoComplete="name"
                  className="ni-input"
                  placeholder="Ex.: Maria das Graças Silva"
                  value={buyerName}
                  onChange={(e) => {
                    setBuyerName(e.target.value);
                    setStepError(null);
                  }}
                />
              </div>

              <div className="grid-2">
                <div className="ni-field">
                  <label htmlFor="buyer-cpf" className="ni-label">
                    CPF (apenas números)
                  </label>
                  <input
                    id="buyer-cpf"
                    type="text"
                    inputMode="numeric"
                    className="ni-input"
                    placeholder="000.000.000-00"
                    value={buyerCpf}
                    onChange={(e) => {
                      setBuyerCpf(formatCpfInput(e.target.value));
                      setStepError(null);
                    }}
                  />
                </div>

                <div className="ni-field">
                  <label htmlFor="buyer-whatsapp" className="ni-label">
                    WhatsApp com DDD
                  </label>
                  <input
                    id="buyer-whatsapp"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    className="ni-input"
                    placeholder="(27) 99999-0000"
                    value={buyerWhatsapp}
                    onChange={(e) => {
                      setBuyerWhatsapp(formatPhoneInput(e.target.value));
                      setStepError(null);
                    }}
                  />
                </div>
              </div>

              <div className="ni-field">
                <label htmlFor="buyer-email" className="ni-label">
                  E-mail (opcional — para receber cópia do comprovante)
                </label>
                <input
                  id="buyer-email"
                  type="email"
                  autoComplete="email"
                  className="ni-input"
                  placeholder="seuemail@exemplo.com"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                />
              </div>

              {stepError && (
                <p className="ni-error" role="alert">
                  {stepError}
                </p>
              )}
            </div>
          )}

          {/* STEP 3: Payment Method Choice (Asaas Primary: Pix, Card, Boleto) */}
          {step === 3 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div className="cnpj-verify-box">
                <p className="t-eyebrow t-eyebrow--accent">RESUMO DO PEDIDO</p>
                <p style={{ fontWeight: 800 }}>
                  {quantity}× {selectedAla.code} — {selectedAla.title} (Tamanho {size}) ·{' '}
                  {formatBrl(totalAmount)}
                </p>
                <p className="muted" style={{ fontSize: '0.875rem' }}>
                  Desfilante: {buyerName} · Desfile em {ENREDO_2027.paradeDate}
                </p>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }} role="radiogroup" aria-label="Forma de pagamento">
                <button
                  type="button"
                  role="radio"
                  aria-checked={paymentMethod === 'PIX'}
                  className={`payment-method-card ${paymentMethod === 'PIX' ? 'payment-method-card--active' : ''}`}
                  onClick={() => setPaymentMethod('PIX')}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
                    <QrCode size={20} style={{ color: 'var(--ni-royal)' }} aria-hidden="true" />
                    Pix — Aprovação na hora (Recomendado)
                  </span>
                  <span className="muted" style={{ fontSize: '0.875rem' }}>
                    Pague pelo app do seu banco com QR Code ou Copia e Cola. Sem juros e com menor
                    taxa para a escola.
                  </span>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={paymentMethod === 'CREDIT_CARD'}
                  className={`payment-method-card ${paymentMethod === 'CREDIT_CARD' ? 'payment-method-card--active' : ''}`}
                  onClick={() => setPaymentMethod('CREDIT_CARD')}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
                    <CreditCard size={20} style={{ color: 'var(--ni-royal)' }} aria-hidden="true" />
                    Cartão de Crédito (1× a 3×)
                  </span>
                  <span className="muted" style={{ fontSize: '0.875rem' }}>
                    Processamento seguro via {PLACEHOLDER_WHATSAPP.gatewayLabel}.
                  </span>
                </button>

                {paymentMethod === 'CREDIT_CARD' && (
                  <div className="ni-field" style={{ paddingLeft: '12px' }}>
                    <label htmlFor="card-installments" className="ni-label">
                      Escolha em quantas vezes no cartão:
                    </label>
                    <select
                      id="card-installments"
                      className="ni-select"
                      value={installments}
                      onChange={(e) => setInstallments(Number(e.target.value))}
                    >
                      <option value={1}>1× de {formatBrl(totalAmount)} (à vista)</option>
                      <option value={2}>2× de {formatBrl(totalAmount / 2)}</option>
                      <option value={3}>3× de {formatBrl(totalAmount / 3)}</option>
                    </select>
                  </div>
                )}

                <button
                  type="button"
                  role="radio"
                  aria-checked={paymentMethod === 'BOLETO'}
                  className={`payment-method-card ${paymentMethod === 'BOLETO' ? 'payment-method-card--active' : ''}`}
                  onClick={() => setPaymentMethod('BOLETO')}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
                    <Barcode size={20} style={{ color: 'var(--ni-royal)' }} aria-hidden="true" />
                    Boleto Bancário
                  </span>
                  <span className="muted" style={{ fontSize: '0.875rem' }}>
                    Pague no aplicativo do banco, agência ou casa lotérica em até 3 dias úteis.
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 4: Senior-Safe Pix / Card / Boleto Completion + Anti-Fraud CNPJ Verification */}
          {step === 4 && charge && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {charge.status === 'PAID' ? (
                <div className="cnpj-verify-box" style={{ borderColor: 'var(--ni-whatsapp)', borderWidth: '2px' }}>
                  <p style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: 'var(--ni-whatsapp)', fontSize: '1.125rem' }}>
                    <Check size={22} aria-hidden="true" />
                    Pedido {charge.protocol} Confirmado!
                  </p>
                  <p>
                    <strong>{buyerName}</strong> — {quantity}× {selectedAla.code} ({selectedAla.title}),
                    Tamanho <strong>{size}</strong> · Total pago:{' '}
                    <strong>{formatBrl(charge.amountBrl)}</strong>.
                  </p>
                  <p className="muted" style={{ fontSize: '0.9375rem' }}>
                    Guarde o número <strong>{charge.protocol}</strong> para retirar sua fantasia na
                    quadra em Caratoíra. Você também pode enviar este comprovante para o WhatsApp da
                    escola abaixo.
                  </p>
                </div>
              ) : (
                <>
                  <div className="cnpj-verify-box">
                    <p style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: 'var(--ni-royal)' }}>
                      <ShieldCheck size={20} aria-hidden="true" />
                      Confira antes de pagar (Segurança Anti-Golpe)
                    </p>
                    <p>
                      Recebedor oficial: <strong>{PLACEHOLDER_WHATSAPP.officialReceiverName}</strong>
                    </p>
                    <p className="muted" style={{ fontSize: '0.875rem' }} data-assumed="true">
                      {PLACEHOLDER_WHATSAPP.cnpjDisplay} · Pedido <strong>{charge.protocol}</strong> ·
                      Valor: <strong>{formatBrl(charge.amountBrl)}</strong>
                    </p>
                  </div>

                  {charge.method === 'PIX' && charge.pixPayload && (
                    <div className="pix-qr-box">
                      <PixQrPreviewSvg seed={charge.pixPayload} />

                      <ActionButton
                        intent="confirm"
                        style={{ width: '100%', minHeight: '56px' }}
                        onClick={() => handleCopyCode(charge.pixPayload!)}
                      >
                        {copiedCode ? (
                          <>
                            <Check size={20} aria-hidden="true" />
                            Código Copiado! Agora abra o app do seu banco
                          </>
                        ) : (
                          <>
                            <Copy size={20} aria-hidden="true" />
                            Copiar Código Pix (Copia e Cola)
                          </>
                        )}
                      </ActionButton>

                      <ol className="pix-steps">
                        <li>
                          <strong>1.</strong> Toque no botão azul acima para copiar o código Pix.
                        </li>
                        <li>
                          <strong>2.</strong> Abra o aplicativo do seu banco e escolha{' '}
                          <strong>Pix → Pix Copia e Cola</strong>.
                        </li>
                        <li>
                          <strong>3.</strong> Confira o nome{' '}
                          <strong>{PLACEHOLDER_WHATSAPP.officialReceiverName}</strong> e confirme o
                          valor de <strong>{formatBrl(charge.amountBrl)}</strong>. Você tem{' '}
                          <strong>{charge.expiresInMinutes} minutos</strong> para pagar com calma.
                        </li>
                      </ol>
                    </div>
                  )}

                  {charge.method === 'BOLETO' && charge.boletoLine && (
                    <div className="pix-qr-box">
                      <p style={{ fontWeight: 700, textAlign: 'center' }}>
                        Linha digitável do Boleto Bancário:
                      </p>
                      <code
                        style={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.875rem',
                          wordBreak: 'break-all',
                          padding: '10px',
                          backgroundColor: 'var(--ni-alabaster)',
                          borderRadius: '4px',
                        }}
                      >
                        {charge.boletoLine}
                      </code>
                      <ActionButton
                        intent="confirm"
                        style={{ width: '100%', minHeight: '56px' }}
                        onClick={() => handleCopyCode(charge.boletoLine!)}
                      >
                        <Copy size={18} aria-hidden="true" />
                        {copiedCode ? 'Código do Boleto Copiado!' : 'Copiar Código do Boleto'}
                      </ActionButton>
                    </div>
                  )}

                  {charge.method === 'CREDIT_CARD' && (
                    <div className="pix-qr-box">
                      <p style={{ fontWeight: 700, textAlign: 'center' }}>
                        Cobrança segura no Cartão ({installments}× de{' '}
                        {formatBrl(charge.amountBrl / installments)}) preparada via Asaas.
                      </p>
                      {charge.checkoutUrl ? (
                        <a
                          href={charge.checkoutUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ni-btn ni-btn--confirm"
                          style={{ width: '100%' }}
                        >
                          Abrir Tela Segura de Cartão
                        </a>
                      ) : (
                        <ActionButton
                          intent="confirm"
                          style={{ width: '100%' }}
                          onClick={handleSimulatePaid}
                        >
                          Confirmar Pagamento no Cartão (Demonstração)
                        </ActionButton>
                      )}
                    </div>
                  )}

                  {charge.provider === 'demo' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <p className="placeholder-tag" data-assumed="true">
                        Modo demonstração local ativo — conecte a chave ASAAS_API_KEY nas variáveis
                        de ambiente do servidor para emitir cobranças reais.
                      </p>
                      {charge.method !== 'CREDIT_CARD' && (
                        <ActionButton intent="proceed" size="sm" onClick={handleSimulatePaid}>
                          Simular Confirmação de Pagamento (Teste)
                        </ActionButton>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Persistent Calm Human WhatsApp Lifeline inside Checkout */}
          <a
            href={buildWhatsAppUrl(
              charge
                ? `Olá, Novo Império! Fiz o pedido ${charge.protocol} (${selectedAla.code}, Tamanho ${size}) e gostaria de confirmar/tirar uma dúvida.`
                : helpMessage,
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="checkout-wa-lifeline"
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
              <WhatsAppIcon className="wa-float__icon" />
              <span>Ficou com dúvida? Pedir ajuda humana no WhatsApp</span>
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        </div>

        <div className="ni-modal__foot">
          {step === 4 ? (
            <>
              <ActionButton intent="cancel" onClick={requestClose}>
                Fechar Janela
              </ActionButton>
              <ActionButton intent="confirm" onClick={requestClose}>
                Concluir e Voltar ao Site
              </ActionButton>
            </>
          ) : (
            <>
              <ActionButton
                intent="cancel"
                onClick={() => {
                  if (step === 1) {
                    requestClose();
                  } else {
                    setStepError(null);
                    setStep((prev) => (prev === 3 ? 2 : 1));
                  }
                }}
              >
                <ArrowLeft size={18} aria-hidden="true" />
                {step === 1 ? 'Cancelar' : 'Voltar Etapa'}
              </ActionButton>

              {step === 1 && (
                <ActionButton intent="confirm" onClick={() => setStep(2)}>
                  Avançar para Dados
                  <ArrowRight size={18} aria-hidden="true" />
                </ActionButton>
              )}

              {step === 2 && (
                <ActionButton intent="confirm" onClick={handleAdvanceFromStep2}>
                  Avançar para Pagamento
                  <ArrowRight size={18} aria-hidden="true" />
                </ActionButton>
              )}

              {step === 3 && (
                <ActionButton
                  intent="confirm"
                  disabled={isSubmitting}
                  onClick={handleCreateCharge}
                >
                  {isSubmitting
                    ? 'Gerando pagamento seguro...'
                    : `Gerar ${paymentMethod === 'PIX' ? 'Pix' : paymentMethod === 'BOLETO' ? 'Boleto' : 'Pagamento'}`}
                </ActionButton>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
