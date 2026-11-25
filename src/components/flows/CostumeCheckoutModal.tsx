import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Barcode,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  CreditCard,
  Plus,
  QrCode,
  Share2,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { ActionButton } from '../ui/ActionButton';
import { WhatsAppIcon } from '../ui/WhatsAppFloat';
import { WithdrawalVoucher, type VoucherCostumeItem } from './WithdrawalVoucher';
import { useDialogFocusTrap } from '../../hooks/useDialogFocusTrap';
import { ALAS_2027, COSTUME_SIZES, formatBrl, type CostumeSize } from '../../data/alas';
import { ENREDO_2027 } from '../../data/heritage';
import { buildWhatsAppUrl, PLACEHOLDER_WHATSAPP } from '../../data/placeholders';
import { fireImperialConfetti } from '../../utils/celebrate';
import {
  getAnalyticsSessionId,
  getQuadraLeadHash,
  parsePromoParams,
  trackCheckoutEvent,
} from '../../utils/referral';

export type PaymentMethod = 'PIX' | 'CREDIT_CARD' | 'BOLETO';

interface CartItemEntry {
  uid: string;
  alaId: string;
  size: CostumeSize;
  participantName: string;
}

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

const SIZE_MEASUREMENT_GUIDE: ReadonlyArray<{
  size: CostumeSize;
  manequim: string;
  chest: string;
  waist: string;
}> = [
  { size: 'P', manequim: '36-38', chest: '88-96 cm', waist: '72-80 cm' },
  { size: 'M', manequim: '40-42', chest: '97-104 cm', waist: '81-88 cm' },
  { size: 'G', manequim: '44-46', chest: '105-112 cm', waist: '89-96 cm' },
  { size: 'GG', manequim: '48-50', chest: '113-122 cm', waist: '97-106 cm' },
  { size: 'EXG', manequim: '52+', chest: '123+ cm', waist: '107+ cm' },
];

