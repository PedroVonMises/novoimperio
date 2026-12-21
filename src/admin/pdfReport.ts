import type {
  AdminOrderDto,
  AdminOrdersSort,
  AdminOrderStatus,
  AdminPaymentMethod,
} from './types';

export interface PdfReportFiltersMeta {
  fromDate?: string;
  toDate?: string;
  status?: '' | AdminOrderStatus;
  method?: '' | AdminPaymentMethod;
  alaLabel?: string;
  search?: string;
  sort?: AdminOrdersSort;
}

export interface PdfReportOptions {
  maskCpf: boolean;
  operator?: string;
  dataUpdatedAt?: string;
  totalOrdersInPeriod?: number;
  filters?: PdfReportFiltersMeta;
  filename?: string;
}

export interface PdfReportRow {
  index: number;
  protocolCell: string;
  dateCell: string;
  buyerCell: string;
  cpfCell: string;
  paymentCell: string;
  status: AdminOrderStatus;
  statusLabel: string;
  itemsCell: string;
  amountCell: string;
}

export interface PdfReportSummary {
  ordersCount: number;
  totalOrdersInPeriod: number;
  totalCostumes: number;
  totalAmountBrl: number;
  totalDiscountBrl: number;
  couponsCount: number;
  statusCounts: Record<AdminOrderStatus, number>;
}

export interface PdfReportModel {
  title: string;
  subtitle: string;
  operator: string;
  emittedAtLabel: string;
  dataUpdatedAtLabel: string;
  filtersLine: string;
  summary: PdfReportSummary;
  rows: PdfReportRow[];
  filename: string;
}

const BRL_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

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
  CASH: 'Dinheiro',
};

const PROVIDER_LABELS: Record<AdminOrderDto['provider'], string> = {
  asaas: 'Asaas',
  infinitepay: 'InfinitePay',
  quadra: 'Quadra',
};

const SORT_LABELS: Record<AdminOrdersSort, string> = {
  newest: 'Mais recentes',
  oldest: 'Mais antigos',
  amount_desc: 'Maior valor',
  amount_asc: 'Menor valor',
};

type RgbTuple = [number, number, number];

const BRAND_COLORS: {
  obsidian: RgbTuple;
  royal: RgbTuple;
  cerulean: RgbTuple;
  alabaster: RgbTuple;
  surfaceAlt: RgbTuple;
  white: RgbTuple;
  inkMuted: RgbTuple;
  border: RgbTuple;
} = {
  obsidian: [18, 18, 18],
  royal: [23, 105, 178],
  cerulean: [49, 150, 206],
  alabaster: [243, 242, 247],
  surfaceAlt: [247, 247, 250],
  white: [255, 255, 255],
  inkMuted: [70, 70, 79],
  border: [212, 210, 222],
};

const STATUS_CHIP_COLORS: Record<
  AdminOrderStatus,
  { bg: RgbTuple; text: RgbTuple; border: RgbTuple }
> = {
  PAID: { bg: [229, 246, 236], text: [11, 94, 49], border: [14, 122, 64] },
  RESERVED: { bg: [230, 242, 251], text: [17, 83, 143], border: [23, 105, 178] },
  PENDING: { bg: [254, 244, 223], text: [122, 75, 0], border: [161, 100, 0] },
  OVERDUE: { bg: [252, 236, 228], text: [140, 51, 0], border: [140, 51, 0] },
  CANCELLED: { bg: [252, 231, 242], text: [158, 11, 85], border: [209, 20, 116] },
};

function formatBrl(value: number): string {
  return BRL_FORMATTER.format(Number.isFinite(value) ? value : 0).replace(/\u00A0/g, ' ');
}

function formatIsoToBrDateTime(iso: string | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(date);
}

