import { CreditCard } from 'lucide-react';
import { PixIcon } from '../../components/ui/PaymentMethodsIcons';
import { formatPaymentMethod } from '../format';
import type { AdminPaymentMethod } from '../types';

interface AdminMethodBadgeProps {
  method: AdminPaymentMethod;
  installments?: number;
}

export function AdminMethodBadge({ method, installments }: AdminMethodBadgeProps) {
  return (
    <span className="admin-method-badge">
      {method === 'PIX' ? (
        <PixIcon size={15} />
      ) : (
        <CreditCard size={15} strokeWidth={1.85} aria-hidden="true" />
      )}
      <span>{formatPaymentMethod(method, installments)}</span>
    </span>
  );
}
