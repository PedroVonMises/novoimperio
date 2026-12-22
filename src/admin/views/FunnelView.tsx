import { useCallback, useState } from 'react';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { fetchAdminFunnel, type AdminFunnelStep } from '../api';
import { useOperationsView } from '../hooks/useOperationsView';

const STEP_LABEL: Record<AdminFunnelStep, string> = {
  page_view: 'Abriu o site',
  ala_detail_view: 'Viu os detalhes de uma ala',
  checkout_opened: 'Abriu a compra',
  step_2: 'Escolheu as fantasias',
  step_3: 'Preencheu os dados',
  charge_created: 'Gerou o pagamento',
  paid: 'Pagou',
};

const PERIODS = [7, 30, 90] as const;
const PERCENT = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });

export function FunnelView({ onUnauthorized }: { onUnauthorized: (message?: string) => void }) {
  const [days, setDays] = useState<number>(7);
  const load = useCallback(() => fetchAdminFunnel(days), [days]);
  const { data, error } = useOperationsView(load, onUnauthorized);
  const first = data?.steps[0]?.visits ?? 0;
  const widest = Math.max(1, ...(data?.steps.map((entry) => entry.visits) ?? []));

  return (
    <section className="admin-panel" aria-labelledby="admin-funnel-heading">
      <header className="admin-panel__head admin-panel__head--split">
        <div>
          <h2 id="admin-funnel-heading" className="admin-panel__title">
            Funil de vendas
          </h2>
          <p className="admin-muted">
            Quantas visitas chegaram a cada etapa. Números aproximados: alguns navegadores bloqueiam
            a contagem.
          </p>
        </div>
        <label className="admin-inline-field">
          <span className="ni-label">Período</span>
          <select
            className="ni-select"
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
          >
            {PERIODS.map((period) => (
              <option key={period} value={period}>
                Últimos {period} dias
              </option>
            ))}
          </select>
        </label>
      </header>

      {error ? (
        <p className="admin-alert admin-alert--danger" role="alert">
          {error}
        </p>
      ) : !data ? (
        <LoadingSkeleton label="Carregando funil" />
      ) : (
        <ol className="admin-funnel">
          {data.steps.map(({ step, visits }) => (
            <li key={step}>
              <span>{STEP_LABEL[step]}</span>
              <span>
                <strong>{visits}</strong>
                {first > 0 && step !== 'page_view' && (
                  <span className="admin-muted"> · {PERCENT.format(visits / first)}</span>
                )}
              </span>
              <span className="admin-funnel__track" aria-hidden="true">
                <span style={{ width: `${(visits / widest) * 100}%` }} />
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
