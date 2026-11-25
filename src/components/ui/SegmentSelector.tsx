import { useCallback, useState } from 'react';
import { Clock, ShieldAlert, Users } from 'lucide-react';
import {
  schoolSegmentById,
  SCHOOL_SEGMENTS,
  type SchoolSegment,
} from '../../data/segments';
import '../../styles/segment-selector.css';

interface SegmentSelectorProps {
  initialId?: string;
  onSelect?: (segment: SchoolSegment) => void;
}

export function SegmentSelector({
  initialId,
  onSelect,
}: SegmentSelectorProps) {
  const segments = SCHOOL_SEGMENTS;
  const [activeId, setActiveId] = useState<string>(
    initialId ?? segments[0].id,
  );

  const active = segments.find((s) => s.id === activeId)!;
  const ICON_BY_ID: Record<string, React.ElementType> = {
    baianas: Users,
    'velha-guarda': Clock,
    'primeiro-casal': ShieldAlert,
    'comissao-de-frente': Users,
  };
  const ActiveIcon = ICON_BY_ID[active.id] ?? Users;

  const handleSelect = useCallback(
    (id: string) => {
      setActiveId(id);
      const segment = schoolSegmentById(id);
      if (segment && onSelect) onSelect(segment);
    },
    [onSelect],
  );

  return (
    <div className="segment-selector" aria-label="Segmentos da escola">
      <nav className="segment-selector__rail" role="tablist" aria-label="Escolha um segmento da escola">
        {segments.map((segment) => {
          const selected = segment.id === activeId;
          return (
            <button
              key={segment.id}
              role="tab"
              aria-selected={selected}
              aria-controls={`segment-panel-${segment.id}`}
              id={`segment-tab-${segment.id}`}
              className={`segment-selector__tab ${
                selected ? 'segment-selector__tab--active' : ''
              }`}
              onClick={() => handleSelect(segment.id)}
            >
              <span className="segment-selector__order" aria-hidden="true">
                {segment.order}
              </span>
              {segment.title}
            </button>
          );
        })}
      </nav>

      <div className="segment-selector__panel" id={`segment-panel-${active.id}`}>
        <div className="segment-selector__header">
          <ActiveIcon className="segment-selector__icon" aria-hidden="true" />
          <div>
            <h3 className="segment-selector__title">{active.title}</h3>
            <p className="segment-selector__role">{active.role}</p>
          </div>
        </div>

        <p className="segment-selector__text">{active.text}</p>

        {active.historical?.length ? (
          <div className="segment-selector__history">
            <p className="segment-selector__history-label">Casais verificados</p>
            <ul className="segment-selector__history-list">
              {active.historical.map((item) => (
                <li key={`${item.year}-${item.names}`} className="segment-selector__history-item">
                  <span className="segment-selector__history-year">{item.year}</span>
                  <span className="segment-selector__history-names">{item.names}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="segment-selector__status">
          {active.confirmed ? (
            <span className="segment-selector__badge segment-selector__badge--confirmed">
              Confirmado pela diretoria
            </span>
          ) : (
            <>
              <span className="segment-selector__badge segment-selector__badge--pending">
                Pendente da diretoria
              </span>
              <p className="segment-selector__pending">
                {active.pendingField}
              </p>
            </>
          )}
        </div>

        <p className="segment-selector__source">{active.sourceNote}</p>
      </div>
    </div>
  );
}
