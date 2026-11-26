import { m, useReducedMotion } from 'motion/react';

interface PavilionStarProps {
  active?: boolean;
  size?: number;
  delay?: number;
  className?: string;
}

/**
 * 5-pointed heraldic star path centered in a 32x32 viewBox,
 * inspired by the championship stars of the Novo Império pavilion.
 */
const PAVILION_STAR_PATH =
  'M16 3.3 L19.17 12.13 L28.55 12.42 L21.14 18.17 L23.76 27.18 L16 21.9 L8.24 27.18 L10.86 18.17 L3.45 12.42 L12.83 12.13 Z';

const EASE_EDITORIAL: [number, number, number, number] = [0.22, 1, 0.36, 1];

export function PavilionStar({
  active = false,
  size = 24,
  delay = 0,
  className = '',
}: PavilionStarProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <span
      className={`pavilion-star ${active ? 'pavilion-star--active' : ''} ${className}`.trim()}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <m.span
        className="pavilion-star__halo"
        initial={false}
        animate={
          shouldReduceMotion
            ? { opacity: active ? 0.34 : 0, scale: 1 }
            : active
              ? { opacity: [0.16, 0.5, 0.32], scale: [0.85, 1.32, 1.1] }
              : { opacity: 0.08, scale: 0.8 }
        }
        transition={
          shouldReduceMotion
            ? { duration: 0 }
            : { duration: 0.6, ease: EASE_EDITORIAL }
        }
      />

      <m.svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        className="pavilion-star__svg"
        initial={shouldReduceMotion ? false : { rotate: 0, scale: 1 }}
        animate={
          shouldReduceMotion
            ? { rotate: 0, scale: 1 }
            : { rotate: active ? 360 : 0, scale: active ? 1.15 : 1 }
        }
        transition={
          shouldReduceMotion
            ? { duration: 0 }
            : { duration: 0.65, ease: EASE_EDITORIAL }
        }
      >
        <m.path
          d={PAVILION_STAR_PATH}
          className="pavilion-star__fill"
          initial={false}
          animate={{ opacity: active ? 0.96 : 0.22 }}
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : { duration: 0.32, ease: EASE_EDITORIAL }
          }
        />

        <m.path
          d={PAVILION_STAR_PATH}
          className="pavilion-star__stroke"
          strokeWidth={1.75}
          strokeLinejoin="round"
          strokeLinecap="round"
          initial={shouldReduceMotion ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.25 }}
          whileInView={{ pathLength: 1, opacity: 1 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={
            shouldReduceMotion
              ? { duration: 0 }
              : { duration: 0.72, delay, ease: EASE_EDITORIAL }
          }
        />
      </m.svg>
    </span>
  );
}
