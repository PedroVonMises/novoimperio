import { type ReactNode } from 'react';
import {
  LazyMotion,
  MotionConfig,
  domAnimation,
  m,
  useReducedMotion,
  useScroll,
  useSpring,
} from 'motion/react';

export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}

interface ScrollRevealProps {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}

export function ScrollReveal({
  children,
  delay = 0,
  y = 22,
  className = '',
}: ScrollRevealProps) {
  const shouldReduceMotion = useReducedMotion();

  return (
    <m.div
      className={className || undefined}
      initial={shouldReduceMotion ? false : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.18 }}
      transition={{
        duration: 0.55,
        delay: shouldReduceMotion ? 0 : delay,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      {children}
    </m.div>
  );
}

export function FestiveScrollProgress() {
  const shouldReduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  });

  if (shouldReduceMotion) return null;

  return (
    <m.div
      className="festive-progress"
      style={{ scaleX }}
      aria-hidden="true"
    />
  );
}

const MARQUEE_PHRASES: readonly string[] = [
  'O IMPÉRIO DA ARTE DESCE O MORRO',
  '70 ANOS DE NOVO IMPÉRIO',
  '7× CAMPEÃ DO GRUPO ESPECIAL',
  'ORQUESTRA CAPIXABA DE PERCUSSÃO',
  'CARATOÍRA, VITÓRIA',
] as const;

const REVEILLON_MARQUEE_PHRASES: readonly string[] = [
  'PROMOÇÃO DE RÉVEILLON · 8 ALAS POR R$ 100',
  'ALAS 03 · 04 · 06 · 07 · 10 · 12 · 13 · 18',
  'ATÉ 31/12 ÀS 23H59 (BRT)',
  'O IMPÉRIO DA ARTE DESCE O MORRO',
  '70 ANOS DE NOVO IMPÉRIO',
] as const;

interface MarqueeSequenceProps {
  duplicate?: boolean;
  groupIndex: number;
  phrases: readonly string[];
}

function MarqueeSequence({ duplicate = false, groupIndex, phrases }: MarqueeSequenceProps) {
  return (
    <ul className="festive-marquee__group" aria-hidden={duplicate || undefined}>
      {phrases.map((phrase, idx) => {
        const accent =
          (groupIndex * phrases.length + idx) % 2 === 1 ? 'rose' : 'cerulean';
        return (
          <li key={phrase} className="festive-marquee__item">
            <span>{phrase}</span>
            <span
              className={`festive-marquee__star festive-marquee__star--${accent}`}
              aria-hidden="true"
            >
              ✦
            </span>
          </li>
        );
      })}
    </ul>
  );
}

interface FestiveMarqueeProps {
  reveillonActive?: boolean;
}

export function FestiveMarquee({ reveillonActive = false }: FestiveMarqueeProps) {
  const phrases = reveillonActive ? REVEILLON_MARQUEE_PHRASES : MARQUEE_PHRASES;
  return (
    <div
      role="region"
      className="festive-marquee"
      aria-label={
        reveillonActive
          ? 'Promoção de Réveillon e destaques dos 70 anos da Novo Império'
          : 'Destaques dos 70 anos da Novo Império'
      }
    >
      <div className="festive-marquee__viewport">
        <div className="festive-marquee__track">
          <MarqueeSequence key="primary" groupIndex={0} phrases={phrases} />
          <MarqueeSequence key="dup-1" groupIndex={1} phrases={phrases} duplicate />
          <MarqueeSequence key="dup-2" groupIndex={2} phrases={phrases} duplicate />
          <MarqueeSequence key="dup-3" groupIndex={3} phrases={phrases} duplicate />
        </div>
      </div>
    </div>
  );
}
