import {
  BellRing,
  Boxes,
  CalendarDays,
  Filter,
  History,
  PackageCheck,
  ReceiptText,
  Scissors,
  type LucideIcon,
} from 'lucide-react';

const VIEWS = [
  { id: 'pedidos', label: 'Pedidos', Icon: ReceiptText },
  { id: 'atencao', label: 'Precisa de atenção', Icon: BellRing },
  { id: 'producao', label: 'Produção', Icon: Scissors },
  { id: 'retirada', label: 'Retirada', Icon: PackageCheck },
  { id: 'estoque', label: 'Estoque', Icon: Boxes },
  { id: 'visitas', label: 'Visitas', Icon: CalendarDays },
  { id: 'funil', label: 'Funil', Icon: Filter },
  { id: 'historico', label: 'Histórico', Icon: History },
] as const satisfies ReadonlyArray<{ id: string; label: string; Icon: LucideIcon }>;

export type AdminView = (typeof VIEWS)[number]['id'];

interface AdminNavProps {
  view: AdminView;
  onChange: (view: AdminView) => void;
}

export function AdminNav({ view, onChange }: AdminNavProps) {
  return (
    <nav className="admin-nav no-print" aria-label="Seções do painel">
      {VIEWS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          className="admin-nav__item"
          aria-current={view === id ? 'page' : undefined}
          onClick={() => onChange(id)}
        >
          <Icon size={17} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