function formatDateOnlyBr(isoDate: string | undefined): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function buildFiltersDescription(
  filters: PdfReportFiltersMeta | undefined,
  maskCpf: boolean,
): string {
  const parts: string[] = [];

  if (filters?.fromDate || filters?.toDate) {
    const from = filters.fromDate ? formatDateOnlyBr(filters.fromDate) : 'início';
    const to = filters.toDate ? formatDateOnlyBr(filters.toDate) : 'hoje';
    parts.push(`Período: ${from} a ${to}`);
  } else {
    parts.push('Período: Todos');
  }

  parts.push(`Status: ${filters?.status ? STATUS_LABELS[filters.status] : 'Todos (ativos)'}`);
  parts.push(`Pagamento: ${filters?.method ? METHOD_LABELS[filters.method] : 'Todas'}`);
  parts.push(`Ala: ${filters?.alaLabel || 'Todas'}`);

  if (filters?.search?.trim()) {
    parts.push(`Busca: "${filters.search.trim()}"`);
  }

  parts.push(`Ordenação: ${SORT_LABELS[filters?.sort ?? 'newest']}`);
  parts.push(`CPFs: ${maskCpf ? 'Ocultos' : 'Completos'}`);

  return parts.join('  ·  ');
}

function formatOrderItemsCell(order: AdminOrderDto): string {
  if (!order.items || order.items.length === 0) {
    return order.description || '—';
  }
  return order.items
    .map((item) => {
      const participant = item.participantName ? ` — ${item.participantName}` : '';
      return `${item.quantity}x ${item.code} ${item.title} [${item.size}]${participant} (${formatBrl(item.subtotalBrl)})`;
    })
    .join('\n');
}

function formatProtocolCell(order: AdminOrderDto): string {
  const lines = [order.protocol, `ID: ${order.orderId}`];
  if (order.providerChargeId) {
    lines.push(`Ref: ${order.providerChargeId}`);
  }
  if (order.referralCode) {
    lines.push(`Indicação: ${order.referralCode}`);
  }
  return lines.join('\n');
}

function formatDateCell(order: AdminOrderDto): string {
  const lines = [formatIsoToBrDateTime(order.createdAt)];
  if (order.paidAt) {
    lines.push(`Pago: ${formatIsoToBrDateTime(order.paidAt)}`);
  }
  return lines.join('\n');
}

function formatBuyerCell(order: AdminOrderDto): string {
  const lines = [order.buyer.name];
  if (order.buyer.whatsapp) {
    lines.push(`WhatsApp: ${order.buyer.whatsapp}`);
  }
  if (order.buyer.email) {
    lines.push(order.buyer.email);
  }
  return lines.join('\n');
}

function formatAmountCell(order: AdminOrderDto): string {
  const lines = [formatBrl(order.amountBrl)];
  if (order.discountBrl > 0 || order.couponCode) {
    const label = order.couponCode ? `Cupom ${order.couponCode}` : 'Desconto';
    lines.push(`Sub: ${formatBrl(order.subtotalBrl)}`);
    lines.push(`${label} (-${formatBrl(order.discountBrl)})`);
  }
  return lines.join('\n');
}

