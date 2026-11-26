import { useState, type ReactNode } from 'react';
import { Pause, Play } from 'lucide-react';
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

interface MarqueeSequenceProps {
  duplicate?: boolean;
}

function MarqueeSequence({ duplicate = false }: MarqueeSequenceProps) {
  return (
    <ul className="festive-marquee__group" aria-hidden={duplicate || undefined}>
      {MARQUEE_PHRASES.map((phrase) => (
        <li key={phrase} className="festive-marquee__item">
          <span>{phrase}</span>
          <span className="festive-marquee__star" aria-hidden="true">
            ✦
          </span>
        </li>
      ))}
    </ul>
  );
}

export function FestiveMarquee() {
  const [paused, setPaused] = useState(false);

  return (
    <div
      role="region"
      data-polarity="dark"
      data-paused={paused ? 'true' : 'false'}
      className="festive-marquee"
      aria-label="Destaques dos 70 anos da Novo Império"
    >
      <div className="festive-marquee__viewport">
        <div className="festive-marquee__track">
          <MarqueeSequence key="primary" />
          <MarqueeSequence key="dup-1" duplicate />
          <MarqueeSequence key="dup-2" duplicate />
          <MarqueeSequence key="dup-3" duplicate />
        </div>
      </div>
      <button
        type="button"
        className="festive-marquee__pause"
        aria-pressed={paused}
        aria-label={paused ? 'Retomar movimento da faixa' : 'Pausar movimento da faixa'}
        onClick={() => setPaused((prev) => !prev)}
      >
        {paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
      </button>
    </div>
  );
}
