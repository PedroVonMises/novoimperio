import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AMIGOS_MAGIC_ALA_ID,
  evaluateCouponDiscount,
  isAlaActive,
  isMagicLinkAla,
  MAX_COSTUMES_PER_ORDER,
} from '../../shared/costumeCatalog';
import {
  ACTIVE_ALAS_2027,
  ALAS_2027,
  formatBrl,
  getTotalRemaining,
  type AlaItem,
  type CostumeSize,
} from '../data/alas';
import { PLACEHOLDER_WHATSAPP } from '../data/placeholders';
import { fireImperialConfetti } from '../utils/celebrate';
import {
  clearCheckoutSession,
  getAnalyticsSessionId,
  getQuadraLeadHash,
  getCheckoutSession,
  markCheckoutSessionPaid,
  parsePromoParams,
  trackCheckoutEvent,
  storeCheckoutSession,
} from '../utils/referral';
import { formatPhoneInput } from '../utils/phones';
import { useReveillonPromo } from './useReveillonPromo';
import type { VoucherCostumeItem } from '../components/flows/WithdrawalVoucher';

export type PaymentMethod = 'PIX' | 'CREDIT_CARD';

export interface CartItemEntry {
  uid: string;
  alaId: string;
  size: CostumeSize;
  participantName: string;
}

export type CheckoutChargeStatus = 'PENDING' | 'PAID' | 'OVERDUE' | 'CANCELLED';

export interface CheckoutChargeResult {
  orderId: string;
  protocol: string;
  statusToken?: string;
  provider: 'asaas' | 'infinitepay' | 'demo';
  method: PaymentMethod;
  amountBrl: number;
  subtotalBrl?: number;
  discountBrl?: number;
  couponCode?: string;
  status: CheckoutChargeStatus;
  pixPayload?: string;
  pixQrCodeBase64?: string;
  checkoutUrl?: string;
  expiresInMinutes: number;
  paidAt?: string;
}

/** `denied`: o navegador recusou, e a pessoa precisa copiar à mão. */
export type CopyState = 'idle' | 'copied' | 'denied';

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function normalizeChargeStatus(raw?: string): CheckoutChargeStatus {
  if (raw === 'PAID' || raw === 'OVERDUE' || raw === 'CANCELLED') {
    return raw;
  }
  return 'PENDING';
}

function createUid(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function resolveAla(
  alaId?: string,
  catalog: readonly AlaItem[] = ALAS_2027,
  allowMagicLink = false,
): AlaItem {
  const fromCatalog = catalog.find((item) => item.id === alaId);
  if (fromCatalog) return fromCatalog;
  if (allowMagicLink) {
    const fromActive = ACTIVE_ALAS_2027.find((item) => item.id === alaId);
    if (fromActive) return fromActive;
  }
  return catalog[0] ?? ALAS_2027[0];
}

export function pickDefaultAvailableSize(ala: AlaItem): CostumeSize {
  if (ala.availableSizes.includes('M') && (ala.stockBySize.M ?? 0) > 0) {
    return 'M';
  }
  const firstInStock = ala.availableSizes.find((size) => (ala.stockBySize[size] ?? 0) > 0);
  if (firstInStock) {
    return firstInStock;
  }
  return ala.availableSizes.includes('M') ? 'M' : ala.availableSizes[0];
}

function pickFirstAvailableAla(catalog: readonly AlaItem[]): AlaItem {
  return catalog.find((item) => getTotalRemaining(item) > 0) ?? catalog[0] ?? ALAS_2027[0];
}

export function formatCpfInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

function isValidCpfDigits(digits: string): boolean {
  if (digits.length !== 11 || /^(\d)\1{10}$/.test(digits)) return false;
  const check = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) {
      sum += Number(digits[i]) * (len + 1 - i);
    }
    const rem = (sum * 10) % 11;
    return rem === 10 ? 0 : rem;
  };
  return check(9) === Number(digits[9]) && check(10) === Number(digits[10]);
}

function allowDemoFallback(): boolean {
  const env = (
    import.meta as unknown as { env?: { PROD?: boolean; VITE_ALLOW_DEMO_CHECKOUT?: string } }
  ).env;
  return !env?.PROD || env?.VITE_ALLOW_DEMO_CHECKOUT === 'true';
}

