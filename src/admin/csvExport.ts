import type { AdminOrderDto, AdminOrderStatus, AdminPaymentMethod } from './types';

export interface CsvExportOptions {
  maskCpf: boolean;
  filename?: string;
}

const FORMULA_INJECTION_PREFIX = /^[=+\-@\t\r]/;

const STATUS_LABELS: Record<AdminOrderStatus, string> = {
  PAID: 'Pago',
  RESERVED: 'Reserva na Quadra',
  PENDING: 'Pendente',
  OVERDUE: 'Vencido',
  CANCELLED: 'Cancelado',
};

const METHOD_LABELS: Record<AdminPaymentMethod, string> = {
  PIX: 'Pix',
  CREDIT_CARD: 'Cartão',
  CASH: 'Dinheiro (Retirada)',
};

export function sanitizeCsvCell(value: string | number | undefined | null): string {
  if (value === null || value === undefined) {
    return '';
  }
  const raw = String(value);
  const safe = FORMULA_INJECTION_PREFIX.test(raw) ? `'${raw}` : raw;
  const escaped = safe.replace(/"/g, '""');
  if (/[",\r\n]/.test(escaped)) {
    return `"${escaped}"`;
  }
  return escaped;
}

function formatIsoToBrDateTime(iso: string | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(date);
}

function formatMoneyCsv(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

function summarizeItems(order: AdminOrderDto): string {
  return order.items
    .map((item) => {
      const participant = item.participantName ? ` (${item.participantName})` : '';
      return `${item.quantity}x ${item.code} ${item.title} [${item.size}]${participant}`;
    })
    .join(' | ');
}

export function buildOrdersCsv(orders: readonly AdminOrderDto[], options: CsvExportOptions): string {
  const headers = [
    'Protocolo',
    'Pedido ID',
    'Data/Hora',
    'Status',
    'Forma de Pagamento',
    'Provedor',
    'Comprador',
    'CPF',
    'WhatsApp',
    'E-mail',
    'Qtd Fantasias',
    'Fantasias',
    'Subtotal (R$)',
    'Desconto (R$)',
    'Valor Final (R$)',
    'Cupom',
    'Indicação',
    'Pago em',
  ];

  const lines: string[] = [headers.map((header) => sanitizeCsvCell(header)).join(',')];

  for (const order of orders) {
    const cpfValue = options.maskCpf
      ? order.buyer.cpfMasked
      : order.buyer.cpfFormatted || order.buyer.cpf;

    const row = [
      order.protocol,
      order.orderId,
      formatIsoToBrDateTime(order.createdAt),
      STATUS_LABELS[order.status] ?? order.status,
      METHOD_LABELS[order.method] ?? order.method,
      order.provider,
      order.buyer.name,
      cpfValue,
      order.buyer.whatsapp ?? '',
      order.buyer.email ?? '',
      order.totalQuantity,
      summarizeItems(order),
      formatMoneyCsv(order.subtotalBrl),
      formatMoneyCsv(order.discountBrl),
      formatMoneyCsv(order.amountBrl),
      order.couponCode ?? '',
      order.referralCode ?? '',
      formatIsoToBrDateTime(order.paidAt),
    ];

    lines.push(row.map((cell) => sanitizeCsvCell(cell)).join(','));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadOrdersCsv(
  orders: readonly AdminOrderDto[],
  options: CsvExportOptions,
): void {
  const csvContent = buildOrdersCsv(orders, options);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = options.filename ?? `novo-imperio-pedidos-fantasias-${dateStamp}.csv`;

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
