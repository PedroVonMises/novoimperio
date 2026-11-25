import { useMemo, useState, type FormEvent } from 'react';
import { ArrowUpRight, Calendar, Check, Clock, MapPin } from 'lucide-react';
import { SectionShell } from '../ui/SectionShell';
import { ActionButton } from '../ui/ActionButton';
import { ScrollReveal } from '../ui/MotionPrimitives';
import { SCHOOL_IDENTITY } from '../../data/heritage';
import { buildWhatsAppUrl, PLACEHOLDER_CONTACTS } from '../../data/placeholders';
import { fireImperialConfetti } from '../../utils/celebrate';
import { setQuadraLeadHash, trackCheckoutEvent } from '../../utils/referral';
import type { GalleryInspectItem } from './Enredo2027Section';
import '../../styles/history-stars.css';

interface QuadraCommunitySectionProps {
  onOpenRsvp?: () => void;
  onInspectPhoto: (item: GalleryInspectItem) => void;
}

interface CalendarDayOption {
  iso: string;
  weekdayShort: string;
  dateLabel: string;
  fullLabel: string;
}

interface QuadraVisitLead {
  protocol: string;
  name: string;
  whatsapp: string;
  dateIso: string;
  dateFormatted: string;
  hour: string;
  createdAt: string;
}

const QUADRA_TIME_SLOTS = ['18h00', '19h30', '20h30', '13h00'] as const;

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

function formatPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

