import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { SectionShell } from '../ui/SectionShell';
import { CHAMPIONSHIPS, SCHOOL_IDENTITY } from '../../data/heritage';

export function HistoryTimelineSection() {
  const [activeYear, setActiveYear] = useState<number>(2022);

  return (
    <SectionShell id="historia" polarity="dark" ariaLabelledBy="historia-heading">
      <div className="history-header">
        <div>
          <p className="t-eyebrow t-eyebrow--accent">
            MEMÓRIA IMPERIANA · {SCHOOL_IDENTITY.foundedYear}–2027
          </p>
          <p className="t-stat" style={{ marginTop: '8px' }}>
            1956 — 2027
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

      <div className="history-list" role="region" aria-label="Linha do tempo dos sete títulos do Grupo Especial">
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
              <span className="t-eyebrow t-eyebrow--accent">{item.order}</span>
              <span className="history-row__year">{item.year}</span>
              <span className="history-row__title">
                <span>“{item.enredo}”</span>
                {item.modernEra && (
                  <span
                    className="history-row__modern-dot"
                    title="Título mais recente no Grupo Especial (2022)"
                    aria-hidden="true"
                  />
                )}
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
    </SectionShell>
  );
}
