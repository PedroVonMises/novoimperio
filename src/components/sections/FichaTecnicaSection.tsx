import { ShieldAlert } from 'lucide-react';
import { SectionShell } from '../ui/SectionShell';
import { ScrollReveal } from '../ui/MotionPrimitives';
import {
  FICHA_TECNICA_2027,
  SCHOOL_IDENTITY,
  type FichaTecnicaEntry,
} from '../../data/heritage';

type FichaStatus = (typeof FICHA_TECNICA_2027)[number]['status'];

function statusBadge(status: FichaStatus) {
  const pending = status === 'pendente-diretoria';
  return (
    <span
      className={`ficha-badge ficha-badge--${pending ? 'pending' : 'confirmed'}`}
      title={
        pending
          ? 'Aguardando confirmação da diretoria da Novo Império — não preencher com nomes não verificados.'
          : 'Confirmado em fontes públicas consultadas (Onda 2A).'
      }
    >
      {pending ? 'PENDENTE DIRETORIA' : 'CONFIRMADO'}
    </span>
  );
}

function pendingText(cargo: string) {
  if (cargo === 'Rainha de bateria') {
    return 'Não listado em fonte pública (2018–2020: Fernanda Passon; de 2021 em diante sem madrinha citada)';
  }
  return 'Não listado em fonte pública consultada';
}

export function FichaTecnicaSection() {
  const grouped = FICHA_TECNICA_2027.reduce<Record<string, readonly FichaTecnicaEntry[]>>(
    (acc, entry) => {
      const key = entry.area;
      return { ...acc, [key]: [...(acc[key] ?? []), entry] };
    },
    {},
  );

  return (
    <SectionShell id="ficha-tecnica" polarity="light" ariaLabelledBy="ficha-heading">
      <ScrollReveal>
        <div className="section-head">
          <div className="section-head__copy">
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                marginBottom: '8px',
              }}
            >
              <ShieldAlert size={18} strokeWidth={1.6} aria-hidden="true" />
              <h2 id="ficha-heading" className="t-h2">
                Ficha Técnica — Novo Império 2027
              </h2>
            </div>
            <p className="t-lead muted">
              {SCHOOL_IDENTITY.fullName} · Fundada em {SCHOOL_IDENTITY.foundedDate} ·{' '}
              {SCHOOL_IDENTITY.territory} · Símbolo: {SCHOOL_IDENTITY.symbol} · Presidente: {SCHOOL_IDENTITY.presidente}.
            </p>
            <p className="muted" style={{ fontSize: '0.875rem', marginTop: '6px' }}>
              Itens marcados como pendente dependem de confirmação da diretoria da escola antes de publicar.
            </p>
          </div>
        </div>
      </ScrollReveal>

      <ScrollReveal delay={0.08}>
        <div className="ficha-grid">
          {Object.entries(grouped).map(([area, entries]) => (
            <section key={area} className="ficha-block">
              <h3 className="ficha-block__title">{area}</h3>
              <table className="ficha-table" aria-label={`Ficha técnica: ${area}`}>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={`${entry.cargo}::${entry.ano ?? ''}`}>
                      <td className="ficha-cell__role">
                        {entry.cargo}
                        {entry.ano && <span className="ficha-year"> ({entry.ano})</span>}
                      </td>
                      <td className="ficha-cell__value">
                        {entry.nome ? (
                          entry.nome
                        ) : (
                          <span className="ficha-value--pending">{pendingText(entry.cargo)}</span>
                        )}
                      </td>
                      <td className="ficha-cell__status">{statusBadge(entry.status)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </div>

        <p className="ficha-note muted" style={{ marginTop: '16px', fontSize: '0.875rem' }}>
          Fonte: curadoria factual Onda 2A (Ana, Technical & Market Researcher), 2026-11. Nível de confiança:
          médio a alto por item; ver URLs e marcadores as of 2026-11 em novoimperio-wave2-dados.md.
        </p>
      </ScrollReveal>
    </SectionShell>
  );
}
