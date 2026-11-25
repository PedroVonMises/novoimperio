import { Maximize2 } from 'lucide-react';
import { SectionShell } from '../ui/SectionShell';
import { ActionButton } from '../ui/ActionButton';
import { ScrollReveal } from '../ui/MotionPrimitives';
import { SambaAudioPlayer } from '../ui/SambaAudioPlayer';
import { ENREDO_2027 } from '../../data/heritage';

export interface GalleryInspectItem {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  image: string;
  documentaryImage?: string;
  description: string;
  detailNote: string;
  alaId?: string;
}

interface Enredo2027SectionProps {
  onInspectArtwork: (item: GalleryInspectItem) => void;
  onOpenRegistration: () => void;
}

export function Enredo2027Section({
  onInspectArtwork,
  onOpenRegistration,
}: Enredo2027SectionProps) {
  const keyArtItem: GalleryInspectItem = {
    id: 'enredo-keyart-2027',
    code: 'ARTE OFICIAL · 2027',
    title: ENREDO_2027.title,
    subtitle: `Carnavalesco ${ENREDO_2027.carnavalesco} · 70 Anos de Novo Império`,
    image: '/assets/official/enredo-2027-keyart.webp',
    description: ENREDO_2027.fullSynopsis,
    detailNote: `${ENREDO_2027.paradeSlot} · ${ENREDO_2027.paradeDate} · ${ENREDO_2027.venue}.`,
  };

  return (
    <SectionShell id="enredo-2027" polarity="light" ariaLabelledBy="enredo-heading">
      <div className="enredo-grid">
        <ScrollReveal className="enredo-plate">
          <div className="media-frame media-frame--zoom enredo-plate__frame">
            <img
              src="/assets/official/enredo-2027-keyart.webp"
              srcSet="/assets/official/enredo-2027-keyart-sm.webp 580w, /assets/official/enredo-2027-keyart.webp 860w"
              sizes="(max-width: 1023px) 92vw, 42vw"
              alt="Arte oficial do enredo Carnaval 2027 O Império da Arte Desce o Morro da A.C.S.E.G.R.E.S. Novo Império"
              width={860}
              height={1075}
              loading="lazy"
              decoding="async"
            />
          </div>
          <ActionButton
            intent="proceed"
            size="sm"
            onClick={() => onInspectArtwork(keyArtItem)}
          >
            <Maximize2 size={16} aria-hidden="true" />
            Ampliar Arte Oficial 2027
          </ActionButton>
        </ScrollReveal>

        <ScrollReveal delay={0.08} className="enredo-body">
          <div className="enredo-body__header">
            <h2 id="enredo-heading" className="t-h2">
              A arte que nasce nos becos e coroa a avenida.
            </h2>
            <p className="t-lead muted">{ENREDO_2027.leadSynopsis}</p>
            <p>{ENREDO_2027.fullSynopsis}</p>
          </div>

          <dl className="enredo-meta-row">
            <div>
              <dt className="t-eyebrow muted">CARNAVALESCO</dt>
              <dd className="t-h3" style={{ marginTop: '4px' }}>
                {ENREDO_2027.carnavalesco}
              </dd>
            </div>
            <div>
              <dt className="t-eyebrow muted">ORDEM DE DESFILE</dt>
              <dd className="t-h3" style={{ marginTop: '4px' }}>
                {ENREDO_2027.paradeDate}
              </dd>
              <p className="muted" style={{ fontSize: '0.875rem', marginTop: '2px' }}>
                {ENREDO_2027.paradeSlot} · {ENREDO_2027.venue}
              </p>
            </div>
          </dl>

          <div className="samba-block">
            <p className="t-eyebrow t-eyebrow--accent">SAMBA-ENREDO OFICIAL 2027</p>
            <blockquote className="samba-block__quote">
              “{ENREDO_2027.signatureRefrain}”
            </blockquote>
            <p className="muted" style={{ fontSize: '0.9375rem' }}>
              <strong style={{ color: 'var(--ni-obsidian)' }}>Intérprete Oficial:</strong>{' '}
              {ENREDO_2027.interpreter} ·{' '}
              <strong style={{ color: 'var(--ni-obsidian)' }}>Compositores:</strong>{' '}
              {ENREDO_2027.composers}.
            </p>
            <SambaAudioPlayer />
          </div>

          <div className="media-frame enredo-cinema-frame">
            <img
              src="/assets/cinema/enredo-escadaria-cinema.webp"
              srcSet="/assets/cinema/enredo-escadaria-cinema-sm.webp 640w, /assets/cinema/enredo-escadaria-cinema.webp 1200w"
              sizes="(max-width: 1023px) 92vw, 56vw"
              alt="Escadaria noturna de morro em Vitória pintada com mural artístico e névoa azul e rosa"
              width={1200}
              height={675}
              loading="lazy"
              decoding="async"
              style={{ objectPosition: '50% 45%' }}
            />
          </div>

          <div>
            <ActionButton intent="confirm" onClick={onOpenRegistration}>
              Comprar Fantasia 2027
            </ActionButton>
          </div>
        </ScrollReveal>
      </div>
    </SectionShell>
  );
}
