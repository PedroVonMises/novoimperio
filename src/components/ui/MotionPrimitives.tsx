import type { ReactNode } from 'react';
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

const MARQUEE_PHRASES = [
  { text: 'O IMPÉRIO DA ARTE DESCE O MORRO', accent: 'cerulean' },
  { text: '70 ANOS DE NOVO IMPÉRIO', accent: 'rose' },
  { text: '7× CAMPEÃ DO GRUPO ESPECIAL', accent: 'cerulean' },
  { text: 'ORQUESTRA CAPIXABA DE PERCUSSÃO', accent: 'rose' },
  { text: 'CARATOÍRA, VITÓRIA', accent: 'cerulean' },
] as const;

function MarqueeSequence({ duplicate = false }: { duplicate?: boolean }) {
  return (
    <ul className="festive-marquee__group" aria-hidden={duplicate || undefined}>
      {MARQUEE_PHRASES.map((item) => (
        <li key={item.text} className="festive-marquee__item">
          <span>{item.text}</span>
          <span
            className={`festive-marquee__star festive-marquee__star--${item.accent}`}
            aria-hidden="true"
          >
            ✦
          </span>
        </li>
      ))}
    </ul>
  );
}

export function FestiveMarquee() {
  return (
    <div
      data-polarity="dark"
      className="festive-marquee"
      aria-label="Destaques dos 70 anos da Novo Império"
    >
      <div className="festive-marquee__track">
        <MarqueeSequence />
        <MarqueeSequence duplicate />
      </div>
    </div>
  );
}
