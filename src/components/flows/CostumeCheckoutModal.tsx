import { useEffect } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';
import { ActionButton } from '../ui/ActionButton';
import { ChristmasPromoBanner } from '../ui/ChristmasPromoBanner';
import { WhatsAppIcon } from '../ui/WhatsAppFloat';
import { useDialogFocusTrap } from '../../hooks/useDialogFocusTrap';
import { useCostumeCheckout, type PaymentMethod } from '../../hooks/useCostumeCheckout';
import {
  applyChristmasPromoToAlas,
  useChristmasPromo,
  type ChristmasPromoState,
} from '../../hooks/useChristmasPromo';
import { ALAS_2027, type AlaItem } from '../../data/alas';
import { buildWhatsAppUrl } from '../../data/placeholders';
import { CheckoutStepCart } from './checkout/CheckoutStepCart';
import { CheckoutStepBuyer } from './checkout/CheckoutStepBuyer';
import { CheckoutStepPayment } from './checkout/CheckoutStepPayment';
import { CheckoutStepCharge } from './checkout/CheckoutStepCharge';

export type { PaymentMethod };

interface CostumeCheckoutModalProps {
  isOpen: boolean;
  alas?: readonly AlaItem[];
  christmasPromo?: ChristmasPromoState;
  initialAlaId?: string;
  initialProtocol?: string;
  onStockChanged?: () => void;
  magicAccessToken?: string;
  onClose: () => void;
}

