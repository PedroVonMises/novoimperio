import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { SectionShell } from '../ui/SectionShell';
import { ActionButton } from '../ui/ActionButton';
import { ALA_CATEGORIES, ALAS_2027, formatBrl, type AlaCategory, type AlaItem } from '../../data/alas';

interface AlasShowcaseSectionProps {
  onInspectAla: (ala: AlaItem) => void;
  onReserveAla: (alaId: string) => void;
}

export function AlasShowcaseSection({
  onInspectAla,
  onReserveAla,
}: AlasShowcaseSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<AlaCategory>('Todas');

  const filteredAlas =
    selectedCategory === 'Todas'
      ? ALAS_2027
      : ALAS_2027.filter((ala) => ala.category === selectedCategory);

  const hasActiveFilter = selectedCategory !== 'Todas';

  return (
    <SectionShell id="alas" polarity="dark" ariaLabelledBy="alas-heading">
      <div className="section-head">
        <div className="section-head__copy">
          <p className="t-eyebrow t-eyebrow--accent">PROJETO PLÁSTICO · CARNAVAL 2027</p>
          <h2 id="alas-heading" className="t-h2">
            Fantasias & Alas 2027
          </h2>
          <p className="t-lead muted">
            Escolha sua fantasia para os 70 anos da escola. Pagamento simples por Pix, Cartão ou
            Boleto — você revisa tudo com calma antes de pagar.
          </p>
        </div>
      </div>

      <div className="alas-toolbar" role="region" aria-label="Escolher tipo de fantasia">
        <div className="alas-filters">
          <span className="t-eyebrow muted" style={{ marginRight: '6px' }}>
            Tipo de ala:
          </span>
          {ALA_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              className="ni-pill"
              aria-pressed={selectedCategory === category}
              onClick={() => setSelectedCategory(category)}
            >
              {category}
            </button>
          ))}
        </div>

        {hasActiveFilter && (
          <ActionButton
            intent="cancel"
            size="sm"
            onClick={() => setSelectedCategory('Todas')}
          >
            <RotateCcw size={15} aria-hidden="true" />
            Mostrar Todas
          </ActionButton>
        )}
      </div>

      <div className="grid-3">
        {filteredAlas.map((ala) => (
          <article key={ala.id} className="ala-card interactive-card">
            <div
              className="media-frame ala-card__media"
              onClick={() => onInspectAla(ala)}
              role="button"
              tabIndex={0}
              aria-label={`Ampliar detalhes da ${ala.code} — ${ala.title}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onInspectAla(ala);
                }
              }}
            >
              <img
                src={ala.image}
                srcSet={`${ala.image.replace('.webp', '-sm.webp')} 580w, ${ala.image} 840w`}
                sizes="(max-width: 599px) 92vw, (max-width: 900px) 46vw, 30vw"
                alt={`Fantasia ${ala.title} (${ala.code}) da A.C.S.E.G.R.E.S. Novo Império para o Carnaval 2027`}
                width={840}
                height={1120}
                loading="lazy"
                decoding="async"
                style={{ objectPosition: ala.objectPosition }}
              />
              <div className="ala-card__scrim" aria-hidden="true" />
              <span className="ala-card__tag">
                {ala.code} · {ala.category}
              </span>
            </div>

            <div className="ala-card__body">
              <div>
                <p className="t-eyebrow t-eyebrow--accent">{ala.chapter}</p>
                <h3 className="t-h3" style={{ marginTop: '6px' }}>
                  {ala.title}
                </h3>
              </div>

              <p className="muted" style={{ fontSize: '0.96875rem' }}>
                {ala.description}
              </p>

              <div className="ala-price-row">
                <div>
                  <span className="t-eyebrow muted">VALOR DE REFERÊNCIA</span>
                  <p className="ala-price-value" data-assumed="true">
                    {formatBrl(ala.priceBrl)}
                  </p>
                </div>
                <span className="t-eyebrow t-eyebrow--accent">Pix · Cartão · Boleto</span>
              </div>

              <p className="placeholder-tag" data-assumed="true">
                {ala.quotaNote}
              </p>

              <div className="ala-card__actions">
                <ActionButton
                  intent="proceed"
                  size="sm"
                  onClick={() => onInspectAla(ala)}
                >
                  Ver Detalhes
                </ActionButton>
                <ActionButton
                  intent="confirm"
                  size="sm"
                  onClick={() => onReserveAla(ala.id)}
                >
                  Comprar Fantasia
                </ActionButton>
              </div>
            </div>
          </article>
        ))}
      </div>
    </SectionShell>
  );
}