export function buildPdfReportModel(
  orders: readonly AdminOrderDto[],
  options: PdfReportOptions,
  now: Date = new Date(),
): PdfReportModel {
  const statusCounts: Record<AdminOrderStatus, number> = {
    PAID: 0,
    RESERVED: 0,
    PENDING: 0,
    OVERDUE: 0,
    CANCELLED: 0,
  };

  let totalCostumes = 0;
  let totalAmountBrl = 0;
  let totalDiscountBrl = 0;
  let couponsCount = 0;

  const rows: PdfReportRow[] = orders.map((order, idx) => {
    statusCounts[order.status] = (statusCounts[order.status] ?? 0) + 1;
    totalCostumes += order.totalQuantity;
    totalAmountBrl += Number.isFinite(order.amountBrl) ? order.amountBrl : 0;
    totalDiscountBrl += Number.isFinite(order.discountBrl) ? order.discountBrl : 0;
    if (order.couponCode || order.discountBrl > 0) {
      couponsCount += 1;
    }

    const cpfCell = options.maskCpf
      ? order.buyer.cpfMasked
      : order.buyer.cpfFormatted || order.buyer.cpf || 'Não registrado';

    return {
      index: idx + 1,
      protocolCell: formatProtocolCell(order),
      dateCell: formatDateCell(order),
      buyerCell: formatBuyerCell(order),
      cpfCell,
      paymentCell: `${METHOD_LABELS[order.method] ?? order.method}\n${PROVIDER_LABELS[order.provider] ?? order.provider}`,
      status: order.status,
      statusLabel: STATUS_LABELS[order.status] ?? order.status,
      itemsCell: formatOrderItemsCell(order),
      amountCell: formatAmountCell(order),
    };
  });

  const dateStamp = now.toISOString().slice(0, 10);
  const filename =
    options.filename ?? `novo-imperio-relatorio-pedidos-${dateStamp}.pdf`;

  return {
    title: 'Relatório de Pedidos de Fantasias — Carnaval 2027',
    subtitle: 'A.C.S.E.G.R.E.S. Novo Império · Área Restrita · Diretoria',
    operator: options.operator?.trim() || 'Diretoria',
    emittedAtLabel: formatIsoToBrDateTime(now.toISOString()),
    dataUpdatedAtLabel: formatIsoToBrDateTime(options.dataUpdatedAt),
    filtersLine: buildFiltersDescription(options.filters, options.maskCpf),
    summary: {
      ordersCount: orders.length,
      totalOrdersInPeriod: options.totalOrdersInPeriod ?? orders.length,
      totalCostumes,
      totalAmountBrl: Math.round((totalAmountBrl + Number.EPSILON) * 100) / 100,
      totalDiscountBrl: Math.round((totalDiscountBrl + Number.EPSILON) * 100) / 100,
      couponsCount,
      statusCounts,
    },
    rows,
    filename,
  };
}