export function CostumeCheckoutModal({
  isOpen,
  alas = ALAS_2027,
  christmasPromo,
  initialAlaId,
  initialProtocol,
  onStockChanged,
  magicAccessToken,
  onClose,
}: CostumeCheckoutModalProps) {
  const internalPromo = useChristmasPromo();
  const activePromo = christmasPromo ?? internalPromo;
  const effectiveAlas = applyChristmasPromoToAlas(alas, activePromo.isActive);
  const checkout = useCostumeCheckout(
    isOpen,
    initialAlaId,
    onClose,
    initialProtocol,
    effectiveAlas,
    onStockChanged,
    magicAccessToken,
  );
  const dialogRef = useDialogFocusTrap(isOpen, checkout.requestClose);

  useEffect(() => {
    if (isOpen && checkout.charge?.status === 'PAID' && dialogRef.current) {
      dialogRef.current.scrollTo?.({ top: 0, behavior: 'auto' });
    }
  }, [isOpen, checkout.charge?.status, dialogRef]);

  if (!isOpen) return null;

  const { step, charge } = checkout;

  return (
    <div
      className="ni-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) checkout.requestClose();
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
                : checkout.isMagicLinkMode
                  ? `LINK EXCLUSIVO · ALA AMIGOS DO IMPÉRIO · ETAPA ${step} DE 3`
                  : `COMPRA DE FANTASIA · ETAPA ${step} DE 3`}
            </p>
            <h2 id="checkout-modal-title" className="t-h3" style={{ marginTop: '4px' }}>
              {step === 1 &&
                (checkout.isMagicLinkMode
                  ? '1. Escolha o Tamanho — Amigos do Império'
                  : '1. Escolha sua Fantasia e Tamanho')}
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
            onClick={checkout.requestClose}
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

          {step <= 3 && activePromo.isActive && (
            <ChristmasPromoBanner promo={activePromo} variant="checkout" />
          )}

          {checkout.referralCode && step <= 3 && (
            <div className="checkout-ref-badge" role="status">
              <span>
                Indicação ativa: <strong>{checkout.referralCode}</strong>
              </span>
            </div>
          )}

          {checkout.showDiscardGuard && (
            <div className="discard-guard" role="alert">
              <p className="discard-guard__text">
                Deseja realmente cancelar e sair desta compra? Nenhum valor foi cobrado ainda.
              </p>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <ActionButton intent="cancel" size="sm" onClick={checkout.clearAndClose}>
                  Sim, Cancelar e Sair
                </ActionButton>
                <ActionButton
                  intent="confirm"
                  size="sm"
                  onClick={() => checkout.setShowDiscardGuard(false)}
                >
                  Continuar Compra
                </ActionButton>
              </div>
            </div>
          )}

          {step === 1 && (
            <CheckoutStepCart
              alas={effectiveAlas}
              lockedAlaId={checkout.lockedAlaId}
              allowMagicLink={checkout.isMagicLinkMode}
              cartItems={checkout.cartItems}
              resolvedItems={checkout.resolvedItems}
              totalQuantity={checkout.totalQuantity}
              subtotalAmount={checkout.subtotalAmount}
              discountAmount={checkout.discountAmount}
              totalAmount={checkout.totalAmount}
              couponInput={checkout.couponInput}
              appliedCouponCode={checkout.appliedCouponCode}
              couponFeedback={checkout.couponFeedback}
              canAddMoreItems={checkout.canAddMoreItems}
              onUpdateItem={checkout.updateCartItem}
              onAddItem={checkout.handleAddCartItem}
              onRemoveItem={checkout.handleRemoveCartItem}
              onChangeCouponInput={checkout.handleChangeCouponInput}
              onApplyCoupon={checkout.handleApplyCoupon}
              onRemoveCoupon={checkout.handleRemoveCoupon}
            />
          )}

          {step === 2 && (
            <CheckoutStepBuyer
              buyerName={checkout.buyerName}
              buyerCpf={checkout.buyerCpf}
              buyerWhatsapp={checkout.buyerWhatsapp}
              buyerEmail={checkout.buyerEmail}
              stepError={checkout.stepError}
              onChangeName={checkout.setBuyerName}
              onChangeCpf={checkout.setBuyerCpf}
              onChangeWhatsapp={checkout.setBuyerWhatsapp}
              onChangeEmail={checkout.setBuyerEmail}
            />
          )}

          {step === 3 && (
            <CheckoutStepPayment
              resolvedItems={checkout.resolvedItems}
              totalQuantity={checkout.totalQuantity}
              subtotalAmount={checkout.subtotalAmount}
              discountAmount={checkout.discountAmount}
              totalAmount={checkout.totalAmount}
              couponInput={checkout.couponInput}
              appliedCouponCode={checkout.appliedCouponCode}
              couponFeedback={checkout.couponFeedback}
              buyerName={checkout.buyerName}
              paymentMethod={checkout.paymentMethod}
              installments={checkout.installments}
              stepError={checkout.stepError}
              onSelectPaymentMethod={checkout.setPaymentMethod}
              onSelectInstallments={checkout.setInstallments}
              onChangeCouponInput={checkout.handleChangeCouponInput}
              onApplyCoupon={checkout.handleApplyCoupon}
              onRemoveCoupon={checkout.handleRemoveCoupon}
            />
          )}

          {step === 4 && charge && (
            <CheckoutStepCharge
              charge={charge}
              buyerName={checkout.buyerName}
              buyerWhatsapp={checkout.buyerWhatsapp}
              resolvedItems={checkout.resolvedItems}
              referralCode={checkout.referralCode}
              installments={checkout.installments}
              copiedCode={checkout.copiedCode}
              sharedForPayer={checkout.sharedForPayer}
              isCheckingStatus={checkout.isCheckingStatus}
              statusCheckMessage={checkout.statusCheckMessage}
              otherPayerSummary={checkout.otherPayerSummary}
              onCopyCode={checkout.handleCopyCode}
              onShareForOtherPayer={checkout.handleShareForOtherPayer}
              onSimulatePaid={checkout.handleSimulatePaid}
              onCheckStatusNow={checkout.handleCheckStatusNow}
            />
          )}

          {/* Persistent Calm Human WhatsApp Lifeline inside Checkout */}
          <a
            href={buildWhatsAppUrl(
              charge
                ? `Olá, Novo Império! Fiz o pedido ${charge.protocol} (${checkout.helpSummary}) e gostaria de confirmar/tirar uma dúvida.`
                : checkout.helpMessage,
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
              <ActionButton intent="cancel" onClick={checkout.requestClose}>
                Fechar Janela
              </ActionButton>
              <ActionButton intent="confirm" onClick={checkout.requestClose}>
                Concluir e Voltar ao Site
              </ActionButton>
            </>
          ) : (
            <>
              <ActionButton
                intent="cancel"
                onClick={() => {
                  if (step === 1) {
                    checkout.requestClose();
                  } else {
                    checkout.setStepError(null);
                    checkout.setStep((prev) => (prev === 3 ? 2 : 1));
                  }
                }}
              >
                <ArrowLeft size={18} aria-hidden="true" />
                {step === 1 ? 'Cancelar' : 'Voltar Etapa'}
              </ActionButton>

              {step === 1 && (
                <ActionButton intent="confirm" onClick={checkout.handleAdvanceFromStep1}>
                  Avançar para Dados
                  <ArrowRight size={18} aria-hidden="true" />
                </ActionButton>
              )}

              {step === 2 && (
                <ActionButton intent="confirm" onClick={checkout.handleAdvanceFromStep2}>
                  Avançar para Pagamento
                  <ArrowRight size={18} aria-hidden="true" />
                </ActionButton>
              )}

              {step === 3 && (
                <ActionButton
                  intent="confirm"
                  disabled={checkout.isSubmitting}
                  onClick={checkout.handleCreateCharge}
                >
                  {checkout.isSubmitting
                    ? 'Gerando pagamento seguro...'
                    : checkout.paymentMethod === 'PIX'
                      ? 'Gerar Pix'
                      : 'Gerar Pagamento'}
                </ActionButton>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
