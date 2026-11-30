import { useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Instagram } from 'lucide-react';
import { SectionShell } from '../ui/SectionShell';
import { ScrollReveal } from '../ui/MotionPrimitives';
import { EDITORIAL_HIGHLIGHTS, type EditorialHighlight } from '../../data/news';
import { SCHOOL_IDENTITY } from '../../data/heritage';
import '../../styles/alas-social.css';

interface EditorialNewsSectionProps {
  onSelectArticle: (article: EditorialHighlight) => void;
}

export function EditorialNewsSection({ onSelectArticle }: EditorialNewsSectionProps) {
  const pageSize = 3;
  const totalPages = Math.max(1, Math.ceil(EDITORIAL_HIGHLIGHTS.length / pageSize));
  const [page, setPage] = useState(0);
  const visible = EDITORIAL_HIGHLIGHTS.slice(page * pageSize, page * pageSize + pageSize);

  return (
    <SectionShell id="noticias" ariaLabelledBy="noticias-heading">
      <ScrollReveal>
        <div className="section-head section-head--news">
          <div className="section-head__copy">
            <h2 id="noticias-heading" className="t-h2">
              Destaques da Família Imperiana
            </h2>
          </div>

          <a
            href={SCHOOL_IDENTITY.instagramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="editorial-instagram-cta"
          >
            <Instagram
              className="editorial-instagram-cta__icon"
              strokeWidth={1.45}
              aria-hidden="true"
            />
            <span className="editorial-instagram-cta__label">
              <span>Seguir {SCHOOL_IDENTITY.instagramHandle} no Instagram</span>
              <ExternalLink size={16} aria-hidden="true" />
            </span>
          </a>
        </div>
      </ScrollReveal>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginBottom: '12px' }}>
        <button
          type="button"
          className="ni-pill"
          aria-label="Notícias anteriores"
          disabled={page === 0}
          onClick={() => setPage((p) => Math.max(0, p - 1))}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="ni-pill"
          aria-label="Próximas notícias"
          disabled={page >= totalPages - 1}
          onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>

      <div className="grid-3">
        {visible.map((item, idx) => (
          <ScrollReveal key={item.id} delay={idx * 0.06}>
            <button
              type="button"
              className="news-card interactive-card"
              onClick={() => onSelectArticle(item)}
              aria-label={`Ler destaque: ${item.title}`}
            >
              <div className="news-card__bg" aria-hidden="true">
                <img
                  src={item.image}
                  srcSet={`${item.imageSm} 640w, ${item.image} 1200w`}
                  sizes="(max-width: 767px) 100vw, 33vw"
                  alt=""
                  width={1200}
                  height={1500}
                  loading="lazy"
                  decoding="async"
                  style={{ objectPosition: item.objectPosition }}
                />
              </div>
              <div className="news-card__scrim" aria-hidden="true" />

              <div className="news-card__content">
                <span className="editorial-badge">{item.badge}</span>
                <h3 className="news-card__headline">{item.title}</h3>
                <span className="news-card__meta" data-assumed={item.isPlaceholderDate ? 'true' : undefined}>
                  {item.dateLabel} · Ler matéria →
                </span>
              </div>
            </button>
          </ScrollReveal>
        ))}
      </div>
    </SectionShell>
  );
}
