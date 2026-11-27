import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ActionIntent = 'confirm' | 'proceed' | 'cancel' | 'cancel-solid' | 'purchase';

interface ActionButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  intent: ActionIntent;
  size?: 'md' | 'sm' | 'icon';
  children: ReactNode;
}

export function ActionButton({
  intent,
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}: ActionButtonProps) {
  const sizeClass = size === 'sm' ? 'ni-btn--sm' : size === 'icon' ? 'ni-btn--icon' : '';
  return (
    <button
      type={type}
      className={`ni-btn ni-btn--${intent} ${sizeClass} ${className}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}
