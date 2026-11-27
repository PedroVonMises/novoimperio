import { Barcode, CreditCard } from 'lucide-react';
import { siPix } from 'simple-icons';

interface PixIconProps {
  size?: number;
  className?: string;
}

export function PixIcon({ size = 18, className = '' }: PixIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d={siPix.path} />
    </svg>
  );
}

export function PaymentMethodsIcons() {
  return (
    <div
      className="payment-icons"
      role="list"
      aria-label="Formas de pagamento aceitas: Pix, Cartão e Boleto"
    >
      <span className="payment-icons__item" role="listitem" title="Pix">
        <PixIcon size={18} />
        <span className="sr-only">Pix</span>
      </span>
      <span className="payment-icons__item" role="listitem" title="Cartão de Crédito">
        <CreditCard size={18} strokeWidth={1.75} aria-hidden="true" />
        <span className="sr-only">Cartão de Crédito</span>
      </span>
      <span className="payment-icons__item" role="listitem" title="Boleto Bancário">
        <Barcode size={18} strokeWidth={1.75} aria-hidden="true" />
        <span className="sr-only">Boleto Bancário</span>
      </span>
    </div>
  );
}
