import { Barcode, CreditCard } from 'lucide-react';
import { PixIcon } from '../../ui/PaymentMethodsIcons';
import { formatBrl } from '../../../data/alas';
import '../../../styles/alas-social.css';
import { ENREDO_2027 } from '../../../data/heritage';
import { PLACEHOLDER_WHATSAPP } from '../../../data/placeholders';
import type { PaymentMethod } from '../../../hooks/useCostumeCheckout';
import type { VoucherCostumeItem } from '../WithdrawalVoucher';

interface CheckoutStepPaymentProps {
  resolvedItems: readonly VoucherCostumeItem[];
  totalQuantity: number;
  totalAmount: number;
  buyerName: string;
  paymentMethod: PaymentMethod;
  installments: number;
  stepError: string | null;
  onSelectPaymentMethod: (method: PaymentMethod) => void;
  onSelectInstallments: (installments: number) => void;
}

export function CheckoutStepPayment({
  resolvedItems,
  totalQuantity,
  totalAmount,
  buyerName,
  paymentMethod,
  installments,
  stepError,
  onSelectPaymentMethod,
  onSelectInstallments,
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
              onChange={(e) => onSelectInstallments(Number(e.target.value))}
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
          onClick={() => onSelectPaymentMethod('BOLETO')}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
            <Barcode size={20} className="payment-method-icon" aria-hidden="true" />
            Boleto Bancário
          </span>
          <span className="muted" style={{ fontSize: '0.875rem' }}>
            Pague no aplicativo do banco, agência ou casa lotérica. Vencimento em até 3 dias
            corridos (confira o vencimento no seu boleto).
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
