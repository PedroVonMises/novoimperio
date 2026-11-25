import { Calendar, MapPin } from 'lucide-react';
import { SectionShell } from '../ui/SectionShell';
import { ActionButton } from '../ui/ActionButton';
import { SCHOOL_IDENTITY } from '../../data/heritage';
import { PLACEHOLDER_CONTACTS } from '../../data/placeholders';
import type { GalleryInspectItem } from './Enredo2027Section';

interface QuadraCommunitySectionProps {
  onOpenRsvp: () => void;
  onInspectPhoto: (item: GalleryInspectItem) => void;
}

const QUADRA_PHOTOS: readonly GalleryInspectItem[] = [
  {
    id: 'quadra-noite-caratoira',
    code: 'QUADRA · CARATOÍRA',
    title: 'Noite de Ensaio da Família Imperiana',
    subtitle: 'Caratoíra · Região de Santo Antônio, Vitória–ES',
    image: '/assets/cinema/quadra-caratoira-noite.webp',
    description:
      'A quadra em Caratoíra reúne gerações de sambistas sob o azul, branco e rosa em preparação contínua para o desfile dos 70 anos.',
    detailNote: 'Ambiente comunitário aberto à Família Imperiana e visitantes.',
  },
  {
    id: 'doc-corte-imperial-quadra',
    code: 'REGISTRO REAL · QUADRA',
    title: 'Apresentação na Quadra — Ala Imperial',
    subtitle: 'Documentário autêntico · Caratoíra, Vitória–ES',
    image: '/assets/official/quadra-doc-imperial.webp',
    description:
      'Registro direto da apresentação de protótipos na quadra da Novo Império, exibindo o acabamento real em paetê rosa, azul real, branco e dourado com o brasão ao centro.',
    detailNote: 'Da quadra à avenida: construção manual feita para a comunidade.',
    alaId: 'corte-imperiana-70',
  },
  {
    id: 'doc-morro-ocp-quadra',
    code: 'REGISTRO REAL · O.C.P.',
    title: 'Ala Grafite do Morro sob o Estandarte da Orquestra',
    subtitle: 'Estandarte histórico 78·80·85·87·88 · Caratoíra',
    image: '/assets/official/quadra-doc-morro-ocp.webp',
    description:
      'Protótipo da ala Grafite do Morro fotografado ao vivo na quadra de Caratoíra, sob o pavilhão tradicional da Orquestra Capixaba de Percussão e cercado pela Família Imperiana.',
    detailNote: 'Energia autêntica da comunidade na apresentação para o Carnaval 2027.',
    alaId: 'grafite-do-morro',
  },
];

export function QuadraCommunitySection({
  onOpenRsvp,
  onInspectPhoto,
}: QuadraCommunitySectionProps) {
  return (
    <SectionShell id="quadra" polarity="light" ariaLabelledBy="quadra-heading">
      <div className="quadra-grid">
        <div className="quadra-info">
          <p className="t-eyebrow t-eyebrow--accent">
            TERRITÓRIO & COMUNIDADE · DA QUADRA À AVENIDA
          </p>
          <h2 id="quadra-heading" className="t-h2">
            A Quadra em Caratoíra
          </h2>
          <p className="t-lead muted">
            Casa da {SCHOOL_IDENTITY.communityName} na região de Santo Antônio, em Vitória. É no
            chão da quadra que os protótipos ganham corpo, o samba ganha voz e a comunidade se
            encontra.
          </p>

          <div className="quadra-schedule">
            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <MapPin size={20} style={{ color: 'var(--ni-royal)', flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
              <div>
                <p style={{ fontWeight: 700 }}>{PLACEHOLDER_CONTACTS.quadraAddressDisplay}</p>
                <p className="muted" style={{ fontSize: '0.875rem' }}>
                  {SCHOOL_IDENTITY.territory}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <Calendar size={20} style={{ color: 'var(--ni-royal)', flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
              <div>
                <p style={{ fontWeight: 700 }}>Agenda de Ensaios & Eventos</p>
                <p className="muted" style={{ fontSize: '0.875rem' }} data-assumed="true">
                  {PLACEHOLDER_CONTACTS.rehearsalSummary}
                </p>
              </div>
            </div>

            <p className="placeholder-tag" data-assumed="true">
              {PLACEHOLDER_CONTACTS.disclaimer}
            </p>
          </div>

          <div className="ni-btn-stack-mobile" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <ActionButton intent="confirm" onClick={onOpenRsvp}>
              Confirmar Presença no Ensaio
            </ActionButton>
          </div>
        </div>

        <div className="quadra-gallery">
          <div
            className="media-frame media-frame--zoom quadra-gallery__lead"
            role="button"
            tabIndex={0}
            aria-label={`Ampliar foto: ${QUADRA_PHOTOS[0].title}`}
            onClick={() => onInspectPhoto(QUADRA_PHOTOS[0])}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onInspectPhoto(QUADRA_PHOTOS[0]);
              }
            }}
          >
            <img
              src={QUADRA_PHOTOS[0].image}
              srcSet="/assets/cinema/quadra-caratoira-noite-sm.webp 640w, /assets/cinema/quadra-caratoira-noite.webp 1200w"
              sizes="(max-width: 900px) 92vw, 55vw"
              alt="Comunidade da Família Imperiana reunida em ensaio noturno na quadra de Caratoíra"
              width={1200}
              height={675}
              loading="lazy"
              decoding="async"
              style={{ objectPosition: '50% 40%' }}
            />
          </div>

          <div className="quadra-gallery__pair">
            {QUADRA_PHOTOS.slice(1).map((photo) => (
              <div
                key={photo.id}
                className="media-frame media-frame--zoom quadra-gallery__doc"
                role="button"
                tabIndex={0}
                aria-label={`Ampliar registro real da quadra: ${photo.title}`}
                onClick={() => onInspectPhoto(photo)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onInspectPhoto(photo);
                  }
                }}
              >
                <img
                  src={photo.image}
                  srcSet={`${photo.image.replace('.webp', '-sm.webp')} 540w, ${photo.image} 720w`}
                  sizes="(max-width: 599px) 92vw, (max-width: 900px) 45vw, 27vw"
                  alt={photo.title}
                  width={720}
                  height={960}
                  loading="lazy"
                  decoding="async"
                  style={{ objectPosition: '50% 18%' }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </SectionShell>
  );
}
