import type { ReactNode } from 'react';
import { useTheme } from '../../hooks/useThemeMode';

interface SectionShellProps {
  id: string;
  /** When omitted, the band follows the active theme (light by default). */
  polarity?: 'dark' | 'light';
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
  const { theme } = useTheme();
  const resolvedPolarity = polarity ?? theme;

  return (
    <section
      id={id}
      data-polarity={resolvedPolarity}
      aria-labelledby={ariaLabelledBy}
      className={`band band--${resolvedPolarity} ${className}`.trim()}
    >
      <div className="wrap">{children}</div>
    </section>
  );
}
