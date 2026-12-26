import { useState, type ReactNode } from 'react';
import { Check, MessageCircle, RotateCcw } from 'lucide-react';
import { ActionButton } from '../../components/ui/ActionButton';
import { cancelAdminOrder, resolveOrderDispute, resolveOrderStock, retryOrderStock } from '../api';
import {
  buyerWhatsappUrl,
  countOrdersNeedingAttention,
  groupOrdersNeedingAttention,
} from '../attention';
import { AdminOrderAlerts } from '../components/AdminOrderAlerts';
import { formatBrl, formatDateTime } from '../format';
import type { AdminOrderDto } from '../types';

interface AttentionViewProps {
  orders: readonly AdminOrderDto[];
  onChanged: () => Promise<void>;
}

interface RowAction {
  label: string;
  icon: ReactNode;
  run: (orderId: string) => Promise<unknown>;
}

const RETRY_ICON = <RotateCcw size={16} aria-hidden="true" />;

function firstName(order: AdminOrderDto): string {
  return order.buyer.name.trim().split(/\s+/)[0] ?? '';
}

export function AttentionView({ orders, onChanged }: AttentionViewProps) {
  const groups = groupOrdersNeedingAttention(orders, Date.now());
  const total = countOrdersNeedingAttention(groups);

  const resolveWith = (run: RowAction['run']): RowAction => ({
    label: 'Já resolvi',
    icon: <Check size={16} aria-hidden="true" />,
    run,
  });
  const resolve = resolveWith(resolveOrderStock);
  const aboutPayment = (order: AdminOrderDto): string =>
    `Olá, ${firstName(order)}! Aqui é da Novo Império. O pedido ${order.protocol}, de ` +
    `${formatBrl(order.amountBrl)}, ainda não teve o pagamento confirmado. Podemos ajudar?`;
  const aboutOrder = (order: AdminOrderDto): string =>
    `Olá, ${firstName(order)}! Aqui é da Novo Império, sobre o seu pedido ${order.protocol}.`;

  return (
    <section className="admin-panel" aria-labelledby="admin-attention-heading">
      <header className="admin-panel__head">
        <h2 id="admin-attention-heading" className="admin-panel__title">
          Precisa de atenção
        </h2>
        <p className="admin-muted" role="status">
          {total === 0 ? 'Nada pendente agora.' : `${total} ${total === 1 ? 'pedido' : 'pedidos'}.`}
        </p>
      </header>

      <Group
        title="Contestação ou estorno parcial"
        hint="Não entregue sem conferir. Veja a cobrança no Asaas e, se a compra foi contestada, envie os documentos por lá dentro do prazo. Se a escola vencer, o aviso some sozinho."
        orders={groups.disputed}
        message={aboutOrder}
        actions={() => [resolveWith(resolveOrderDispute)]}
        onChanged={onChanged}
      />
      <Group
        title="Pagos para conferir"
        hint="O pagamento entrou, mas o estoque não baixou ou o pedido já estava cancelado. Entregue, troque ou devolva o valor, e depois marque como resolvido."
        orders={groups.stock}
        message={aboutOrder}
        actions={(order) =>
          order.stockIssue
            ? [{ label: 'Tentar baixa de novo', icon: RETRY_ICON, run: retryOrderStock }, resolve]
            : [resolve]
        }
        onChanged={onChanged}
      />
      <Group
        title="Cancelamento incompleto"
        hint="A cobrança ainda pode ser paga ou as unidades não voltaram ao estoque."
        orders={groups.cancelIncomplete}
        message={aboutOrder}
        actions={() => [{ label: 'Tentar de novo', icon: RETRY_ICON, run: cancelAdminOrder }]}
        onChanged={onChanged}
      />
      <Group
        title="Cancelados depois de entregues"
        hint="Quando a fantasia voltar, desfaça a entrega na tela Retirada para devolver ao estoque."
        orders={groups.deliveredThenCancelled}
        message={aboutOrder}
        onChanged={onChanged}
      />
      <Group
        title="Vencidos"
        hint="A cobrança passou do prazo sem pagamento."
        orders={groups.overdue}
        message={aboutPayment}
        onChanged={onChanged}
      />
      <Group
        title="Pendentes há mais de 30 minutos"
        hint="O estoque não está mais guardado para estes pedidos."
        orders={groups.pending}
        message={aboutPayment}
        onChanged={onChanged}
      />
    </section>
  );
}

interface GroupProps {
  title: string;
  hint: string;
  orders: readonly AdminOrderDto[];
  message: (order: AdminOrderDto) => string;
  actions?: (order: AdminOrderDto) => RowAction[];
  onChanged: () => Promise<void>;
}

function Group({ title, hint, orders, message, actions, onChanged }: GroupProps) {
  if (orders.length === 0) return null;
  return (
    <section className="admin-attention-group" aria-label={title}>
      <h3>
        {title} ({orders.length})
      </h3>
      <p className="admin-muted">{hint}</p>
      <ul className="admin-pickup-list">
        {orders.map((order) => (
          <AttentionCard
            key={order.orderId}
            order={order}
            message={message(order)}
            actions={actions?.(order) ?? []}
            onChanged={onChanged}
          />
        ))}
      </ul>
    </section>
  );
}

interface AttentionCardProps {
  order: AdminOrderDto;
  message: string;
  actions: RowAction[];
  onChanged: () => Promise<void>;
}

function AttentionCard({ order, message, actions, onChanged }: AttentionCardProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const whatsappUrl = buyerWhatsappUrl(order.buyer.whatsapp, message);

  const runAction = async (action: RowAction): Promise<void> => {
    setSaving(true);
    setError(null);
    try {
      await action.run(order.orderId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível concluir. Tente de novo.');
    }
    await onChanged();
    setSaving(false);
  };

  return (
    <li className="admin-pickup-card">
      <div>
        <h4 className="admin-pickup-card__name">{order.buyer.name}</h4>
        <p>
          <span className="admin-mono">{order.protocol}</span> · {formatBrl(order.amountBrl)} ·{' '}
          {formatDateTime(order.createdAt)}
        </p>
        <p className="admin-muted">{order.description}</p>
      </div>
      <AdminOrderAlerts order={order} />
      <div className="admin-attention-actions">
        {actions.map((action) => (
          <ActionButton
            key={action.label}
            intent="confirm"
            size="sm"
            disabled={saving}
            onClick={() => void runAction(action)}
          >
            {action.icon}
            <span>{action.label}</span>
          </ActionButton>
        ))}
        {whatsappUrl && (
          <a
            className="ni-btn ni-btn--proceed ni-btn--sm"
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            <MessageCircle size={16} aria-hidden="true" />
            <span>Chamar no WhatsApp</span>
          </a>
        )}
      </div>
      {error && (
        <p className="admin-cancel-error" role="alert">
          {error}
        </p>
      )}
    </li>
  );
}
