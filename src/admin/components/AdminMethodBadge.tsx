import { CreditCard } from 'lucide-react';
import { PixIcon } from '../../components/ui/PaymentMethodsIcons';
import { METHOD_LABEL } from '../format';
import type { AdminPaymentMethod } from '../types';

export function AdminMethodBadge({ method }: { method: AdminPaymentMethod }) {
  return (
    <span className="admin-method-badge">
      {method === 'PIX' ? (
        <PixIcon size={15} />
      ) : (
        <CreditCard size={15} strokeWidth={1.85} aria-hidden="true" />
      )}
      <span>{METHOD_LABEL[method]}</span>
    </span>
  );
}
