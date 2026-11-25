import { useState } from 'react';
import { ChevronDown, Star } from 'lucide-react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { m, useReducedMotion } from 'motion/react';
import { SectionShell } from '../ui/SectionShell';
import { ScrollReveal } from '../ui/MotionPrimitives';
import { CHAMPIONSHIPS, SCHOOL_IDENTITY } from '../../data/heritage';

export function HistoryTimelineSection() {
  const [activeYear, setActiveYear] = useState<number>(2022);
  const [listRef] = useAutoAnimate<HTMLDivElement>({ duration: 220 });
  const shouldReduceMotion = useReducedMotion();

  return (
    <SectionShell id="historia" polarity="dark" ariaLabelledBy="historia-heading">
      <ScrollReveal>
        <div className="history-header">
          <div>
            <p className="t-eyebrow t-eyebrow--accent">
              MEMÓRIA IMPERIANA · {SCHOOL_IDENTITY.foundedYear}-2027
            </p>
            <p className="t-stat" style={{ marginTop: '8px' }}>
              1956 - 2027
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <h2 id="historia-heading" className="t-h2">
              Sete Estrelas no Grupo Especial
            </h2>
            <p className="t-lead muted">
              Nascida em {SCHOOL_IDENTITY.foundedDate} como {SCHOOL_IDENTITY.originName} e
              enraizada em Caratoíra, a Novo Império celebra sete décadas de protagonismo no Carnaval
              de Vitória.
            </p>
          </div>
        </div>
      </ScrollReveal>

      <ScrollReveal delay={0.08}>
        <div
          ref={listRef}
          className="history-list"
          role="region"
          aria-label="Linha do tempo dos sete títulos do Grupo Especial"
        >
          {CHAMPIONSHIPS.map((item) => {
            const isActive = activeYear === item.year;
            return (
              <button
                key={item.year}
                type="button"
                className={`history-row ${isActive ? 'history-row--active' : ''}`.trim()}
                aria-expanded={isActive}
                onClick={() => setActiveYear(item.year)}
              >
                <m.span
                  className={`history-row__star ${isActive ? 'history-row__star--active' : ''}`.trim()}
                  animate={
                    shouldReduceMotion
                      ? { rotate: 0, scale: 1 }
                      : { rotate: isActive ? 360 : 0, scale: isActive ? 1.15 : 1 }
                  }
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                >
                  <Star size={22} fill="currentColor" strokeWidth={1.75} aria-hidden="true" />
                  <span className="sr-only">Estrela {item.order}</span>
                </m.span>
                <span className="history-row__year">{item.year}</span>
                <span className="history-row__title">
                  <span>“{item.enredo}”</span>
                  {item.modernEra && <span className="history-row__badge">ATUAL</span>}
                </span>
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className="history-row__chevron"
                  style={{
                    color: isActive ? 'var(--ni-cerulean)' : 'var(--ni-obsidian-muted)',
                    transform: isActive ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 160ms ease',
                  }}
                />
                {isActive && <span className="history-row__detail">{item.milestone}</span>}
              </button>
            );
          })}
        </div>
      </ScrollReveal>
    </SectionShell>
  );
}
