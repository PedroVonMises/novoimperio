import { m, useReducedMotion } from 'motion/react';

/**
 * 5-pointed heraldic star from the Novo Império pavilion (32x32 viewBox).
 */
const PAVILION_STAR_PATH =
  'M16 3.3 L19.17 12.13 L28.55 12.42 L21.14 18.17 L23.76 27.18 L16 21.9 L8.24 27.18 L10.86 18.17 L3.45 12.42 L12.83 12.13 Z';

const EASE_EDITORIAL: [number, number, number, number] = [0.22, 1, 0.36, 1];

const RADIAL_RAYS = Array.from({ length: 12 }, (_, idx) => {
  const angleDeg = idx * 30;
  const rad = (angleDeg * Math.PI) / 180;
  const isMajor = idx % 2 === 0;
  const rInner = isMajor ? 22 : 25;
  const rOuter = isMajor ? 34 : 30;
  return {
    idx,
    isMajor,
    x1: Number((40 + Math.cos(rad) * rInner).toFixed(2)),
    y1: Number((40 + Math.sin(rad) * rInner).toFixed(2)),
    x2: Number((40 + Math.cos(rad) * rOuter).toFixed(2)),
    y2: Number((40 + Math.sin(rad) * rOuter).toFixed(2)),
  };
});

interface ReveillonStarburstCrestProps {
  size?: number;
  className?: string;
}

/**
 * Architectural heraldic starburst combining Novo Império's 5-pointed pavilion star
 * with fine New Year fireworks rays in locked brand colors (#3196CE / #F3F2F7).
 */