export function useCostumeCheckout(
  isOpen: boolean,
  initialAlaId: string | undefined,
  onClose: () => void,
  initialProtocol?: string,
  alas: readonly AlaItem[] = ALAS_2027,
  onStockChanged?: () => void,
  magicAccessToken?: string,
) {
  const isMagicLinkMode = Boolean(magicAccessToken) && isAlaActive(AMIGOS_MAGIC_ALA_ID);
  const reveillon = useReveillonPromo();
  const prevReveillonActiveRef = useRef<boolean>(reveillon.isActive);
  const [promoExpiredNotice, setPromoExpiredNotice] = useState<string | null>(null);
  const alasRef = useRef<readonly AlaItem[]>(alas);
  alasRef.current = alas;
  const onStockChangedRef = useRef(onStockChanged);
  onStockChangedRef.current = onStockChanged;

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [cartItems, setCartItems] = useState<CartItemEntry[]>(() => {
    const initialAla = isMagicLinkMode
      ? resolveAla(initialAlaId ?? AMIGOS_MAGIC_ALA_ID, alas, true)
      : initialAlaId
        ? resolveAla(initialAlaId, alas)
        : pickFirstAvailableAla(alas);
    return [
      {
        uid: createUid('item'),
        alaId: initialAla.id,
        size: pickDefaultAvailableSize(initialAla),
        participantName: '',
      },
    ];
  });
  // Itens congelados na cobrança: a partir da etapa 4 o catálogo não altera mais o pedido
  const [chargedItems, setChargedItems] = useState<VoucherCostumeItem[] | null>(null);
  const [referralCode, setReferralCode] = useState<string | undefined>(undefined);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState<string | undefined>(undefined);
  const [couponFeedback, setCouponFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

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
  const [codeCopy, setCodeCopy] = useState<CopyState>('idle');
  const [summaryCopied, setSummaryCopied] = useState(false);
  const [sharedForPayer, setSharedForPayer] = useState(false);
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [statusCheckMessage, setStatusCheckMessage] = useState<string | null>(null);

  const paidTrackedOrderRef = useRef<string | null>(null);
  const stockNotifiedOrderRef = useRef<string | null>(null);
  const lastStatusCheckAtRef = useRef<number>(0);
  const idempotencyKeyRef = useRef<string>(createUid('idem'));

  // Rotate idempotency key whenever the shopper changes cart, buyer, or payment selection
  const resetIdempotencyKey = useCallback(() => {
    idempotencyKeyRef.current = createUid('idem');
  }, []);

  // Reabre um pedido salvo neste aparelho (?pedido= ou "Meu comprovante" no rodapé)
  const restoreFromRedirect = useCallback(async (protocol: string): Promise<boolean> => {
    const session = getCheckoutSession(protocol);
    if (!session) return false;

    if (session.buyerName) setBuyerName(session.buyerName);
    if (session.buyerWhatsapp) setBuyerWhatsapp(session.buyerWhatsapp);
    if (session.referralCode) setReferralCode(session.referralCode);
    setPaymentMethod(session.method);
    if (session.installments) setInstallments(session.installments);
    setChargedItems(session.items);

    const restoredBase: CheckoutChargeResult = {
      orderId: session.orderId,
      protocol: session.protocol,
      statusToken: session.statusToken,
      provider: session.provider ?? 'infinitepay',
      method: session.method,
      amountBrl: session.amountBrl,
      subtotalBrl: session.subtotalBrl,
      discountBrl: session.discountBrl,
      couponCode: session.couponCode,
      status: session.status,
      pixPayload: session.pixPayload,
      pixQrCodeBase64: session.pixQrCodeBase64,
      checkoutUrl: session.checkoutUrl,
      expiresInMinutes: 30,
    };

    // Show restored step 4 immediately while polling live gateway status
    setStepError(null);
    setShowDiscardGuard(false);
    setCharge(restoredBase);
    setStep(4);

    try {
      const response = await fetch(
        `/api/checkout/status?orderId=${encodeURIComponent(session.orderId)}`,
        { headers: { 'x-order-token': session.statusToken } },
      );
      if (!response.ok) return true;
      const data = (await response.json()) as {
        status?: string;
        paidAt?: string;
        provider?: 'asaas' | 'infinitepay';
        method?: PaymentMethod;
        amountBrl?: number;
        subtotalBrl?: number;
        discountBrl?: number;
        couponCode?: string;
      };
      const nextStatus = normalizeChargeStatus(data.status);
      setCharge({
        ...restoredBase,
        provider: data.provider ?? restoredBase.provider,
        method: data.method ?? restoredBase.method,
        amountBrl: typeof data.amountBrl === 'number' ? data.amountBrl : restoredBase.amountBrl,
        subtotalBrl:
          typeof data.subtotalBrl === 'number' ? data.subtotalBrl : restoredBase.subtotalBrl,
        discountBrl:
          typeof data.discountBrl === 'number' ? data.discountBrl : restoredBase.discountBrl,
        couponCode: data.couponCode ?? restoredBase.couponCode,
        status: nextStatus,
        paidAt: data.paidAt,
      });
      if (nextStatus === 'PAID' && session.status !== 'PAID') {
        fireImperialConfetti({ reveillon: reveillon.isActive });
      }
      return true;
    } catch {
      // Keep restored session open so the 5s polling effect retries automatically
      return true;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    if (initialProtocol) {
      void restoreFromRedirect(initialProtocol);
      return;
    }

    setChargedItems(null);
    const currentAlas = alasRef.current;
    const promo = parsePromoParams();
    const promoAlaValid = promo.alaId && currentAlas.some((a) => a.id === promo.alaId);
    const resolvedAla = isMagicLinkMode
      ? resolveAla(initialAlaId ?? AMIGOS_MAGIC_ALA_ID, currentAlas, true)
      : initialAlaId
        ? resolveAla(initialAlaId, currentAlas)
        : promoAlaValid
          ? resolveAla(promo.alaId, currentAlas)
          : pickFirstAvailableAla(currentAlas);
    const firstUid = createUid('item');

    setStep(1);
    setCartItems([
      {
        uid: firstUid,
        alaId: resolvedAla.id,
        size: pickDefaultAvailableSize(resolvedAla),
        participantName: '',
      },
    ]);
    setReferralCode(promo.refCode);
    setCouponInput('');
    setAppliedCouponCode(undefined);
    setCouponFeedback(null);
    setStepError(null);
    setShowDiscardGuard(false);
    setCharge(null);
    setCodeCopy('idle');
    setSharedForPayer(false);
    setIsCheckingStatus(false);
    setStatusCheckMessage(null);
    setPromoExpiredNotice(null);
    prevReveillonActiveRef.current = reveillon.isActive;
    paidTrackedOrderRef.current = null;
    stockNotifiedOrderRef.current = null;
    idempotencyKeyRef.current = createUid('idem');

    trackCheckoutEvent('checkout_opened', {
      alaId: resolvedAla.id,
      referralCode: promo.refCode,
    });
  }, [isOpen, initialAlaId, initialProtocol, isMagicLinkMode, restoreFromRedirect]);

  const verifyChargeStatus = useCallback(
    async (manual = false) => {
      if (
        !charge ||
        charge.provider === 'demo' ||
        (charge.status !== 'PENDING' && charge.status !== 'OVERDUE') ||
        !charge.statusToken
      ) {
        return;
      }

      const now = Date.now();
      if (!manual && now - lastStatusCheckAtRef.current < 1500) {
        return;
      }
      lastStatusCheckAtRef.current = now;

      if (manual) {
        setIsCheckingStatus(true);
        setStatusCheckMessage(null);
      }

      try {
        const res = await fetch(
          `/api/checkout/status?orderId=${encodeURIComponent(charge.orderId)}`,
          {
            headers: {
              'x-order-token': charge.statusToken,
            },
          },
        );
        if (!res.ok) {
          if (manual) {
            setStatusCheckMessage(
              'Não foi possível consultar o banco agora. Tente novamente em alguns segundos.',
            );
          }
          return;
        }
        const data = (await res.json()) as { status?: string; paidAt?: string };
        const nextStatus = normalizeChargeStatus(data.status);
        if (nextStatus === 'PAID' || nextStatus === 'OVERDUE' || nextStatus === 'CANCELLED') {
          setCharge((prev) =>
            prev
              ? prev.status === nextStatus
                ? prev
                : { ...prev, status: nextStatus, paidAt: data.paidAt ?? prev.paidAt }
              : prev,
          );
          if (nextStatus === 'PAID') {
            setStatusCheckMessage(null);
            fireImperialConfetti({ reveillon: reveillon.isActive });
          }
        } else if (manual) {
          setStatusCheckMessage(
            'Pagamento ainda não confirmado pelo banco. Aguarde alguns instantes — seguimos verificando automaticamente a cada 5 segundos.',
          );
        }
      } catch {
        if (manual) {
          setStatusCheckMessage(
            'Sem conexão para consultar o pagamento. Verifique sua internet e tente novamente.',
          );
        }
      } finally {
        if (manual) {
          setIsCheckingStatus(false);
        }
      }
    },
    [charge],
  );

  // Poll live gateway status every 5s AND immediately on tab/app return (visibilitychange / focus)
  useEffect(() => {
    if (
      !isOpen ||
      step !== 4 ||
      !charge ||
      charge.provider === 'demo' ||
      (charge.status !== 'PENDING' && charge.status !== 'OVERDUE') ||
      !charge.statusToken
    ) {
      return;
    }

    const intervalId = window.setInterval(() => {
      void verifyChargeStatus(false);
    }, 5000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void verifyChargeStatus(false);
      }
    };

    const handleWindowFocus = () => {
      void verifyChargeStatus(false);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [isOpen, step, charge, verifyChargeStatus]);

  const handleCheckStatusNow = useCallback(() => {
    void verifyChargeStatus(true);
  }, [verifyChargeStatus]);

  // Mantém o pedido salvo coerente com o gateway: pago vira comprovante, estornado sai do aparelho
  useEffect(() => {
    if (charge?.status === 'PAID') {
      markCheckoutSessionPaid(charge.protocol);
    } else if (charge?.status === 'CANCELLED') {
      clearCheckoutSession(charge.protocol);
    }
  }, [charge]);

  // Record paid locally in window.__niAnalytics (authoritative KPI event is emitted server-side)
  useEffect(() => {
    if (charge?.status === 'PAID' && paidTrackedOrderRef.current !== charge.orderId) {
      paidTrackedOrderRef.current = charge.orderId;
      trackCheckoutEvent('paid', {
        orderId: charge.orderId,
        protocol: charge.protocol,
        provider: charge.provider,
        method: charge.method,
        amountBrl: charge.amountBrl,
        itemCount: (chargedItems ?? cartItems).length,
        referralCode,
      });
    }
  }, [charge, chargedItems, cartItems, referralCode]);

  // Refresh live public stock once a real order is confirmed (PAID)
  useEffect(() => {
    if (charge && charge.provider !== 'demo' && charge.status === 'PAID') {
      const notificationKey = `${charge.orderId}:${charge.status}`;
      if (stockNotifiedOrderRef.current !== notificationKey) {
        stockNotifiedOrderRef.current = notificationKey;
        onStockChangedRef.current?.();
      }
    }
  }, [charge]);

  const resolvedItems: VoucherCostumeItem[] = useMemo(
    () =>
      chargedItems ??
      cartItems.map((entry) => {
        const ala = resolveAla(entry.alaId, alas, isMagicLinkMode);
        return {
          alaId: ala.id,
          alaCode: ala.code,
          alaTitle: ala.title,
          size: entry.size,
          unitPriceBrl: reveillon.getEffectivePrice(ala),
          participantName: entry.participantName.trim() || undefined,
        };
      }),
    [chargedItems, cartItems, alas, isMagicLinkMode, reveillon],
  );

  const reveillonSavingsAmount = useMemo(() => {
    if (chargedItems) return 0;
    return cartItems.reduce((sum, entry) => {
      const ala = resolveAla(entry.alaId, alas, isMagicLinkMode);
      const effective = reveillon.getEffectivePrice(ala);
      return sum + Math.max(0, ala.priceBrl - effective);
    }, 0);
  }, [chargedItems, cartItems, alas, isMagicLinkMode, reveillon]);

  // Warn shopper honestly if the Réveillon promo ends at midnight while checkout is still open
  useEffect(() => {
    if (prevReveillonActiveRef.current && !reveillon.isActive && isOpen && step < 4) {
      setPromoExpiredNotice(
        'A Promoção de Réveillon encerrou às 23h59 de 31/12. Os valores do carrinho foram atualizados para o preço regular.',
      );
      resetIdempotencyKey();
    }
    prevReveillonActiveRef.current = reveillon.isActive;
  }, [reveillon.isActive, isOpen, step, resetIdempotencyKey]);

  const primaryItem = resolvedItems[0];
  const totalQuantity = resolvedItems.length;
  const subtotalAmount = resolvedItems.reduce((sum, item) => sum + item.unitPriceBrl, 0);
  const couponEvaluation = useMemo(() => {
    if (!appliedCouponCode) return null;
    return evaluateCouponDiscount(
      appliedCouponCode,
      resolvedItems.map((item) => ({ alaId: item.alaId, subtotalBrl: item.unitPriceBrl })),
    );
  }, [appliedCouponCode, resolvedItems]);
  const discountAmount = couponEvaluation?.ok ? couponEvaluation.discountBrl : 0;
  const totalAmount = Math.max(0, Math.round((subtotalAmount - discountAmount) * 100) / 100);
  const canAddMoreItems = cartItems.length < MAX_COSTUMES_PER_ORDER;

  // Auto-invalidate applied coupon if cart changes remove all eligible alas
  useEffect(() => {
    if (!appliedCouponCode) return;
    const check = evaluateCouponDiscount(
      appliedCouponCode,
      cartItems.map((entry) => ({ alaId: entry.alaId })),
    );
    if (!check.ok) {
      setAppliedCouponCode(undefined);
      setCouponFeedback({ type: 'error', message: check.error });
      resetIdempotencyKey();
    }
  }, [cartItems, appliedCouponCode, resetIdempotencyKey]);

  const isDirty =
    (buyerName.trim().length > 0 ||
      buyerCpf.trim().length > 0 ||
      buyerWhatsapp.trim().length > 0 ||
      cartItems.length > 1) &&
    step < 4;

  const clearAndClose = useCallback(() => {
    setBuyerName('');
    setBuyerCpf('');
    setBuyerWhatsapp('');
    setBuyerEmail('');
    setCouponInput('');
    setAppliedCouponCode(undefined);
    setCouponFeedback(null);
    setShowDiscardGuard(false);
    setCharge(null);
    setIsCheckingStatus(false);
    setStatusCheckMessage(null);
    onClose();
  }, [onClose]);

  const requestClose = useCallback(() => {
    if (isDirty && !showDiscardGuard) {
      setShowDiscardGuard(true);
      return;
    }
    clearAndClose();
  }, [isDirty, showDiscardGuard, clearAndClose]);

  const updateCartItem = useCallback(
    (uid: string, patch: Partial<Omit<CartItemEntry, 'uid'>>) => {
      resetIdempotencyKey();
      setCartItems((prev) =>
        prev.map((item) => {
          if (item.uid !== uid) return item;
          const next = { ...item, ...patch };
          const targetAla = resolveAla(next.alaId, alas, isMagicLinkMode);
          const alaChanged = patch.alaId !== undefined && patch.alaId !== item.alaId;
          if (
            !targetAla.availableSizes.includes(next.size) ||
            (alaChanged && patch.size === undefined && (targetAla.stockBySize[next.size] ?? 0) <= 0)
          ) {
            next.size = pickDefaultAvailableSize(targetAla);
          }
          return next;
        }),
      );
    },
    [alas, isMagicLinkMode, resetIdempotencyKey],
  );

  const handleAddCartItem = useCallback(() => {
    const newUid = createUid('item');
    setCartItems((prev) => {
      if (prev.length >= MAX_COSTUMES_PER_ORDER) return prev;
      const lastItem = prev[prev.length - 1];
      const targetAla = lastItem
        ? resolveAla(lastItem.alaId, alas, isMagicLinkMode)
        : pickFirstAvailableAla(alas);
      return [
        ...prev,
        {
          uid: newUid,
          alaId: targetAla.id,
          size: pickDefaultAvailableSize(targetAla),
          participantName: '',
        },
      ];
    });
    resetIdempotencyKey();
  }, [alas, isMagicLinkMode, resetIdempotencyKey]);

  const handleRemoveCartItem = useCallback(
    (uid: string) => {
      resetIdempotencyKey();
      setCartItems((prev) => (prev.length > 1 ? prev.filter((item) => item.uid !== uid) : prev));
    },
    [resetIdempotencyKey],
  );

  const handleChangeCouponInput = useCallback((value: string) => {
    setCouponInput(value);
    setCouponFeedback((prev) => (prev?.type === 'error' ? null : prev));
  }, []);

  const handleApplyCoupon = useCallback(() => {
    const res = evaluateCouponDiscount(
      couponInput,
      resolvedItems.map((item) => ({ alaId: item.alaId, subtotalBrl: item.unitPriceBrl })),
    );
    if (!res.ok) {
      setCouponFeedback({ type: 'error', message: res.error });
      return;
    }
    resetIdempotencyKey();
    setAppliedCouponCode(res.couponCode);
    setCouponInput(res.couponCode);
    setCouponFeedback({
      type: 'success',
      message: `Cupom ${res.couponCode} aplicado: ${formatBrl(res.discountBrl)} de desconto!`,
    });
    setStepError(null);
  }, [couponInput, resolvedItems, resetIdempotencyKey]);

  const handleRemoveCoupon = useCallback(() => {
    resetIdempotencyKey();
    setAppliedCouponCode(undefined);
    setCouponInput('');
    setCouponFeedback(null);
    setStepError(null);
  }, [resetIdempotencyKey]);

  const helpSummary = resolvedItems
    .map((item, idx) => `${idx + 1}. ${item.alaCode} (${item.size})`)
    .join(', ');

  const couponHelpNote =
    appliedCouponCode && discountAmount > 0
      ? `, Cupom ${appliedCouponCode} (-${formatBrl(discountAmount)})`
      : '';
  const helpMessage = `Olá, diretoria da Novo Império! Preciso de ajuda para finalizar a compra (${totalQuantity} fantasia(s): ${helpSummary}${couponHelpNote}, Total ${formatBrl(totalAmount)}).`;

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
    if (!isValidCpfDigits(cpfDigits)) {
      setStepError('CPF inválido. Confira os 11 números digitados (obrigatório para Pix e Cartão).');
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

  const handleSelectPaymentMethod = (method: PaymentMethod) => {
    resetIdempotencyKey();
    setStepError(null);
    setPaymentMethod(method);
  };

  const handleSelectInstallments = (count: number) => {
    resetIdempotencyKey();
    setStepError(null);
    setInstallments(count);
  };

  const handleCreateCharge = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setStepError(null);

    const idempotencyKey = idempotencyKeyRef.current;
    const requestBody = {
      alaId: primaryItem.alaId,
      size: primaryItem.size,
      quantity: totalQuantity,
      items: resolvedItems,
      couponCode: appliedCouponCode || undefined,
      referralCode: referralCode || undefined,
      sessionId: getAnalyticsSessionId(),
      leadHash: getQuadraLeadHash(),
      idempotencyKey,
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
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
          ...(magicAccessToken ? { 'x-magic-token': magicAccessToken } : {}),
        },
        body: JSON.stringify(requestBody),
      });

      if (response.ok) {
        const data = (await response.json()) as CheckoutChargeResult;
        setCharge(data);
        setChargedItems(resolvedItems);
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
        if (data.statusToken) {
          storeCheckoutSession({
            orderId: data.orderId,
            protocol: data.protocol,
            statusToken: data.statusToken,
            status: 'PENDING',
            provider: data.provider,
            method: data.method,
            amountBrl: data.amountBrl,
            subtotalBrl: data.subtotalBrl ?? subtotalAmount,
            discountBrl: data.discountBrl ?? discountAmount,
            couponCode: data.couponCode ?? appliedCouponCode,
            installments: paymentMethod === 'CREDIT_CARD' ? installments : 1,
            buyerName: buyerName.trim() || undefined,
            buyerWhatsapp: buyerWhatsapp.trim() || undefined,
            referralCode,
            items: resolvedItems,
            pixPayload: data.pixPayload,
            pixQrCodeBase64: data.pixQrCodeBase64,
            checkoutUrl: data.checkoutUrl,
            timestamp: Date.now(),
          });
        }
        return;
      }

      // If the serverless API answered with a real error (4xx/5xx), NEVER fabricate a fake Pix code!
      if (response.status !== 404 || !allowDemoFallback()) {
        let serverMessage =
          'Não foi possível gerar o pagamento agora. Tente novamente ou fale no WhatsApp oficial.';
        try {
          const errBody = (await response.json()) as { error?: string };
          if (typeof errBody?.error === 'string' && errBody.error.trim().length > 0) {
            serverMessage = errBody.error;
          }
        } catch {
          // Non-JSON error body
        }
        setStepError(serverMessage);
        return;
      }
    } catch {
      if (!allowDemoFallback()) {
        setStepError(
          'Sem conexão com o servidor de pagamento. Verifique sua internet ou peça ajuda no WhatsApp oficial.',
        );
        return;
      }
    } finally {
      setIsSubmitting(false);
    }

    // Interactive local preview fallback (only when running local static Vite dev/preview without /api)
    const protocol = `NI2027-DEMO${Math.floor(1000 + Math.random() * 9000)}`;
    const demoPixPayload = `00020126580014BR.GOV.BCB.PIX0136asaas-novo-imperio-${protocol.toLowerCase()}5204000053039865406${totalAmount.toFixed(2)}5802BR5925ACSEGRES NOVO IMPERIO6007VITORIA62070503***6304DEMO`;

    const demoCharge: CheckoutChargeResult = {
      orderId: `demo_${protocol}`,
      protocol,
      provider: 'demo',
      method: paymentMethod,
      amountBrl: totalAmount,
      subtotalBrl: subtotalAmount,
      discountBrl: discountAmount > 0 ? discountAmount : undefined,
      couponCode: discountAmount > 0 ? appliedCouponCode : undefined,
      status: 'PENDING',
      pixPayload: paymentMethod === 'PIX' ? demoPixPayload : undefined,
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
  };

  const handleCopyCode = async (text: string) => {
    if (!(await copyText(text))) {
      setCodeCopy('denied');
      return;
    }
    setCodeCopy('copied');
    window.setTimeout(() => setCodeCopy((prev) => (prev === 'copied' ? 'idle' : prev)), 6000);
  };

  const buildOtherPayerSummary = (currentCharge: CheckoutChargeResult): string => {
    const baseUrl =
      typeof window !== 'undefined'
        ? resolvedItems.some((item) => isMagicLinkAla(item.alaId))
          ? `${window.location.origin}/`
          : `${window.location.origin}${window.location.pathname}?ala=${encodeURIComponent(primaryItem.alaId)}`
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
      ...(currentCharge.couponCode && currentCharge.discountBrl
        ? [`Cupom aplicado: ${currentCharge.couponCode} (-${formatBrl(currentCharge.discountBrl)})`]
        : []),
      `Valor total: ${formatBrl(currentCharge.amountBrl)}`,
      'Fantasias:',
      itemsText,
    ];

    if (currentCharge.pixPayload) {
      lines.push('', 'Pix Copia e Cola:', currentCharge.pixPayload);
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
    setSummaryCopied(await copyText(summary));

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

  return {
    isMagicLinkMode,
    lockedAlaId: isMagicLinkMode ? AMIGOS_MAGIC_ALA_ID : undefined,
    step,
    setStep,
    cartItems,
    referralCode,
    couponInput,
    appliedCouponCode,
    couponFeedback,
    buyerName,
    setBuyerName: (val: string) => {
      resetIdempotencyKey();
      setBuyerName(val);
      setStepError(null);
    },
    buyerCpf,
    setBuyerCpf: (val: string) => {
      resetIdempotencyKey();
      setBuyerCpf(formatCpfInput(val));
      setStepError(null);
    },
    buyerWhatsapp,
    setBuyerWhatsapp: (val: string) => {
      resetIdempotencyKey();
      setBuyerWhatsapp(formatPhoneInput(val));
      setStepError(null);
    },
    buyerEmail,
    setBuyerEmail: (val: string) => {
      resetIdempotencyKey();
      setBuyerEmail(val);
    },
    paymentMethod,
    setPaymentMethod: handleSelectPaymentMethod,
    installments,
    setInstallments: handleSelectInstallments,
    stepError,
    setStepError,
    isSubmitting,
    showDiscardGuard,
    setShowDiscardGuard,
    charge,
    codeCopy,
    summaryCopied,
    sharedForPayer,
    isCheckingStatus,
    statusCheckMessage,
    resolvedItems,
    totalQuantity,
    subtotalAmount,
    discountAmount,
    reveillonSavingsAmount,
    promoExpiredNotice,
    isAlaInReveillonPromo: reveillon.isAlaPromo,
    getEffectiveAlaPrice: reveillon.getEffectivePrice,
    totalAmount,
    canAddMoreItems,
    helpSummary,
    helpMessage,
    otherPayerSummary,
    requestClose,
    clearAndClose,
    updateCartItem,
    handleAddCartItem,
    handleRemoveCartItem,
    handleChangeCouponInput,
    handleApplyCoupon,
    handleRemoveCoupon,
    handleAdvanceFromStep1,
    handleAdvanceFromStep2,
    handleCreateCharge,
    handleCopyCode,
    handleShareForOtherPayer,
    handleSimulatePaid,
    handleCheckStatusNow,
    restoreFromRedirect,
  };
}