function createCartUid(): string {
  return `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function resolveAla(alaId?: string) {
  return ALAS_2027.find((item) => item.id === alaId) ?? ALAS_2027[0];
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
  const [cartItems, setCartItems] = useState<CartItemEntry[]>(() => [
    {
      uid: createCartUid(),
      alaId: resolveAla(initialAlaId).id,
      size: 'M',
      participantName: '',
    },
  ]);
  const [openSizeGuides, setOpenSizeGuides] = useState<Record<string, boolean>>({});
  const [referralCode, setReferralCode] = useState<string | undefined>(undefined);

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
  const [sharedForPayer, setSharedForPayer] = useState(false);

  const paidTrackedOrderRef = useRef<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const promo = parsePromoParams();
      const promoAlaValid = promo.alaId && ALAS_2027.some((a) => a.id === promo.alaId);
      const resolvedAlaId = initialAlaId
        ? resolveAla(initialAlaId).id
        : promoAlaValid
          ? promo.alaId!
          : ALAS_2027[0].id;
      const firstUid = createCartUid();

      setStep(1);
      setCartItems([
        {
          uid: firstUid,
          alaId: resolvedAlaId,
          size: 'M',
          participantName: '',
        },
      ]);
      setOpenSizeGuides({ [firstUid]: true });
      setReferralCode(promo.refCode);
      setStepError(null);
      setShowDiscardGuard(false);
      setCharge(null);
      setCopiedCode(false);
      setSharedForPayer(false);
      paidTrackedOrderRef.current = null;

      trackCheckoutEvent('checkout_opened', {
        alaId: resolvedAlaId,
        referralCode: promo.refCode,
      });
    }
  }, [isOpen, initialAlaId]);

  // Poll live gateway status every 5s while waiting on a non-demo PENDING charge
  useEffect(() => {
    if (
      !isOpen ||
      step !== 4 ||
      !charge ||
      charge.provider === 'demo' ||
      charge.status !== 'PENDING'
    ) {
      return;
    }

    let cancelled = false;

    const pollStatus = async () => {
      try {
        const res = await fetch(
          `/api/checkout/status?orderId=${encodeURIComponent(charge.orderId)}`,
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { status?: string };
        if (!cancelled && data.status === 'PAID') {
          setCharge((prev) => (prev ? { ...prev, status: 'PAID' } : prev));
          fireImperialConfetti();
        }
      } catch {
        // Ignore transient network failures during background polling
      }
    };

    const intervalId = window.setInterval(pollStatus, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [isOpen, step, charge?.orderId, charge?.provider, charge?.status]);

  // Track paid analytics event once per confirmed order
  useEffect(() => {
    if (
      charge?.status === 'PAID' &&
      paidTrackedOrderRef.current !== charge.orderId
    ) {
      paidTrackedOrderRef.current = charge.orderId;
      trackCheckoutEvent('paid', {
        orderId: charge.orderId,
        protocol: charge.protocol,
        provider: charge.provider,
        method: charge.method,
        amountBrl: charge.amountBrl,
        itemCount: cartItems.length,
        referralCode,
      });
    }
  }, [charge, cartItems.length, referralCode]);

  const resolvedItems: VoucherCostumeItem[] = useMemo(
    () =>
      cartItems.map((entry) => {
        const ala = resolveAla(entry.alaId);
        return {
          alaId: ala.id,
          alaCode: ala.code,
          alaTitle: ala.title,
          size: entry.size,
          unitPriceBrl: ala.priceBrl,
          participantName: entry.participantName.trim() || undefined,
        };
      }),
    [cartItems],
  );

  const primaryItem = resolvedItems[0];
  const totalQuantity = resolvedItems.length;
  const totalAmount = resolvedItems.reduce((sum, item) => sum + item.unitPriceBrl, 0);

  const isDirty =
    (buyerName.trim().length > 0 ||
      buyerCpf.trim().length > 0 ||
      buyerWhatsapp.trim().length > 0 ||
      cartItems.length > 1) &&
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

  const updateCartItem = (uid: string, patch: Partial<Omit<CartItemEntry, 'uid'>>) => {
    setCartItems((prev) =>
      prev.map((item) => (item.uid === uid ? { ...item, ...patch } : item)),
    );
  };

  const handleAddCartItem = () => {
    const lastItem = cartItems[cartItems.length - 1];
    const newUid = createCartUid();
    setCartItems((prev) => [
      ...prev,
      {
        uid: newUid,
        alaId: lastItem ? lastItem.alaId : ALAS_2027[0].id,
        size: 'M',
        participantName: '',
      },
    ]);
    setOpenSizeGuides((prev) => ({ ...prev, [newUid]: false }));
  };

  const handleRemoveCartItem = (uid: string) => {
    setCartItems((prev) => (prev.length > 1 ? prev.filter((item) => item.uid !== uid) : prev));
  };

  const toggleSizeGuide = (uid: string) => {
    setOpenSizeGuides((prev) => ({ ...prev, [uid]: !prev[uid] }));
  };

  const helpSummary = resolvedItems
    .map((item, idx) => `${idx + 1}. ${item.alaCode} (${item.size})`)
    .join(', ');

  const helpMessage = `Olá, diretoria da Novo Império! Preciso de ajuda para finalizar a compra (${totalQuantity} fantasia(s): ${helpSummary}, Total ${formatBrl(totalAmount)}).`;

  const handleAdvanceFromStep1 = () => {
    setStepError(null);
    trackCheckoutEvent('step_2', {
      itemCount: totalQuantity,
      totalQuantity,
      totalAmountBrl: totalAmount,
      items: resolvedItems,
      referralCode,
    });
    setStep(2);
  };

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
    trackCheckoutEvent('step_3', {
      itemCount: totalQuantity,
      totalQuantity,
      totalAmountBrl: totalAmount,
      referralCode,
    });
    setStep(3);
  };

  const handleCreateCharge = async () => {
    setIsSubmitting(true);
    setStepError(null);

    const requestBody = {
      alaId: primaryItem.alaId,
      size: primaryItem.size,
      quantity: totalQuantity,
      items: resolvedItems,
      referralCode: referralCode || undefined,
      sessionId: getAnalyticsSessionId(),
      leadHash: getQuadraLeadHash(),
      paymentMethod,
      installments: paymentMethod === 'CREDIT_CARD' ? installments : 1,
      buyer: {
        name: buyerName.trim(),
        cpf: buyerCpf.replace(/\D/g, ''),
        whatsapp: buyerWhatsapp.replace(/\D/g, ''),
        email: buyerEmail.trim() || undefined,
      },
    };

    try {
      const response = await fetch('/api/checkout/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
      });

      if (response.ok) {
        const data = (await response.json()) as CheckoutChargeResult;
        setCharge(data);
        setStep(4);
        trackCheckoutEvent('charge_created', {
          orderId: data.orderId,
          protocol: data.protocol,
          provider: data.provider,
          method: data.method,
          amountBrl: data.amountBrl,
          itemCount: totalQuantity,
          referralCode,
        });
        fireImperialConfetti();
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

    const demoCharge: CheckoutChargeResult = {
      orderId: `demo_${protocol}`,
      protocol,
      provider: 'demo',
      method: paymentMethod,
      amountBrl: totalAmount,
      status: 'PENDING',
      pixPayload: paymentMethod === 'PIX' ? demoPixPayload : undefined,
      boletoLine: paymentMethod === 'BOLETO' ? demoBoletoLine : undefined,
      expiresInMinutes: 30,
    };

    setCharge(demoCharge);
    setStep(4);
    trackCheckoutEvent('charge_created', {
      orderId: demoCharge.orderId,
      protocol: demoCharge.protocol,
      provider: demoCharge.provider,
      method: demoCharge.method,
      amountBrl: demoCharge.amountBrl,
      itemCount: totalQuantity,
      referralCode,
    });
    fireImperialConfetti();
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

  const buildOtherPayerSummary = (currentCharge: CheckoutChargeResult): string => {
    const baseUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}?ala=${encodeURIComponent(primaryItem.alaId)}`
        : '';
    const itemsText = resolvedItems
      .map((item, idx) => {
        const who = item.participantName || buyerName.trim() || 'Desfilante';
        return `- ${idx + 1}. ${item.alaCode} ${item.alaTitle} (Tam. ${item.size}) - ${who}: ${formatBrl(item.unitPriceBrl)}`;
      })
      .join('\n');

    const lines = [
      `Pagamento de Fantasia - ${PLACEHOLDER_WHATSAPP.officialReceiverName}`,
      `Protocolo: ${currentCharge.protocol}`,
      `Pedido feito por: ${buyerName.trim() || 'Desfilante Imperiano'}`,
      `Valor total: ${formatBrl(currentCharge.amountBrl)}`,
      'Fantasias:',
      itemsText,
    ];

    if (currentCharge.pixPayload) {
      lines.push('', 'Pix Copia e Cola:', currentCharge.pixPayload);
    }
    if (currentCharge.boletoLine) {
      lines.push('', 'Linha digitável do Boleto:', currentCharge.boletoLine);
    }
    if (currentCharge.checkoutUrl) {
      lines.push('', `Link seguro de pagamento: ${currentCharge.checkoutUrl}`);
    } else if (baseUrl) {
      lines.push('', `Página oficial da escola: ${baseUrl}`);
    }

    return lines.join('\n');
  };

  const handleShareForOtherPayer = async (currentCharge: CheckoutChargeResult) => {
    const summary = buildOtherPayerSummary(currentCharge);

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summary);
      }
    } catch {
      // Fallback still reveals copyable box below
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Pagamento Fantasia Novo Império - ${currentCharge.protocol}`,
          text: summary,
        });
      } catch {
        // User cancelled native share sheet or unsupported desktop context
      }
    }

    setSharedForPayer(true);
  };

  const handleSimulatePaid = () => {
    setCharge((prev) => (prev ? { ...prev, status: 'PAID' } : prev));
    fireImperialConfetti();
  };

  const otherPayerSummary = charge ? buildOtherPayerSummary(charge) : '';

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
        style={{ maxWidth: '660px' }}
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

          {referralCode && step <= 3 && (
            <div className="checkout-ref-badge" role="status">
              <span>
                Indicação ativa: <strong>{referralCode}</strong>
              </span>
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

          {/* STEP 1: Multi-Ala / Family Group Cart, Size Tiles & Inline Guided Size Helper */}
          {step === 1 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {cartItems.map((entry, idx) => {
                const entryAla = resolveAla(entry.alaId);
                const guideOpen = Boolean(openSizeGuides[entry.uid]);
                const entryLabelId = `checkout-ala-${entry.uid}`;
                const participantInputId = `checkout-participant-${entry.uid}`;

                return (
                  <div key={entry.uid} className="cart-item-card">
                    {cartItems.length > 1 && (
                      <div className="cart-item-card__head">
                        <span className="cart-item-card__title">
                          Fantasia {idx + 1} · {formatBrl(entryAla.priceBrl)}
                        </span>
                        <ActionButton
                          intent="cancel"
                          size="sm"
                          aria-label={`Remover fantasia ${idx + 1}`}
                          onClick={() => handleRemoveCartItem(entry.uid)}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                          <span>Remover</span>
                        </ActionButton>
                      </div>
                    )}

                    <div className="ni-field">
                      <label htmlFor={entryLabelId} className="ni-label">
                        {cartItems.length > 1
                          ? `Ala da fantasia ${idx + 1}`
                          : 'Qual fantasia você deseja comprar?'}
                      </label>
                      <select
                        id={entryLabelId}
                        className="ni-select"
                        value={entry.alaId}
                        onChange={(e) => updateCartItem(entry.uid, { alaId: e.target.value })}
                      >
                        {ALAS_2027.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.code} - {item.title} ({formatBrl(item.priceBrl)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="ni-field">
                      <span className="ni-label">Selecione o tamanho (toque no botão):</span>
                      <div
                        className="size-tile-grid"
                        role="group"
                        aria-label={`Tamanhos da fantasia ${idx + 1}`}
                      >
                        {COSTUME_SIZES.map((s) => (
                          <button
                            key={s}
                            type="button"
                            className="size-tile"
                            aria-pressed={entry.size === s}
                            onClick={() => updateCartItem(entry.uid, { size: s })}
                          >
                            {s}
                          </button>
                        ))}
                      </div>

                      <div className="size-guide-wrap">
                        <button
                          type="button"
                          className="size-guide-toggle"
                          aria-expanded={guideOpen}
                          onClick={() => toggleSizeGuide(entry.uid)}
                        >
                          <span>Guia de medidas (Peito e Cintura - P ao EXG)</span>
                          {guideOpen ? (
                            <ChevronUp size={18} aria-hidden="true" />
                          ) : (
                            <ChevronDown size={18} aria-hidden="true" />
                          )}
                        </button>

                        {guideOpen && (
                          <div className="size-guide-table-wrap">
                            <table className="size-guide-table">
                              <thead>
                                <tr>
                                  <th scope="col">Tam.</th>
                                  <th scope="col">Manequim</th>
                                  <th scope="col">Peito</th>
                                  <th scope="col">Cintura</th>
                                </tr>
                              </thead>
                              <tbody>
                                {SIZE_MEASUREMENT_GUIDE.map((row) => (
                                  <tr
                                    key={row.size}
                                    className={
                                      entry.size === row.size ? 'size-guide-row--selected' : undefined
                                    }
                                  >
                                    <td>
                                      <strong>{row.size}</strong>
                                    </td>
                                    <td>{row.manequim}</td>
                                    <td>{row.chest}</td>
                                    <td>{row.waist}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="ni-field">
                      <label htmlFor={participantInputId} className="ni-label">
                        Nome de quem vai vestir (opcional - ideal para familiar ou amigo)
                      </label>
                      <input
                        id={participantInputId}
                        type="text"
                        className="ni-input"
                        placeholder="Ex.: Ana Paula (deixe em branco se for para você)"
                        value={entry.participantName}
                        onChange={(e) =>
                          updateCartItem(entry.uid, { participantName: e.target.value })
                        }
                      />
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                className="ni-btn ni-btn--proceed add-costume-btn"
                onClick={handleAddCartItem}
              >
                <Plus size={18} aria-hidden="true" />
                <span>+ Adicionar outra fantasia (familiar/amigo)</span>
              </button>

              <div className="cnpj-verify-box" aria-live="polite">
                {cartItems.length > 1 && (
                  <ul className="cart-summary-list">
                    {resolvedItems.map((item, idx) => (
                      <li key={`${item.alaId}-${idx}`} className="cart-summary-list__row">
                        <span>
                          {idx + 1}. {item.alaCode} - {item.alaTitle} (Tam. {item.size})
                          {item.participantName ? ` - ${item.participantName}` : ''}
                        </span>
                        <strong>{formatBrl(item.unitPriceBrl)}</strong>
                      </li>
                    ))}
                  </ul>
                )}
                <p style={{ fontWeight: 800, fontSize: '1.125rem' }}>
                  Total a pagar ({totalQuantity}{' '}
                  {totalQuantity === 1 ? 'fantasia' : 'fantasias'}): {formatBrl(totalAmount)}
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
                  E-mail (opcional, para receber cópia do comprovante)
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
                <ul className="cart-summary-list">
                  {resolvedItems.map((item, idx) => (
                    <li key={`${item.alaId}-${idx}`} className="cart-summary-list__row">
                      <span>
                        {item.alaCode} - {item.alaTitle} (Tam. {item.size})
                        {item.participantName ? ` - ${item.participantName}` : ''}
                      </span>
                      <strong>{formatBrl(item.unitPriceBrl)}</strong>
                    </li>
                  ))}
                </ul>
                <p style={{ fontWeight: 800, marginTop: '4px' }}>
                  Total ({totalQuantity} {totalQuantity === 1 ? 'fantasia' : 'fantasias'}):{' '}
                  {formatBrl(totalAmount)}
                </p>
                <p className="muted" style={{ fontSize: '0.875rem' }}>
                  Responsável: {buyerName} · Desfile em {ENREDO_2027.paradeDate}
                </p>
              </div>

              <div
                style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
                role="radiogroup"
                aria-label="Forma de pagamento"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={paymentMethod === 'PIX'}
                  className={`payment-method-card ${paymentMethod === 'PIX' ? 'payment-method-card--active' : ''}`}
                  onClick={() => setPaymentMethod('PIX')}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
                    <QrCode size={20} style={{ color: 'var(--ni-royal)' }} aria-hidden="true" />
                    Pix: Aprovação na hora (Recomendado)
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

          {/* STEP 4: Senior-Safe Payment Completion, Share for Other Payer, Polling & Withdrawal Voucher */}
          {step === 4 && charge && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {charge.status === 'PAID' ? (
                <WithdrawalVoucher
                  protocol={charge.protocol}
                  orderId={charge.orderId}
                  amountBrl={charge.amountBrl}
                  paymentMethod={charge.method}
                  buyerName={buyerName}
                  buyerWhatsapp={buyerWhatsapp}
                  items={resolvedItems}
                  referralCode={referralCode}
                />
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
                    {charge.provider !== 'demo' && (
                      <p className="checkout-polling-note" role="status" aria-live="polite">
                        Aguardando confirmação automática do pagamento (atualiza a cada 5 segundos)...
                      </p>
                    )}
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
                          <strong>Pix -&gt; Pix Copia e Cola</strong>.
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

                  {/* Share payment summary so a relative/friend can pay for the shopper */}
                  <div className="share-payer-box">
                    <ActionButton
                      intent="proceed"
                      style={{ width: '100%' }}
                      onClick={() => handleShareForOtherPayer(charge)}
                    >
                      <Share2 size={18} aria-hidden="true" />
                      <span>
                        {sharedForPayer
                          ? 'Resumo copiado! Envie para quem vai pagar'
                          : 'Gerar link para outro pagar'}
                      </span>
                    </ActionButton>
                    <p className="muted" style={{ fontSize: '0.875rem' }}>
                      Copia o resumo completo com Pix Copia e Cola ou link para um familiar ou
                      amigo pagar para você.
                    </p>

                    {sharedForPayer && (
                      <div className="share-payer-preview" role="region" aria-label="Resumo copiado para outro pagador">
                        <pre className="share-payer-preview__text">{otherPayerSummary}</pre>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(otherPayerSummary)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ni-btn ni-btn--proceed ni-btn--sm"
                          style={{ width: '100%' }}
                        >
                          <WhatsAppIcon className="share-payer-preview__wa-icon" />
                          <span>Enviar este resumo no WhatsApp</span>
                        </a>
                      </div>
                    )}
                  </div>

                  {charge.provider === 'demo' && charge.method !== 'CREDIT_CARD' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <ActionButton intent="proceed" size="sm" onClick={handleSimulatePaid}>
                        Simular Confirmação de Pagamento (Teste)
                      </ActionButton>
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
                ? `Olá, Novo Império! Fiz o pedido ${charge.protocol} (${helpSummary}) e gostaria de confirmar/tirar uma dúvida.`
                : helpMessage,
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="checkout-wa-lifeline no-print"
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '10px' }}>
              <WhatsAppIcon className="wa-float__icon" />
              <span>Ficou com dúvida? Pedir ajuda humana no WhatsApp</span>
            </span>
            <ArrowRight size={18} aria-hidden="true" />
          </a>
        </div>

        <div className="ni-modal__foot no-print">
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
                <ActionButton intent="confirm" onClick={handleAdvanceFromStep1}>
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
