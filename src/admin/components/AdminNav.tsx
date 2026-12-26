import {
  BarChart3,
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

/** O `id` é também o endereço da tela: `/admin/#retirada`. */
export const ADMIN_VIEWS = [
  { id: 'pedidos', label: 'Pedidos', Icon: ReceiptText },
  { id: 'atencao', label: 'Precisa de atenção', Icon: BellRing },
  { id: 'producao', label: 'Produção', Icon: Scissors },
  { id: 'retirada', label: 'Retirada', Icon: PackageCheck },
  { id: 'resumo', label: 'Resumo', Icon: BarChart3 },
  { id: 'estoque', label: 'Estoque', Icon: Boxes },
  { id: 'visitas', label: 'Visitas', Icon: CalendarDays },
  { id: 'funil', label: 'Funil', Icon: Filter },
  { id: 'historico', label: 'Histórico', Icon: History },
] as const satisfies ReadonlyArray<{ id: string; label: string; Icon: LucideIcon }>;

export type AdminView = (typeof ADMIN_VIEWS)[number]['id'];

interface AdminNavProps {
  view: AdminView;
  attentionCount: number;
}

export function AdminNav({ view, attentionCount }: AdminNavProps) {
  return (
    <nav className="admin-nav no-print" aria-label="Seções do painel">
      {ADMIN_VIEWS.map(({ id, label, Icon }) => (
        <a
          key={id}
          href={`#${id}`}
          className="admin-nav__item"
          aria-current={view === id ? 'page' : undefined}
        >
          <Icon size={17} aria-hidden="true" />
          <span>{label}</span>{' '}
          {id === 'atencao' && attentionCount > 0 && (
            <span className="admin-nav__count">
              {attentionCount}{' '}
              <span className="sr-only">{attentionCount === 1 ? 'pedido' : 'pedidos'}</span>
            </span>
          )}
        </a>
      ))}
    </nav>
  );
}
