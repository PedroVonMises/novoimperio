import { Check, Tag, X } from 'lucide-react';
import { ActionButton } from '../../ui/ActionButton';
import { formatBrl } from '../../../data/alas';

export interface CouponFeedback {
  type: 'success' | 'error';
  message: string;
}

interface CheckoutCouponFieldProps {
  idPrefix: string;
  couponInput: string;
  appliedCouponCode?: string;
  discountAmount: number;
  couponFeedback: CouponFeedback | null;
  onChangeInput: (value: string) => void;
  onApply: () => void;
  onRemove: () => void;
}

export function CheckoutCouponField({
  idPrefix,
  couponInput,
  appliedCouponCode,
  discountAmount,
  couponFeedback,
  onChangeInput,
  onApply,
  onRemove,
}: CheckoutCouponFieldProps) {
  const inputId = `${idPrefix}-coupon-input`;
  const feedbackId = `${idPrefix}-coupon-feedback`;
  const hasAppliedCoupon = Boolean(appliedCouponCode && discountAmount > 0);

  return (
    <div className="coupon-box">
      <label htmlFor={inputId} className="ni-label coupon-box__label">
        <Tag size={16} aria-hidden="true" />
        <span>Cupom de desconto (opcional)</span>
      </label>

      {hasAppliedCoupon ? (
        <div className="coupon-applied-box" role="status" aria-live="polite">
          <span className="coupon-applied-box__info">
            <Check size={18} aria-hidden="true" />
            <span>
              Cupom <strong className="coupon-applied-box__code">{appliedCouponCode}</strong>{' '}
              aplicado (-{formatBrl(discountAmount)})
            </span>
          </span>
          <ActionButton
            intent="cancel"
            size="sm"
            aria-label="Remover cupom de desconto"
            onClick={onRemove}
          >
            <X size={16} aria-hidden="true" />
            <span>Remover</span>
          </ActionButton>
        </div>
      ) : (
        <>
          <div className="coupon-input-row">
            <input
              id={inputId}
              type="text"
              className="ni-input coupon-input-row__input"
              placeholder="Digite o código do cupom"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={couponInput}
              aria-invalid={couponFeedback?.type === 'error' ? true : undefined}
              aria-describedby={couponFeedback?.type === 'error' ? feedbackId : undefined}
              onChange={(e) => onChangeInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onApply();
                }
              }}
            />
            <ActionButton intent="confirm" className="coupon-input-row__btn" onClick={onApply}>
              Aplicar
            </ActionButton>
          </div>

          {couponFeedback?.type === 'error' && (
            <p id={feedbackId} className="ni-error" role="alert">
              {couponFeedback.message}
            </p>
          )}
        </>
      )}
    </div>
  );
}
