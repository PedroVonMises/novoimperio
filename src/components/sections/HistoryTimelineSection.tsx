import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useReducedMotion } from 'motion/react';
import { SectionShell } from '../ui/SectionShell';
import { ScrollReveal } from '../ui/MotionPrimitives';
import { PavilionStar } from '../ui/PavilionStar';
import { CHAMPIONSHIPS, SCHOOL_IDENTITY } from '../../data/heritage';
import '../../styles/history-stars.css';

export function HistoryTimelineSection() {
  const [activeYear, setActiveYear] = useState<number>(2022);
  const [listRef] = useAutoAnimate<HTMLDivElement>({ duration: 220 });
  const shouldReduceMotion = useReducedMotion();

  const activeChampionship =
    CHAMPIONSHIPS.find((item) => item.year === activeYear) ?? CHAMPIONSHIPS[CHAMPIONSHIPS.length - 1];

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

      <ScrollReveal delay={0.04}>
        <div className="history-constellation-wrap">
          <div className="history-constellation__caption">
            <span className="t-eyebrow t-eyebrow--accent">CONSTELAÇÃO DO PAVILHÃO · 01–07</span>
            <span className="history-constellation__summary" aria-live="polite">
              Estrela {activeChampionship.order} · {activeChampionship.year} — “
              {activeChampionship.enredo}”
            </span>
          </div>

          <div
            className="history-constellation"
            role="group"
            aria-label="Constelação interativa das sete estrelas do Grupo Especial"
          >
            {CHAMPIONSHIPS.map((item, idx) => {
              const isActive = activeYear === item.year;
              return (
                <button
                  key={item.year}
                  type="button"
                  className="history-constellation__btn"
                  aria-pressed={isActive}
                  aria-label={`Estrela ${item.order} de 07: ${item.year}, ${item.enredo}`}
                  onClick={() => setActiveYear(item.year)}
                >
                  <PavilionStar active={isActive} size={24} delay={idx * 0.045} />
                  <span className="history-constellation__year">{item.year}</span>
                  <span className="history-constellation__idx" aria-hidden="true">
                    {item.order}
                  </span>
                </button>
              );
            })}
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
          {CHAMPIONSHIPS.map((item, idx) => {
            const isActive = activeYear === item.year;
            return (
              <button
                key={item.year}
                type="button"
                className={`history-row history-row--indexed ${isActive ? 'history-row--active' : ''}`.trim()}
                aria-expanded={isActive}
                onClick={() => setActiveYear(item.year)}
              >
                <span className="history-row__anchor">
                  <span
                    className={`history-row__order ${isActive ? 'history-row__order--active' : ''}`.trim()}
                    aria-hidden="true"
                  >
                    {item.order}
                  </span>
                  <span
                    className={`history-row__star ${isActive ? 'history-row__star--active' : ''}`.trim()}
                  >
                    <PavilionStar active={isActive} size={24} delay={idx * 0.04} />
                    <span className="sr-only">Estrela {item.order}</span>
                  </span>
                </span>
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
                    transition: shouldReduceMotion ? 'none' : 'transform 160ms ease',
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
