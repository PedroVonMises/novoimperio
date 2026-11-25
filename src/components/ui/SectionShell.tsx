import type { ReactNode } from 'react';

interface SectionShellProps {
  id: string;
  polarity: 'dark' | 'light';
  ariaLabelledBy?: string;
  className?: string;
  children: ReactNode;
}

export function SectionShell({
  id,
  polarity,
  ariaLabelledBy,
  className = '',
  children,
}: SectionShellProps) {
  return (
    <section
      id={id}
      data-polarity={polarity}
      aria-labelledby={ariaLabelledBy}
      className={`band band--${polarity} ${className}`.trim()}
    >
      <div className="wrap">{children}</div>
    </section>
  );
}
