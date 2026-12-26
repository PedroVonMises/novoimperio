import { useMemo, useState, type FormEvent } from 'react';
import { ArrowUpRight, Calendar, Clock, MapPin } from 'lucide-react';
import { SectionShell } from '../ui/SectionShell';
import { ActionButton } from '../ui/ActionButton';
import { ScrollReveal } from '../ui/MotionPrimitives';
import { SCHOOL_IDENTITY } from '../../data/heritage';
import { buildWhatsAppUrl, PLACEHOLDER_CONTACTS } from '../../data/placeholders';
import { formatPhoneInput } from '../../utils/phones';
import { setQuadraLeadHash, trackCheckoutEvent } from '../../utils/referral';
import {
  addDays,
  parseQuadraVisit,
  QUADRA_VISIT_HOURS,
  QUADRA_VISIT_MAX_DAYS_AHEAD,
  type QuadraVisitRequest,
} from '../../../shared/quadraVisit';
import type { GalleryInspectItem } from './Enredo2027Section';

interface QuadraCommunitySectionProps {
  onInspectPhoto: (item: GalleryInspectItem) => void;
}

interface CalendarDayOption {
  iso: string;
  weekdayShort: string;
  dateLabel: string;
  fullLabel: string;
}

interface SentVisit {
  name: string;
  dateFormatted: string;
  hour: string;
  whatsappUrl: string;
}

const WEEKDAY_NAMES_PT: Record<number, { short: string; full: string }> = {
  0: { short: 'Dom', full: 'Domingo' },
  3: { short: 'Qua', full: 'Quarta-feira' },
  6: { short: 'Sáb', full: 'Sábado' },
};

function toLocalIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateBr(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const parsed = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(parsed.getTime())) return iso;
  const weekday = parsed.toLocaleDateString('pt-BR', { weekday: 'long' });
  const dayMonth = `${parts[2]}/${parts[1]}`;
  return `${weekday.charAt(0).toUpperCase() + weekday.slice(1)}, ${dayMonth}`;
}

function getUpcomingQuadraDays(): CalendarDayOption[] {
  const options: CalendarDayOption[] = [];
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);

  for (let offset = 0; offset < 28 && options.length < 6; offset += 1) {
    const candidate = new Date(cursor);
    candidate.setDate(cursor.getDate() + offset);
    const dayOfWeek = candidate.getDay();
    const meta = WEEKDAY_NAMES_PT[dayOfWeek];
    if (!meta) continue;

    const iso = toLocalIsoDate(candidate);
    const dd = String(candidate.getDate()).padStart(2, '0');
    const mm = String(candidate.getMonth() + 1).padStart(2, '0');
    options.push({
      iso,
      weekdayShort: meta.short,
      dateLabel: `${dd}/${mm}`,
      fullLabel: `${meta.full}, ${dd}/${mm}`,
    });
  }

  return options;
}

/** Leva o pedido ao painel da diretoria. Se falhar, a mensagem do WhatsApp ainda chega à escola. */
function registerVisit(visit: QuadraVisitRequest): void {
  void fetch('/api/quadra-visit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ visit }),
    // O celular troca para o app do WhatsApp logo em seguida.
    keepalive: true,
  }).catch(() => undefined);
}

const QUADRA_PHOTOS: readonly GalleryInspectItem[] = [
  {
    id: 'quadra-titulo-2022',
    code: 'REGISTRO REAL NA QUADRA',
    title: 'Comemorando Ultimo Titulo conquistado pela Novo Imperio na Quadra, 2022',
    subtitle: 'Caratoira - Vitoria-ES',
    image: '/assets/official/IMG_3087.webp',
    description: 'Comemoracao do ultimo titulo conquistado pela Novo Imperio na quadra, em 2022.',
    detailNote: 'Da quadra a avenida.',
  },
  {
    id: 'doc-corte-imperial-quadra',
    code: 'REGISTRO REAL · QUADRA',
    title: 'Apresentação na Quadra - Ala Imperial',
    subtitle: 'Documentário autêntico · Caratoíra, Vitória-ES',
    image: '/assets/official/quadra-doc-imperial.webp',
    description:
      'Registro direto da apresentação de protótipos na quadra da Novo Império, exibindo o acabamento real em paetê rosa, azul real, branco e dourado com o brasão ao centro.',
    detailNote: 'Da quadra à avenida: construção manual feita para a comunidade.',
    alaId: 'foliao-imperiano',
  },
  {
    id: 'doc-morro-ocp-quadra',
    code: 'REGISTRO REAL · O.C.P.',
    title: 'Ala "O Morro é Arte" sob o Estandarte da Orquestra',
    subtitle: 'Estandarte histórico 78·80·85·87·88 · Caratoíra',
    image: '/assets/official/quadra-doc-morro-ocp.webp',
    description:
      'Protótipo da ala Grafite do Morro fotografado ao vivo na quadra de Caratoíra, sob o pavilhão tradicional da Orquestra Capixaba de Percussão e cercado pela Família Imperiana.',
    detailNote: 'Energia autêntica da comunidade na apresentação para o Carnaval 2027.',
    alaId: 'o-morro-e-pura-arte',
  
  },
];

