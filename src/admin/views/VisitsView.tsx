import { useCallback, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ActionButton } from '../../components/ui/ActionButton';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { todayInSaoPaulo, type QuadraVisit } from '../../../shared/quadraVisit';
import { fetchAdminVisits } from '../api';
import { VisitDayModal } from '../components/VisitDayModal';
import { formatDay } from '../format';
import { useOperationsView } from '../hooks/useOperationsView';

const WEEKDAYS = [
  ['Dom', 'Domingo'],
  ['Seg', 'Segunda-feira'],
  ['Ter', 'Terça-feira'],
  ['Qua', 'Quarta-feira'],
  ['Qui', 'Quinta-feira'],
  ['Sex', 'Sexta-feira'],
  ['Sáb', 'Sábado'],
] as const;

const LEVELS = [
  { level: 1, label: '1 a 2' },
  { level: 2, label: '3 a 5' },
  { level: 3, label: '6 ou mais' },
] as const;

const levelOf = (count: number): number => (count >= 6 ? 3 : count >= 3 ? 2 : 1);
const countLabel = (count: number): string => `${count} ${count === 1 ? 'visita' : 'visitas'}`;

function shiftMonth(month: string, amount: number): string {
  const [year, monthNumber] = month.split('-').map(Number);
  return new Date(Date.UTC(year, monthNumber - 1 + amount, 1)).toISOString().slice(0, 7);
}

function monthTitle(month: string): string {
  const title = formatDay(`${month}-01`, { month: 'long', year: 'numeric' });
  return title.charAt(0).toUpperCase() + title.slice(1);
}

/** Semanas de domingo a sábado; null ocupa os dias de outro mês. */
function weeksOf(month: string): Array<Array<string | null>> {
  const [year, monthNumber] = month.split('-').map(Number);
  const offset = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  const length = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return Array.from({ length: Math.ceil((offset + length) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_day, weekday) => {
      const day = week * 7 + weekday - offset + 1;
      return day >= 1 && day <= length ? `${month}-${String(day).padStart(2, '0')}` : null;
    }),
  );
}

export function VisitsView({ onUnauthorized }: { onUnauthorized: (message?: string) => void }) {
  const today = todayInSaoPaulo();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [openDay, setOpenDay] = useState<string | null>(null);
  const load = useCallback(() => fetchAdminVisits(month), [month]);
  const { data: visits, error } = useOperationsView(load, onUnauthorized);

  const byDay = useMemo(() => {
    const days = new Map<string, QuadraVisit[]>();
    for (const visit of visits ?? []) {
      days.set(visit.date, [...(days.get(visit.date) ?? []), visit]);
    }
    return days;
  }, [visits]);

  return (
    <section className="admin-panel" aria-labelledby="admin-visits-heading">
      <header className="admin-panel__head">
        <h2 id="admin-visits-heading" className="admin-panel__title">
          Visitas à Quadra
        </h2>
        <p className="admin-muted">
          Pedidos feitos no formulário do site. A pessoa pode não ter enviado a mensagem no
          WhatsApp, então confirme com ela.
        </p>
      </header>

      <div className="admin-calendar__bar">
        <ActionButton
          intent="proceed"
          size="icon"
          aria-label="Mês anterior"
          onClick={() => setMonth(shiftMonth(month, -1))}
        >
          <ChevronLeft size={20} aria-hidden="true" />
        </ActionButton>
        <div className="admin-calendar__month" aria-live="polite">
          <h3>{monthTitle(month)}</h3>
          <p className="admin-muted">
            {visits
              ? visits.length === 0
                ? 'Nenhuma visita pedida neste mês'
                : `${countLabel(visits.length)} ${visits.length === 1 ? 'pedida' : 'pedidas'} neste mês`
              : ' '}
          </p>
        </div>
        <ActionButton
          intent="proceed"
          size="icon"
          aria-label="Próximo mês"
          onClick={() => setMonth(shiftMonth(month, 1))}
        >
          <ChevronRight size={20} aria-hidden="true" />
        </ActionButton>
      </div>

      {error ? (
        <p className="admin-alert admin-alert--danger" role="alert">
          {error}
        </p>
      ) : !visits ? (
        <LoadingSkeleton label="Carregando visitas" />
      ) : (
        <>
          <table className="admin-calendar" aria-label={`Visitas em ${monthTitle(month)}`}>
            <thead>
              <tr>
                {WEEKDAYS.map(([short, full]) => (
                  <th key={short} scope="col" abbr={full}>
                    {short}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeksOf(month).map((week, index) => (
                <tr key={index}>
                  {week.map((day, weekday) => {
                    if (!day) return <td key={weekday} />;
                    const dayVisits = byDay.get(day);
                    const number = Number(day.slice(8));
                    const current = day === today ? 'date' : undefined;
                    return (
                      <td key={weekday}>
                        {dayVisits ? (
                          <button
                            type="button"
                            className="admin-calendar__day"
                            data-level={levelOf(dayVisits.length)}
                            aria-current={current}
                            aria-label={`${formatDay(day, { day: 'numeric', month: 'long' })}: ${countLabel(dayVisits.length)}`}
                            title={dayVisits.map((visit) => `${visit.hour} ${visit.name}`).join('\n')}
                            onClick={() => setOpenDay(day)}
                          >
                            <span>{number}</span>
                            <strong>
                              {dayVisits.length}
                              <span className="admin-calendar__unit">
                                {dayVisits.length === 1 ? ' visita' : ' visitas'}
                              </span>
                            </strong>
                          </button>
                        ) : (
                          <span className="admin-calendar__day" aria-current={current}>
                            {number}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="admin-calendar__legend admin-muted">
            <span>Visitas no dia:</span>
            {LEVELS.map(({ level, label }) => (
              <span key={level}>
                <i data-level={level} aria-hidden="true" />
                {label}
              </span>
            ))}
          </p>
        </>
      )}

      {openDay && (
        <VisitDayModal
          day={openDay}
          visits={byDay.get(openDay) ?? []}
          onClose={() => setOpenDay(null)}
        />
      )}
    </section>
  );
}
