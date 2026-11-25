import { Music, Trophy, Users } from 'lucide-react';
import { SectionShell } from '../ui/SectionShell';
import { ActionButton } from '../ui/ActionButton';
import { ScrollReveal } from '../ui/MotionPrimitives';
import { OCP_HIGHLIGHTS, SCHOOL_IDENTITY } from '../../data/heritage';

interface OrquestraSectionProps {
  onOpenRsvp: () => void;
}

const OCP_ICON_MAP = {
  '01': Music,
  '02': Trophy,
  '03': Users,
} as const;

export function OrquestraSection({ onOpenRsvp }: OrquestraSectionProps) {
  return (
    <SectionShell id="bateria" polarity="light" ariaLabelledBy="ocp-heading">
      <ScrollReveal>
        <div className="section-head">
          <div className="section-head__copy">
            <h2 id="ocp-heading" className="t-h2">
              {SCHOOL_IDENTITY.bateriaName}
            </h2>
            <p className="t-lead muted">
              O coração rítmico da Família Imperiana. Da quadra em Caratoíra ao recuo do Sambão do
              Povo, cada convenção carrega o peso de sete estrelas no Grupo Especial.
            </p>
          </div>

          <ActionButton intent="confirm" onClick={onOpenRsvp}>
            Acompanhar Ensaio da Bateria
          </ActionButton>
        </div>
      </ScrollReveal>

      <ScrollReveal delay={0.08}>
        <div className="media-frame ocp-hero-frame">
          <img
            src="/assets/cinema/orquestra-bateria-ocp.webp"
            srcSet="/assets/cinema/orquestra-bateria-ocp-sm.webp 640w, /assets/cinema/orquestra-bateria-ocp.webp 1280w"
            sizes="(max-width: 599px) 92vw, 94vw"
            alt="Ritmistas da Orquestra Capixaba de Percussão da Novo Império em ensaio noturno tocando surdos azuis e brancos"
            width={1280}
            height={720}
            loading="lazy"
            decoding="async"
            style={{ objectPosition: '50% 35%' }}
          />
        </div>
      </ScrollReveal>

      <ScrollReveal delay={0.12}>
        <div className="ocp-split">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <h3 className="t-h3">Precisão de orquestra, alma de morro.</h3>
            <p className="muted">
              Sob o pavilhão azul e branco que exibe com orgulho as estrelas douradas da dinastia
              imperiana, a Orquestra Capixaba de Percussão forma gerações de ritmistas na região de
              Santo Antônio e Caratoíra, unindo disciplina técnica e vibração comunitária.
            </p>
          </div>

          <div className="ocp-ledger">
            {OCP_HIGHLIGHTS.map((item) => {
              const IconComponent = OCP_ICON_MAP[item.index as keyof typeof OCP_ICON_MAP] ?? Music;
              return (
                <div key={item.index} className="ocp-ledger__row">
                  <span className="ocp-ledger__icon" aria-hidden="true">
                    <IconComponent size={22} strokeWidth={1.85} />
                  </span>
                  <div>
                    <p className="t-eyebrow muted">{item.label}</p>
                    <p className="t-h3" style={{ fontSize: '1.25rem', marginTop: '4px' }}>
                      {item.value}
                    </p>
                    <p className="muted" style={{ fontSize: '0.9375rem', marginTop: '4px' }}>
                      {item.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </ScrollReveal>
    </SectionShell>
  );
}