const QUADRA_PHOTOS: readonly GalleryInspectItem[] = [
  {
    id: 'quadra-noite-caratoira',
    code: 'QUADRA · CARATOÍRA',
    title: 'Noite de Ensaio da Família Imperiana',
    subtitle: 'Caratoíra · Região de Santo Antônio, Vitória-ES',
    image: '/assets/cinema/quadra-caratoira-noite.webp',
    description:
      'A quadra em Caratoíra reúne gerações de sambistas sob o azul, branco e rosa em preparação contínua para o desfile dos 70 anos.',
    detailNote: 'Ambiente comunitário aberto à Família Imperiana e visitantes.',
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
  onInspectPhoto,
}: QuadraCommunitySectionProps) {
  const upcomingDays = useMemo(() => getUpcomingQuadraDays(), []);
  const minIsoDate = useMemo(() => toLocalIsoDate(new Date()), []);

  const [leadName, setLeadName] = useState('');
  const [leadWhatsapp, setLeadWhatsapp] = useState('');
  const [selectedDate, setSelectedDate] = useState<string>(() => upcomingDays[0]?.iso ?? '');
  const [selectedHour, setSelectedHour] = useState<string>('19h30');
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmedLead, setConfirmedLead] = useState<QuadraVisitLead | null>(null);

  const selectedDateFormatted = useMemo(() => {
    const preset = upcomingDays.find((d) => d.iso === selectedDate);
    return preset ? preset.fullLabel : formatDateBr(selectedDate);
  }, [selectedDate, upcomingDays]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();

    const phoneDigits = leadWhatsapp.replace(/\D/g, '');
    if (leadName.trim().length < 3) {
      setFormError('Informe seu nome completo (mínimo de 3 caracteres).');
      return;
    }
    if (phoneDigits.length < 10) {
      setFormError('Informe seu WhatsApp com DDD (ex.: 27 99999-0000).');
      return;
    }
    if (!selectedDate) {
      setFormError('Escolha o dia em que deseja visitar a quadra.');
      return;
    }
    if (!selectedHour) {
      setFormError('Escolha o horário de preferência para sua visita.');
      return;
    }

    setFormError(null);
    const nextLead: QuadraVisitLead = {
      protocol: `QUADRA-${Math.floor(100 + Math.random() * 900)}`,
      name: leadName.trim(),
      whatsapp: leadWhatsapp.trim(),
      dateIso: selectedDate,
      dateFormatted: selectedDateFormatted,
      hour: selectedHour,
      createdAt: new Date().toISOString(),
    };

    try {
      const existingRaw = window.localStorage.getItem('ni_quadra_leads');
      const existing = existingRaw ? (JSON.parse(existingRaw) as QuadraVisitLead[]) : [];
      window.localStorage.setItem('ni_quadra_leads', JSON.stringify([nextLead, ...existing].slice(0, 20)));
    } catch {
      // Ignore storage failures in private browsing
    }

    setQuadraLeadHash(phoneDigits);
    trackCheckoutEvent('quadra_lead_submitted', {
      dateIso: selectedDate,
      hour: selectedHour,
    });

    setConfirmedLead(nextLead);
    fireImperialConfetti();
  };

  const handleReset = () => {
    setConfirmedLead(null);
    setFormError(null);
  };

  return (
    <SectionShell id="quadra" polarity="light" ariaLabelledBy="quadra-heading">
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
          </div>

          {confirmedLead ? (
            <div className="quadra-visit-form quadra-visit-confirmed" role="status" aria-live="polite">
              <p className="t-eyebrow t-eyebrow--accent" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Check size={16} aria-hidden="true" /> VISITA AGENDADA · {confirmedLead.protocol}
              </p>
              <h3 className="t-h3" style={{ fontSize: '1.375rem' }}>
                Nos vemos em Caratoíra, {confirmedLead.name.split(' ')[0]}!
              </h3>
              <p className="muted" style={{ fontSize: '0.9375rem' }}>
                Dia: <strong style={{ color: 'var(--ni-obsidian)' }}>{confirmedLead.dateFormatted}</strong> às{' '}
                <strong style={{ color: 'var(--ni-obsidian)' }}>{confirmedLead.hour}</strong> · WhatsApp:{' '}
                <strong style={{ color: 'var(--ni-obsidian)' }}>{confirmedLead.whatsapp}</strong>.
              </p>

              <div className="ni-btn-stack-mobile" style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '4px' }}>
                <a
                  href={buildWhatsAppUrl(
                    `Olá, Família Imperiana! Agendei uma visita à quadra em Caratoíra (${confirmedLead.protocol}): ${confirmedLead.name}, dia ${confirmedLead.dateFormatted} às ${confirmedLead.hour}.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ni-btn ni-btn--confirm"
                >
                  Enviar no WhatsApp
                  <ArrowUpRight size={17} aria-hidden="true" />
                </a>
                <ActionButton intent="cancel" size="sm" onClick={handleReset}>
                  Agendar outra data
                </ActionButton>
              </div>
            </div>
          ) : (
            <form className="quadra-visit-form" onSubmit={handleSubmit} noValidate>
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
                  <Calendar size={15} style={{ color: 'var(--ni-royal)' }} aria-hidden="true" />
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
                  <Clock size={15} style={{ color: 'var(--ni-royal)' }} aria-hidden="true" />
                  Escolha o horário
                </span>
                <div className="quadra-time-grid" role="group" aria-label="Horários disponíveis na quadra">
                  {QUADRA_TIME_SLOTS.map((hour) => (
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

              <div className="ni-btn-stack-mobile" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <ActionButton intent="confirm" type="submit">
                  Agendar Visita na Quadra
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
        </ScrollReveal>
      </div>

      <ScrollReveal delay={0.12}>
        <div
          id="projetos-sociais"
          className="quadra-institutional"
          aria-labelledby="projetos-sociais-heading"
        >
          <div className="quadra-institutional__block">
            <p className="t-eyebrow t-eyebrow--accent">AÇÃO COMUNITÁRIA · CARATOÍRA</p>
            <h3 id="projetos-sociais-heading" className="t-h3">
              Projetos Sociais & Transparência em Caratoíra
            </h3>
            <p className="muted" style={{ fontSize: '0.9375rem' }}>
              Como associação cultural sem fins lucrativos enraizada na região de Santo Antônio, a{' '}
              {SCHOOL_IDENTITY.fullName} mantém a quadra aberta à formação contínua de ritmistas,
              aos ofícios manuais do barracão e à convivência intergeracional da{' '}
              {SCHOOL_IDENTITY.communityName}.
            </p>
            <ul className="quadra-institutional__pillars" aria-label="Frentes comunitárias em Caratoíra">
              <li>Formação de ritmistas na quadra</li>
              <li>Ofício popular e barracão comunitário</li>
              <li>Prestação de contas e apoio institucional</li>
            </ul>
            <p className="muted" style={{ fontSize: '0.875rem' }} data-assumed="true">
              Parcerias culturais, apoio social e documentos institucionais podem ser solicitados
              diretamente à diretoria pelo canal oficial de atendimento.
            </p>
          </div>

          <div className="quadra-institutional__show-panel">
            <p className="t-eyebrow t-eyebrow--accent">
              APRESENTAÇÕES · {SCHOOL_IDENTITY.bateriaAcronym}
            </p>
            <h3 className="t-h3" style={{ fontSize: '1.375rem' }}>
              Contratar Show da O.C.P. / Eventos
            </h3>
            <p className="muted" style={{ fontSize: '0.9375rem' }}>
              Leve a cadência da {SCHOOL_IDENTITY.bateriaName} e segmentos da escola para eventos
              corporativos, festivais culturais e celebrações no Espírito Santo.
            </p>
            <div className="quadra-institutional__actions">
              <a
                href={buildWhatsAppUrl(
                  `Olá, diretoria da ${SCHOOL_IDENTITY.shortName}! Gostaria de consultar disponibilidade e orçamento para contratar um show da ${SCHOOL_IDENTITY.bateriaAcronym} / apresentação em evento.`,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="ni-btn ni-btn--proceed"
                data-assumed="true"
              >
                Contratar Show da O.C.P. / Eventos
                <ArrowUpRight size={17} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </ScrollReveal>
    </SectionShell>
  );
}
