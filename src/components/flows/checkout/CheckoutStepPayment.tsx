import { Banknote, CreditCard } from 'lucide-react';
import { PixIcon } from '../../ui/PaymentMethodsIcons';
import { formatBrl } from '../../../data/alas';
import '../../../styles/alas-social.css';
import { ENREDO_2027 } from '../../../data/heritage';
import { PLACEHOLDER_WHATSAPP } from '../../../data/placeholders';
import type { PaymentMethod } from '../../../hooks/useCostumeCheckout';
import type { VoucherCostumeItem } from '../WithdrawalVoucher';
import { CheckoutCouponField, type CouponFeedback } from './CheckoutCouponField';

interface CheckoutStepPaymentProps {
  resolvedItems: readonly VoucherCostumeItem[];
  totalQuantity: number;
  subtotalAmount: number;
  discountAmount: number;
  totalAmount: number;
  couponInput: string;
  appliedCouponCode?: string;
  couponFeedback: CouponFeedback | null;
  buyerName: string;
  paymentMethod: PaymentMethod;
  installments: number;
  stepError: string | null;
  onSelectPaymentMethod: (method: PaymentMethod) => void;
  onSelectInstallments: (installments: number) => void;
  onChangeCouponInput: (value: string) => void;
  onApplyCoupon: () => void;
  onRemoveCoupon: () => void;
}

export function CheckoutStepPayment({
  resolvedItems,
  totalQuantity,
  subtotalAmount,
  discountAmount,
  totalAmount,
  couponInput,
  appliedCouponCode,
  couponFeedback,
  buyerName,
  paymentMethod,
  installments,
  stepError,
  onSelectPaymentMethod,
  onSelectInstallments,
  onChangeCouponInput,
  onApplyCoupon,
  onRemoveCoupon,
}: CheckoutStepPaymentProps) {
  return (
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
        {discountAmount > 0 && appliedCouponCode && (
          <div className="cart-summary-list">
            <div className="cart-summary-list__row">
              <span>Subtotal</span>
              <span>{formatBrl(subtotalAmount)}</span>
            </div>
            <div className="cart-summary-list__row cart-summary-list__discount">
              <span>Cupom {appliedCouponCode}</span>
              <strong>- {formatBrl(discountAmount)}</strong>
            </div>
          </div>
        )}
        <p style={{ fontWeight: 800, marginTop: '4px' }}>
          Total ({totalQuantity} {totalQuantity === 1 ? 'fantasia' : 'fantasias'}):{' '}
          {formatBrl(totalAmount)}
        </p>
        <p className="muted" style={{ fontSize: '0.875rem' }}>
          Responsável: {buyerName} · Desfile em {ENREDO_2027.paradeDate}
        </p>
      </div>

      <CheckoutCouponField
        idPrefix="payment"
        couponInput={couponInput}
        appliedCouponCode={appliedCouponCode}
        discountAmount={discountAmount}
        couponFeedback={couponFeedback}
        onChangeInput={onChangeCouponInput}
        onApply={onApplyCoupon}
        onRemove={onRemoveCoupon}
      />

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
          onClick={() => onSelectPaymentMethod('PIX')}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
            <PixIcon size={20} className="payment-method-icon" />
            Pix: Aprovação na hora (Recomendado)
          </span>
          <span className="muted" style={{ fontSize: '0.875rem' }}>
            Pague pelo app do seu banco com QR Code ou Copia e Cola. Mesmo preço, sem juros e
            menor taxa para a escola.
          </span>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={paymentMethod === 'CREDIT_CARD'}
          className={`payment-method-card ${paymentMethod === 'CREDIT_CARD' ? 'payment-method-card--active' : ''}`}
          onClick={() => onSelectPaymentMethod('CREDIT_CARD')}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
            <CreditCard size={20} className="payment-method-icon" aria-hidden="true" />
            Cartão de Crédito/Débito (1× a 3×)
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
              onChange={(e) => onSelectInstallments(Number(e.target.value))}
            >
              <option value={1}>1× de {formatBrl(totalAmount)} (Crédito ou Débito à vista)</option>
              <option value={2}>2× de {formatBrl(totalAmount / 2)}</option>
              <option value={3}>3× de {formatBrl(totalAmount / 3)}</option>
            </select>
          </div>
        )}

        <button
          type="button"
          role="radio"
          aria-checked={paymentMethod === 'CASH'}
          className={`payment-method-card ${paymentMethod === 'CASH' ? 'payment-method-card--active' : ''}`}
          onClick={() => onSelectPaymentMethod('CASH')}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
            <Banknote size={20} className="payment-method-icon" aria-hidden="true" />
            Dinheiro (na retirada na quadra)
          </span>
          <span className="muted" style={{ fontSize: '0.875rem' }}>
            Reserve sua fantasia com seu nome e CPF e comprometa-se a pagar em dinheiro
            diretamente na retirada na quadra da escola.
          </span>
        </button>
      </div>

      {stepError && (
        <p className="ni-error" role="alert">
          {stepError}
        </p>
      )}
    </div>
  );
}
