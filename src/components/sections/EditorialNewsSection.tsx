import { ExternalLink } from 'lucide-react';
import { SectionShell } from '../ui/SectionShell';
import { EDITORIAL_HIGHLIGHTS, type EditorialHighlight } from '../../data/news';
import { SCHOOL_IDENTITY } from '../../data/heritage';

interface EditorialNewsSectionProps {
  onSelectArticle: (article: EditorialHighlight) => void;
}

export function EditorialNewsSection({ onSelectArticle }: EditorialNewsSectionProps) {
  return (
    <SectionShell id="noticias" polarity="dark" ariaLabelledBy="noticias-heading">
      <div className="section-head">
        <div className="section-head__copy">
          <p className="t-eyebrow t-eyebrow--accent">COMUNICAÇÃO OFICIAL · NOTÍCIAS & REDES</p>
          <h2 id="noticias-heading" className="t-h2">
            Destaques da Família Imperiana
          </h2>
        </div>

        <a
          href={SCHOOL_IDENTITY.instagramUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="link-positive"
        >
          Seguir {SCHOOL_IDENTITY.instagramHandle} no Instagram
          <ExternalLink size={16} aria-hidden="true" />
        </a>
      </div>

      <div className="grid-3">
        {EDITORIAL_HIGHLIGHTS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="news-card interactive-card"
            onClick={() => onSelectArticle(item)}
            aria-label={`Ler destaque: ${item.title}`}
          >
            <div className="news-card__bg" aria-hidden="true">
              <img
                src={item.image}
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
        ))}
      </div>
    </SectionShell>
  );
}
