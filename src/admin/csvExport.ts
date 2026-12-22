import { METHOD_LABEL, STATUS_LABEL } from './format';
import type { AdminOrderDto } from './types';

export interface CsvExportOptions {
  maskCpf: boolean;
}

/** O Excel em português separa colunas por ponto e vírgula; com vírgula, tudo cai numa coluna só. */
const DELIMITER = ';';
const FORMULA_INJECTION_PREFIX = /^[=+\-@\t\r]/;

export function sanitizeCsvCell(value: string | number | undefined | null): string {
  if (value === null || value === undefined) {
    return '';
  }
  const raw = String(value);
  const safe = FORMULA_INJECTION_PREFIX.test(raw) ? `'${raw}` : raw;
  const escaped = safe.replace(/"/g, '""');
  if (/[",;\r\n]/.test(escaped)) {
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

type CsvCell = string | number | undefined | null;

export function toCsv(rows: ReadonlyArray<readonly CsvCell[]>): string {
  const lines = rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(DELIMITER));
  return `\uFEFF${lines.join('\r\n')}`;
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
    'Entregue em',
    'Entregue por',
  ];

  const rows: CsvCell[][] = [headers];

  for (const order of orders) {
    const cpfValue = options.maskCpf
      ? order.buyer.cpfMasked
      : order.buyer.cpfFormatted || order.buyer.cpf;

    rows.push([
      order.protocol,
      order.orderId,
      formatIsoToBrDateTime(order.createdAt),
      STATUS_LABEL[order.status],
      METHOD_LABEL[order.method],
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
      formatIsoToBrDateTime(order.deliveredAt),
      order.deliveredBy ?? '',
    ]);
  }

  return toCsv(rows);
}

export function downloadOrdersCsv(
  orders: readonly AdminOrderDto[],
  options: CsvExportOptions,
): void {
  downloadCsv(buildOrdersCsv(orders, options), 'novo-imperio-pedidos-fantasias');
}

/** Baixa o CSV com a data de hoje no nome. */
export function downloadCsv(csvContent: string, name: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `${name}-${dateStamp}.csv`;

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