export function ReveillonStarburstCrest({
  size = 56,
  className = '',
}: ReveillonStarburstCrestProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <span
      className={`reveillon-crest ${className}`.trim()}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <m.svg
        width={size}
        height={size}
        viewBox="0 0 80 80"
        fill="none"
        initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.88 }}
        whileInView={{ opacity: 1, scale: 1 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={
          shouldReduceMotion ? { duration: 0 } : { duration: 0.56, ease: EASE_EDITORIAL }
        }
      >
        <circle
          cx="40"
          cy="40"
          r="36"
          className="reveillon-crest__ring"
          strokeWidth="1"
          strokeDasharray="3 5"
        />

        {RADIAL_RAYS.map((ray) => (
          <m.line
            key={ray.idx}
            x1={ray.x1}
            y1={ray.y1}
            x2={ray.x2}
            y2={ray.y2}
            className={
              ray.isMajor ? 'reveillon-crest__ray reveillon-crest__ray--major' : 'reveillon-crest__ray'
            }
            strokeWidth={ray.isMajor ? 1.5 : 1}
            strokeLinecap="round"
            initial={shouldReduceMotion ? false : { pathLength: 0, opacity: 0 }}
            whileInView={{ pathLength: 1, opacity: 1 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={
              shouldReduceMotion
                ? { duration: 0 }
                : { duration: 0.52, delay: 0.08 + ray.idx * 0.02, ease: EASE_EDITORIAL }
            }
          />
        ))}

        <g transform="translate(24 24)">
          <m.path
            d={PAVILION_STAR_PATH}
            className="reveillon-crest__star-fill"
            initial={shouldReduceMotion ? false : { opacity: 0, scale: 0.7 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={
              shouldReduceMotion ? { duration: 0 } : { duration: 0.5, delay: 0.14, ease: EASE_EDITORIAL }
            }
          />
          <m.path
            d={PAVILION_STAR_PATH}
            className="reveillon-crest__star-stroke"
            strokeWidth="1.5"
            strokeLinejoin="round"
            initial={shouldReduceMotion ? false : { pathLength: 0 }}
            whileInView={{ pathLength: 1 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={
              shouldReduceMotion ? { duration: 0 } : { duration: 0.65, delay: 0.1, ease: EASE_EDITORIAL }
            }
          />
        </g>
      </m.svg>
    </span>
  );
}

/**
 * Subtle geometric fireworks burst layer for the dark Hero backdrop.
 * Uses only locked brand colors (#F3F2F7 alabaster and #3196CE cerulean),
 * stays below text scrims, and disables itself under reduced-motion or Senior Mode.
 */
export function ReveillonSkylineBurst() {
  const shouldReduceMotion = useReducedMotion();
  if (shouldReduceMotion) return null;

  return (
    <div className="reveillon-skyline" aria-hidden="true">
      <svg
        viewBox="0 0 1440 720"
        fill="none"
        preserveAspectRatio="xMidYMin slice"
        className="reveillon-skyline__svg"
      >
        {/* Burst 1 — upper right over the bay */}
        <g className="reveillon-skyline__cluster reveillon-skyline__cluster--a" transform="translate(1140 165)">
          <circle cx="0" cy="0" r="78" stroke="#3196CE" strokeOpacity="0.22" strokeWidth="1" strokeDasharray="2 8" />
          <circle cx="0" cy="0" r="46" stroke="#F3F2F7" strokeOpacity="0.24" strokeWidth="1" strokeDasharray="2 6" />
          {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            const len = deg % 60 === 0 ? 74 : 52;
            return (
              <line
                key={deg}
                x1={(Math.cos(rad) * 14).toFixed(1)}
                y1={(Math.sin(rad) * 14).toFixed(1)}
                x2={(Math.cos(rad) * len).toFixed(1)}
                y2={(Math.sin(rad) * len).toFixed(1)}
                stroke={deg % 60 === 0 ? '#F3F2F7' : '#3196CE'}
                strokeOpacity={deg % 60 === 0 ? '0.32' : '0.28'}
                strokeWidth="1.25"
                strokeLinecap="round"
              />
            );
          })}
          <g transform="translate(-10 -10) scale(0.62)">
            <path d={PAVILION_STAR_PATH} fill="#F3F2F7" fillOpacity="0.34" />
          </g>
        </g>

        {/* Burst 2 — high center-right */}
        <g className="reveillon-skyline__cluster reveillon-skyline__cluster--b" transform="translate(910 98)">
          <circle cx="0" cy="0" r="44" stroke="#F3F2F7" strokeOpacity="0.18" strokeWidth="1" strokeDasharray="1.5 6" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <line
                key={deg}
                x1={(Math.cos(rad) * 10).toFixed(1)}
                y1={(Math.sin(rad) * 10).toFixed(1)}
                x2={(Math.cos(rad) * 42).toFixed(1)}
                y2={(Math.sin(rad) * 42).toFixed(1)}
                stroke="#3196CE"
                strokeOpacity="0.28"
                strokeWidth="1.15"
                strokeLinecap="round"
              />
            );
          })}
          <g transform="translate(-7 -7) scale(0.44)">
            <path d={PAVILION_STAR_PATH} fill="#3196CE" fillOpacity="0.45" />
          </g>
        </g>

        {/* Burst 3 — subtle right lower accent */}
        <g className="reveillon-skyline__cluster reveillon-skyline__cluster--c" transform="translate(1285 330)">
          {[0, 60, 120, 180, 240, 300].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <line
                key={deg}
                x1={(Math.cos(rad) * 8).toFixed(1)}
                y1={(Math.sin(rad) * 8).toFixed(1)}
                x2={(Math.cos(rad) * 30).toFixed(1)}
                y2={(Math.sin(rad) * 30).toFixed(1)}
                stroke="#F3F2F7"
                strokeOpacity="0.22"
                strokeWidth="1"
                strokeLinecap="round"
              />
            );
          })}
          <g transform="translate(-6 -6) scale(0.38)">
            <path d={PAVILION_STAR_PATH} fill="#F3F2F7" fillOpacity="0.3" />
          </g>
        </g>
      </svg>
    </div>
  );
}

interface ReveillonPriceTicketProps {
  label?: string;
}

/**
 * Clean editorial badge marking the 7 Réveillon promotional alas (50% OFF).
 */
export function ReveillonPriceTicket({ label = 'RÉVEILLON · 50% OFF' }: ReveillonPriceTicketProps) {
  return (
    <span className="reveillon-ticket">
      <svg
        width="12"
        height="12"
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="reveillon-ticket__star"
      >
        <path d={PAVILION_STAR_PATH} fill="currentColor" />
      </svg>
      <span>{label}</span>
    </span>
  );
}