export function QuadraCommunitySection({
  onInspectPhoto,
}: QuadraCommunitySectionProps) {
  const upcomingDays = useMemo(() => getUpcomingQuadraDays(), []);
  const minIsoDate = useMemo(() => toLocalIsoDate(new Date()), []);

  const [leadName, setLeadName] = useState('');
  const [leadWhatsapp, setLeadWhatsapp] = useState('');
  const [selectedDate, setSelectedDate] = useState<string>(() => upcomingDays[0]?.iso ?? '');
  const [selectedHour, setSelectedHour] = useState<string>('19h30');
  const [formError, setFormError] = useState<string | null>(null);
  const [sentVisit, setSentVisit] = useState<SentVisit | null>(null);

  const selectedDateFormatted = useMemo(() => {
    const preset = upcomingDays.find((d) => d.iso === selectedDate);
    return preset ? preset.fullLabel : formatDateBr(selectedDate);
  }, [selectedDate, upcomingDays]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();

    const parsed = parseQuadraVisit({
      name: leadName,
      whatsapp: leadWhatsapp,
      date: selectedDate,
      hour: selectedHour,
    });
    if (!parsed.ok) {
      setFormError(parsed.error);
      return;
    }

    const { visit } = parsed;
    const whatsappUrl = buildWhatsAppUrl(
      `Olá, Família Imperiana! Quero visitar a quadra em Caratoíra. Nome: ${visit.name}. Dia: ${selectedDateFormatted}, às ${visit.hour}. Podem confirmar?`,
    );
    setFormError(null);
    registerVisit(visit);
    setQuadraLeadHash(visit.whatsapp);
    trackCheckoutEvent('quadra_lead_submitted', { dateIso: visit.date, hour: visit.hour });
    setSentVisit({
      name: visit.name,
      dateFormatted: selectedDateFormatted,
      hour: visit.hour,
      whatsappUrl,
    });
    window.open(whatsappUrl, '_blank', 'noopener');
  };

  return (
    <SectionShell id="quadra" ariaLabelledBy="quadra-heading">
      <div className="quadra-grid">
        <ScrollReveal className="quadra-info">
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
              <MapPin size={20} className="quadra-info__icon" aria-hidden="true" />
              <div>
                <p style={{ fontWeight: 700 }}>{PLACEHOLDER_CONTACTS.quadraAddressDisplay}</p>
                <p className="muted" style={{ fontSize: '0.875rem' }}>
                  {SCHOOL_IDENTITY.territory}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
              <Calendar size={20} className="quadra-info__icon" aria-hidden="true" />
              <div>
                <p style={{ fontWeight: 700 }}>Agenda de Ensaios & Eventos</p>
                <p className="muted" style={{ fontSize: '0.875rem' }} data-assumed="true">
                  {PLACEHOLDER_CONTACTS.rehearsalSummary}
                </p>
              </div>
            </div>
          </div>

          {sentVisit ? (
            <div
              id="agendar-visita"
              className="quadra-visit-form quadra-visit-confirmed"
              role="status"
              aria-live="polite"
            >
              <h3 className="t-h3" style={{ fontSize: '1.375rem' }}>
                Envie a mensagem no WhatsApp para confirmar
              </h3>
              <p className="muted" style={{ fontSize: '0.9375rem' }}>
                Abrimos a conversa com a escola com o pedido de{' '}
                <strong className="quadra-confirmed-value">{sentVisit.name}</strong> para{' '}
                <strong className="quadra-confirmed-value">{sentVisit.dateFormatted}</strong> às{' '}
                <strong className="quadra-confirmed-value">{sentVisit.hour}</strong>. A visita vale
                depois que a escola responder.
              </p>

              <div className="ni-btn-stack-mobile" style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '4px' }}>
                <a
                  href={sentVisit.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ni-btn ni-btn--confirm"
                >
                  Abrir o WhatsApp de novo
                  <ArrowUpRight size={17} aria-hidden="true" />
                </a>
                <ActionButton intent="cancel" size="sm" onClick={() => setSentVisit(null)}>
                  Mudar os dados
                </ActionButton>
              </div>
            </div>
          ) : (
            <form
              id="agendar-visita"
              className="quadra-visit-form"
              onSubmit={handleSubmit}
              noValidate
            >
              <div>
                <h3 className="t-h3" style={{ fontSize: '1.25rem' }}>
                  Agendar Visita à Quadra
                </h3>
                <p className="muted" style={{ fontSize: '0.9375rem', marginTop: '4px' }}>
                  Informe seu nome, WhatsApp e escolha o dia e horário para nos visitar.
                </p>
              </div>

              <div className="grid-2" style={{ gap: '12px' }}>
                <div className="ni-field">
                  <label htmlFor="quadra-lead-name" className="ni-label">
                    Seu nome completo
                  </label>
                  <input
                    id="quadra-lead-name"
                    type="text"
                    autoComplete="name"
                    className="ni-input"
                    placeholder="Ex.: Maria das Graças"
                    value={leadName}
                    onChange={(e) => {
                      setLeadName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                  />
                </div>

                <div className="ni-field">
                  <label htmlFor="quadra-lead-whatsapp" className="ni-label">
                    WhatsApp com DDD
                  </label>
                  <input
                    id="quadra-lead-whatsapp"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    className="ni-input"
                    placeholder="(27) 99999-0000"
                    value={leadWhatsapp}
                    onChange={(e) => {
                      setLeadWhatsapp(formatPhoneInput(e.target.value));
                      if (formError) setFormError(null);
                    }}
                  />
                </div>
              </div>

              <div className="ni-field">
                <span className="ni-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Calendar size={15} className="quadra-inline-icon" aria-hidden="true" />
                  Escolha o dia da visita
                </span>
                <div className="quadra-cal-grid" role="group" aria-label="Próximas datas na quadra">
                  {upcomingDays.map((day) => (
                    <button
                      key={day.iso}
                      type="button"
                      className="quadra-cal-day"
                      aria-pressed={selectedDate === day.iso}
                      onClick={() => {
                        setSelectedDate(day.iso);
                        if (formError) setFormError(null);
                      }}
                    >
                      <span className="quadra-cal-day__weekday">{day.weekdayShort}</span>
                      <span className="quadra-cal-day__date">{day.dateLabel}</span>
                    </button>
                  ))}
                </div>

                <div className="quadra-cal-custom">
                  <label htmlFor="quadra-custom-date" className="muted" style={{ fontSize: '0.8125rem', fontWeight: 600 }}>
                    Ou escolha outra data:
                  </label>
                  <input
                    id="quadra-custom-date"
                    type="date"
                    className="ni-input quadra-cal-date-input"
                    min={minIsoDate}
                    max={addDays(minIsoDate, QUADRA_VISIT_MAX_DAYS_AHEAD)}
                    value={selectedDate}
                    onChange={(e) => {
                      setSelectedDate(e.target.value);
                      if (formError) setFormError(null);
                    }}
                  />
                </div>
              </div>

              <div className="ni-field">
                <span className="ni-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <Clock size={15} className="quadra-inline-icon" aria-hidden="true" />
                  Escolha o horário
                </span>
                <div className="quadra-time-grid" role="group" aria-label="Horários disponíveis na quadra">
                  {QUADRA_VISIT_HOURS.map((hour) => (
                    <button
                      key={hour}
                      type="button"
                      className="quadra-time-slot"
                      aria-pressed={selectedHour === hour}
                      onClick={() => {
                        setSelectedHour(hour);
                        if (formError) setFormError(null);
                      }}
                    >
                      {hour}
                    </button>
                  ))}
                </div>
              </div>

              {formError && (
                <p className="ni-error" role="alert">
                  {formError}
                </p>
              )}

              <p className="muted" style={{ fontSize: '0.8125rem' }}>
                Seu nome, WhatsApp, dia e horário ficam com a escola para organizar a visita.
              </p>

              <div className="quadra-visit-form__actions ni-btn-stack-mobile">
                <ActionButton intent="confirm" type="submit">
                  Pedir visita pelo WhatsApp
                </ActionButton>
              </div>
            </form>
          )}
        </ScrollReveal>

        <ScrollReveal delay={0.08} className="quadra-gallery">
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
              sizes="(max-width: 900px) 92vw, 55vw"
              alt={QUADRA_PHOTOS[0].title}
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
        </ScrollReveal>
      </div>
    </SectionShell>
  );
}
