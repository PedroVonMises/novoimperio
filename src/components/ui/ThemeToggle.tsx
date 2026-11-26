import { useId } from 'react';
import { m, useReducedMotion } from 'motion/react';
import { useTheme } from '../../hooks/useThemeMode';

interface ThemeToggleProps {
  /** Senior mode disables the eclipse morph (instant swap). */
  seniorMode?: boolean;
  /** Optional wrapper from App that keeps theme and senior light mutually exclusive. */
  onToggle?: () => void;
}

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315] as const;
const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;

/**
 * Minimal eclipse morph: a masked disc carves a black crescent in light mode,
 * then the cut-out slides away and eight rays expand into the sun in dark mode.
 */
export function ThemeToggle({ seniorMode = false, onToggle }: ThemeToggleProps) {
  const { isDark, toggleTheme } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const reduceMotion = Boolean(prefersReducedMotion) || seniorMode;
  const maskId = `ni-theme-mask-${useId().replace(/:/g, '')}`;
  const duration = reduceMotion ? 0 : 0.42;
  const label = isDark ? 'Ativar modo claro' : 'Ativar modo escuro';

  return (
    <button
      type="button"
      className="theme-toggle-btn"
      aria-pressed={isDark}
      aria-label={label}
      title={label}
      data-reduced-motion={reduceMotion ? 'true' : 'false'}
      onClick={onToggle ?? toggleTheme}
    >
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <mask id={maskId}>
            <rect width="24" height="24" fill="#fff" />
            <m.circle
              cx="18.5"
              cy="5.5"
              r="7"
              fill="#000"
              initial={false}
              animate={{ x: isDark ? 14 : 0, y: isDark ? 7 : 0 }}
              transition={{ duration, ease: EASE_EDITORIAL }}
            />
          </mask>
        </defs>

        <m.g
          mask={`url(#${maskId})`}
          initial={false}
          animate={{ rotate: isDark ? 0 : -12, scale: isDark ? 0.66 : 0.96 }}
          transition={{ duration, ease: EASE_EDITORIAL }}
          style={{ transformOrigin: '12px 12px' }}
        >
          <circle cx="12" cy="12" r="7.5" fill="currentColor" />
        </m.g>

        {RAY_ANGLES.map((angle) => {
          const radians = (angle * Math.PI) / 180;
          const cos = Math.cos(radians);
          const sin = Math.sin(radians);
          return (
            <m.line
              key={angle}
              x1={12 + cos * 7.6}
              y1={12 + sin * 7.6}
              x2={12 + cos * 10.6}
              y2={12 + sin * 10.6}
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              initial={false}
              animate={{ scale: isDark ? 1 : 0, opacity: isDark ? 1 : 0 }}
              transition={{ duration, ease: EASE_EDITORIAL }}
              style={{ transformOrigin: '12px 12px' }}
            />
          );
        })}
      </svg>
    </button>
  );
}