async function loadLogoDataUrl(): Promise<string | null> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return null;
  }
  try {
    const response = await fetch('/assets/brand/logo-real.png');
    if (!response.ok) return null;
    const blob = await response.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        resolve(typeof reader.result === 'string' ? reader.result : null);
      };
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function downloadOrdersPdfReport(
  orders: readonly AdminOrderDto[],
  options: PdfReportOptions,
): Promise<void> {
  const model = buildPdfReportModel(orders, options);

  const [{ jsPDF }, autoTableModule, logoDataUrl] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
    loadLogoDataUrl(),
  ]);

  const autoTable = autoTableModule.default;
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210mm
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2; // 273mm

  // ---- Page 1 Editorial Header (Obsidian + Royal Blue + Cerulean accent) ----
  doc.setFillColor(...BRAND_COLORS.royal);
  doc.rect(0, 0, pageWidth, 2.5, 'F');

  doc.setFillColor(...BRAND_COLORS.obsidian);
  doc.rect(0, 2.5, pageWidth, 24.5, 'F');

  doc.setFillColor(...BRAND_COLORS.cerulean);
  doc.rect(0, 27, pageWidth, 0.8, 'F');

  let titleStartX = marginX;
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'PNG', marginX, 6, 17, 13.6);
      titleStartX = marginX + 21;
    } catch {
      titleStartX = marginX;
    }
  }

  doc.setTextColor(...BRAND_COLORS.cerulean);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('ÁREA RESTRITA · DIRETORIA · A.C.S.E.G.R.E.S. NOVO IMPÉRIO', titleStartX, 10.5);

  doc.setTextColor(...BRAND_COLORS.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.text(model.title, titleStartX, 17.5);

  doc.setTextColor(194, 192, 204);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(
    `Operador: ${model.operator}  ·  Base atualizada em: ${model.dataUpdatedAtLabel}`,
    titleStartX,
    23,
  );

  // Right emission badge
  const rightBoxW = 64;
  const rightBoxX = pageWidth - marginX - rightBoxW;
  doc.setFillColor(28, 28, 33);
  doc.setDrawColor(...BRAND_COLORS.cerulean);
  doc.setLineWidth(0.25);
  doc.roundedRect(rightBoxX, 6.2, rightBoxW, 17.4, 1.5, 1.5, 'FD');

  doc.setTextColor(...BRAND_COLORS.cerulean);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text('RELATÓRIO EMITIDO EM', rightBoxX + 3.5, 11);

  doc.setTextColor(...BRAND_COLORS.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(model.emittedAtLabel, rightBoxX + 3.5, 16.5);

  doc.setTextColor(194, 192, 204);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.3);
  doc.text(
    `${model.summary.ordersCount} de ${model.summary.totalOrdersInPeriod} pedidos listados`,
    rightBoxX + 3.5,
    21.2,
  );

  // ---- KPI Summary Strip (4 cards matching AdminDashboard) ----
  const kpiY = 32;
  const kpiGap = 4;
  const kpiCardW = (contentWidth - kpiGap * 3) / 4;
  const kpiCardH = 16.5;

  const statusBreakdownText = [
    `Pago: ${model.summary.statusCounts.PAID}`,
    `Reserva: ${model.summary.statusCounts.RESERVED}`,
    `Pend.: ${model.summary.statusCounts.PENDING}`,
    `Venc.: ${model.summary.statusCounts.OVERDUE}`,
  ].join(' · ');

  const kpiCards: Array<{ label: string; value: string; sub: string }> = [
    {
      label: 'PEDIDOS NO RELATÓRIO',
      value: `${model.summary.ordersCount}`,
      sub: `de ${model.summary.totalOrdersInPeriod} ativos no período`,
    },
    {
      label: 'FANTASIAS LISTADAS',
      value: `${model.summary.totalCostumes} unid.`,
      sub: 'Soma das fantasias nos pedidos filtrados',
    },
    {
      label: 'VALOR TOTAL FILTRADO',
      value: formatBrl(model.summary.totalAmountBrl),
      sub:
        model.summary.totalDiscountBrl > 0
          ? `${model.summary.couponsCount} cupom(ns) · -${formatBrl(model.summary.totalDiscountBrl)}`
          : 'Sem descontos aplicados na seleção',
    },
    {
      label: 'STATUS NA SELEÇÃO',
      value: `${model.summary.statusCounts.PAID} pago(s)`,
      sub: statusBreakdownText,
    },
  ];

  kpiCards.forEach((card, i) => {
    const x = marginX + i * (kpiCardW + kpiGap);
    doc.setFillColor(...BRAND_COLORS.alabaster);
    doc.setDrawColor(...BRAND_COLORS.border);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, kpiY, kpiCardW, kpiCardH, 1.5, 1.5, 'FD');

    doc.setTextColor(...BRAND_COLORS.inkMuted);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(card.label, x + 3, kpiY + 4.4);

    doc.setTextColor(...BRAND_COLORS.obsidian);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(card.value, x + 3, kpiY + 10.2);

    doc.setTextColor(...BRAND_COLORS.inkMuted);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.text(card.sub, x + 3, kpiY + 14.4, { maxWidth: kpiCardW - 6 });
  });

  // ---- Active Filters Bar ----
  const filtersY = kpiY + kpiCardH + 3.5;
  doc.setFillColor(...BRAND_COLORS.surfaceAlt);
  doc.setDrawColor(...BRAND_COLORS.border);
  doc.setLineWidth(0.25);
  const filterLines = doc.splitTextToSize(
    `Filtros aplicados: ${model.filtersLine}`,
    contentWidth - 6,
  ) as string[];
  const filtersBoxH = Math.max(7.5, filterLines.length * 3.8 + 3.4);
  doc.roundedRect(marginX, filtersY, contentWidth, filtersBoxH, 1.2, 1.2, 'FD');

  doc.setTextColor(...BRAND_COLORS.inkMuted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.text(filterLines, marginX + 3, filtersY + 4.8);

  // ---- Orders Table (exact order of filteredOrders) ----
  const tableStartY = filtersY + filtersBoxH + 4;

  autoTable(doc, {
    startY: tableStartY,
    margin: { top: 20, right: marginX, bottom: 16, left: marginX },
    tableWidth: contentWidth,
    rowPageBreak: 'avoid',
    head: [
      [
        '#',
        'Protocolo / Ref.',
        'Data / Hora',
        'Comprador',
        'CPF',
        'Pagamento',
        'Status',
        'Fantasias',
        'Valor',
      ],
    ],
    body: model.rows.map((row) => [
      String(row.index),
      row.protocolCell,
      row.dateCell,
      row.buyerCell,
      row.cpfCell,
      row.paymentCell,
      row.statusLabel,
      row.itemsCell,
      row.amountCell,
    ]),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.2,
      cellPadding: { top: 2.4, right: 2.2, bottom: 2.4, left: 2.2 },
      textColor: BRAND_COLORS.obsidian,
      lineColor: BRAND_COLORS.border,
      lineWidth: 0.2,
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: BRAND_COLORS.royal,
      textColor: BRAND_COLORS.white,
      fontStyle: 'bold',
      fontSize: 7.4,
      cellPadding: { top: 2.8, right: 2.2, bottom: 2.8, left: 2.2 },
    },
    alternateRowStyles: {
      fillColor: BRAND_COLORS.surfaceAlt,
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center', fontStyle: 'bold' },
      1: { cellWidth: 34 },
      2: { cellWidth: 25 },
      3: { cellWidth: 42 },
      4: { cellWidth: 24 },
      5: { cellWidth: 21 },
      6: { cellWidth: 25, halign: 'center' },
      7: { cellWidth: 66 },
      8: { cellWidth: 28, halign: 'right' },
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.column.index === 6) {
        const row = model.rows[hookData.row.index];
        if (row) {
          const palette = STATUS_CHIP_COLORS[row.status];
          hookData.cell.styles.fillColor = palette.bg;
          hookData.cell.styles.textColor = palette.text;
          hookData.cell.styles.fontStyle = 'bold';
        }
      }
      if (hookData.section === 'body' && hookData.column.index === 8) {
        hookData.cell.styles.fontStyle = 'bold';
      }
    },
    didDrawPage: (hookData) => {
      // Compact institutional header on pages 2+
      if (hookData.pageNumber > 1) {
        doc.setFillColor(...BRAND_COLORS.royal);
        doc.rect(0, 0, pageWidth, 2, 'F');
        doc.setFillColor(...BRAND_COLORS.obsidian);
        doc.rect(0, 2, pageWidth, 12.5, 'F');

        doc.setTextColor(...BRAND_COLORS.white);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.text(
          'A.C.S.E.G.R.E.S. Novo Império — Relatório de Pedidos de Fantasias 2027',
          marginX,
          9.6,
        );

        doc.setTextColor(194, 192, 204);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.text(
          `Emitido em ${model.emittedAtLabel} · Operador: ${model.operator}`,
          pageWidth - marginX,
          9.6,
          { align: 'right' },
        );
      }
    },
  });

  // ---- Page Footer on all pages with "Página X de Y" ----
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...BRAND_COLORS.border);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 11.5, pageWidth - marginX, pageHeight - 11.5);

    doc.setTextColor(...BRAND_COLORS.inkMuted);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.text(
      'A.C.S.E.G.R.E.S. Novo Império · Painel Administrativo de Fantasias 2027 · Uso interno da Diretoria',
      marginX,
      pageHeight - 7,
    );

    doc.setFont('helvetica', 'bold');
    doc.text(`Página ${page} de ${totalPages}`, pageWidth - marginX, pageHeight - 7, {
      align: 'right',
    });
  }

  doc.save(model.filename);
}
