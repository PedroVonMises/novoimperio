import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AdminApp } from '../src/admin/AdminApp';
import { buildOrdersCsv, sanitizeCsvCell } from '../src/admin/csvExport';
import { formatDateTime } from '../src/admin/format';
import * as pdfReportModule from '../src/admin/pdfReport';
import {
  createSampleOrder,
  createSampleOrdersReport,
  jsonResponse,
  mockAdminApi,
} from './helpers/adminFixtures';

vi.mock('motion/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('motion/react')>();
  return { ...actual, useReducedMotion: () => true };
});

describe('csvExport sanitization and formatting', () => {
  it('neutralizes CSV Formula Injection payloads and escapes RFC-4180 delimiters', () => {
    expect(sanitizeCsvCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(sanitizeCsvCell('+cmd|/C calc')).toBe("'+cmd|/C calc");
    expect(sanitizeCsvCell('-1+1')).toBe("'-1+1");
    expect(sanitizeCsvCell('@evil')).toBe("'@evil");
    expect(sanitizeCsvCell('\tfoo')).toBe("'\tfoo");
    expect(sanitizeCsvCell('\rbar')).toBe(`"'\rbar"`);
    expect(sanitizeCsvCell('Nome, "Apelido"')).toBe('"Nome, ""Apelido"""');
  });

  it('includes UTF-8 BOM and respects maskCpf: true vs maskCpf: false', () => {
    const evilOrder = createSampleOrder({
      buyer: {
        name: '=HYPERLINK("http://evil.test","Click")',
        cpf: '52998224725',
        cpfFormatted: '529.982.247-25',
        cpfMasked: '***.***.247-25',
      },
    });

    const maskedCsv = buildOrdersCsv([evilOrder], { maskCpf: true });
    expect(maskedCsv.startsWith('\uFEFF')).toBe(true);
    expect(maskedCsv).toContain('***.***.247-25');
    expect(maskedCsv).not.toContain('529.982.247-25');
    expect(maskedCsv).toContain(`"'=HYPERLINK(""http://evil.test"",""Click"")"`);

    const unmaskedCsv = buildOrdersCsv([evilOrder], { maskCpf: false });
    expect(unmaskedCsv.startsWith('\uFEFF')).toBe(true);
    expect(unmaskedCsv).toContain('529.982.247-25');
    expect(unmaskedCsv).not.toContain('***.***.247-25');
  });
});

describe('pdfReport model generation', () => {
  it('preserves exact filtered order, includes all order fields, respects maskCpf and summarizes totals', () => {
    const report = createSampleOrdersReport();
    const reversedOrders = [...report.orders].reverse();

    const modelMasked = pdfReportModule.buildPdfReportModel(
      reversedOrders,
      {
        maskCpf: true,
        operator: 'Diretoria Financeira',
        dataUpdatedAt: report.generatedAt,
        totalOrdersInPeriod: 5,
        filters: {
          status: '',
          method: 'CREDIT_CARD',
          alaLabel: 'ALA 04 · Construindo Pontes',
          search: 'Carlos',
          sort: 'amount_asc',
        },
      },
      new Date('2026-12-21T15:00:00.000Z'),
    );

    expect(modelMasked.filename).toBe('novo-imperio-relatorio-pedidos-2026-12-21.pdf');
    expect(modelMasked.rows).toHaveLength(2);
    // Exact display order preserved
    expect(modelMasked.rows[0]?.index).toBe(1);
    expect(modelMasked.rows[0]?.protocolCell).toContain('NI-2027-C3D4');
    expect(modelMasked.rows[0]?.cpfCell).toBe('***.***.777-35');
    expect(modelMasked.rows[1]?.index).toBe(2);
    expect(modelMasked.rows[1]?.protocolCell).toContain('NI-2027-A1B2');
    expect(modelMasked.rows[1]?.protocolCell).toContain('Indicação: CARATOIRA');
    expect(modelMasked.rows[1]?.itemsCell).toContain('Mariana Costa');
    expect(modelMasked.rows[1]?.amountCell).toContain('Cupom IMPERIO20');
    expect(modelMasked.rows[1]?.cpfCell).toBe('***.***.247-25');

    expect(modelMasked.summary.ordersCount).toBe(2);
    expect(modelMasked.summary.totalOrdersInPeriod).toBe(5);
    expect(modelMasked.summary.totalCostumes).toBe(3);
    expect(modelMasked.summary.totalAmountBrl).toBe(580);
    expect(modelMasked.summary.totalDiscountBrl).toBe(20);
    expect(modelMasked.summary.couponsCount).toBe(1);
    expect(modelMasked.filtersLine).toContain('Ordenação: Menor valor');
    expect(modelMasked.filtersLine).toContain('CPFs: Ocultos');

    const modelUnmasked = pdfReportModule.buildPdfReportModel(reversedOrders, {
      maskCpf: false,
    });
    expect(modelUnmasked.rows[0]?.cpfCell).toBe('111.444.777-35');
    expect(modelUnmasked.rows[1]?.cpfCell).toBe('529.982.247-25');
  });
});

describe('data do pagamento e parcelas em todas as saídas', () => {
  const order = createSampleOrder({
    method: 'CREDIT_CARD',
    installments: 3,
    paidAt: '2026-12-22',
  });

  it('data sem hora aparece como o mesmo dia na tela, no PDF e no CSV', () => {
    expect(formatDateTime('2026-12-22')).toBe('22/12/2026');
    expect(formatDateTime('2026-12-22T15:35:00.000Z')).toMatch(/^22\/12\/2026,? 12:35$/);

    const pdf = pdfReportModule.buildPdfReportModel([order], { maskCpf: true });
    expect(pdf.rows[0]?.dateCell).toMatch(/Pago: 22\/12\/2026$/);
    expect(buildOrdersCsv([order], { maskCpf: true })).toContain(';22/12/2026;');
  });

  it('parcelas aparecem no PDF e no CSV; pedido antigo continua como Cartão', () => {
    const pdf = pdfReportModule.buildPdfReportModel([order], { maskCpf: true });
    expect(pdf.rows[0]?.paymentCell).toContain('Cartão 3x');
    expect(buildOrdersCsv([order], { maskCpf: true })).toContain(';Cartão 3x;');
    expect(
      buildOrdersCsv([createSampleOrder({ method: 'CREDIT_CARD' })], { maskCpf: true }),
    ).toContain(';Cartão;');
  });
});

describe('AdminApp login gate, error states, dashboard & logout flow', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/admin/');
    Element.prototype.scrollIntoView = vi.fn();
    class MockIntersectionObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
      takeRecords = vi.fn(() => []);
      readonly root = null;
      readonly rootMargin = '';
      readonly thresholds = [0];
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('shows login gate on 401 and displays 503 unavailability notice when server is unconfigured', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse({ authenticated: false, error: 'ADMIN_API_KEY ausente' }, 503),
    ) as unknown as typeof fetch;

    render(<AdminApp />);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(/ADMIN_API_KEY/i);
    expect(screen.getByRole('button', { name: /Entrar no Painel/i })).toBeDisabled();
  });

  it('displays backend 403 operator error message and 429 lockout countdown', async () => {
    let postAttempt = 0;
    globalThis.fetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        return jsonResponse({ authenticated: false }, 401);
      }
      postAttempt += 1;
      if (postAttempt === 1) {
        return jsonResponse(
          {
            authenticated: false,
            error: 'Operador nao autorizado para acesso ao painel administrativo.',
          },
          403,
        );
      }
      return jsonResponse(
        {
          error: 'Acesso temporariamente bloqueado.',
          retryAfterSeconds: 45,
        },
        429,
        { 'Retry-After': '45' },
      );
    }) as unknown as typeof fetch;

    render(<AdminApp />);

    const keyInput = await screen.findByLabelText(/Chave de Acesso Administrativa/i);
    fireEvent.change(keyInput, { target: { value: 'MinhaChaveSuperSecreta123!' } });
    fireEvent.click(screen.getByRole('button', { name: /Entrar no Painel/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Operador nao autorizado para acesso ao painel administrativo/i,
    );

    fireEvent.click(screen.getByRole('button', { name: /Entrar no Painel/i }));
    const lockoutAlert = await screen.findByRole('alert');
    expect(lockoutAlert).toHaveTextContent(/45s/i);
    expect(screen.getByRole('button', { name: /Aguarde 45s/i })).toBeDisabled();
  });

  it('logs in without storing key, renders KPIs/charts/table, toggles CPF mask, expands details, and logs out via DELETE', async () => {
    const report = createSampleOrdersReport();
    let deleteCalled = false;

    globalThis.fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
      const target = String(url);
      const method = init?.method ?? 'GET';

      if (target.startsWith('/api/admin/auth')) {
        if (method === 'GET') {
          return jsonResponse({ authenticated: false }, 401);
        }
        if (method === 'POST') {
          return jsonResponse({
            authenticated: true,
            operator: 'Diretoria Financeira',
            expiresAt: '2026-12-14T18:00:00.000Z',
          });
        }
        if (method === 'DELETE') {
          deleteCalled = true;
          return jsonResponse({ authenticated: false });
        }
      }

      if (target.startsWith('/api/admin/orders')) {
        return jsonResponse(report);
      }

      return jsonResponse({ error: 'Not found' }, 404);
    }) as unknown as typeof fetch;

    render(<AdminApp />);

    const secretKey = 'ChaveAdministrativaUltraSecreta2027!';
    const opInput = await screen.findByLabelText(/Operador/i);
    const keyInput = screen.getByLabelText(/Chave de Acesso Administrativa/i);
    fireEvent.change(opInput, { target: { value: 'Diretoria Financeira' } });
    fireEvent.change(keyInput, { target: { value: secretKey } });
    fireEvent.click(screen.getByRole('button', { name: /Entrar no Painel/i }));

    // Dashboard rendered with 4 KPIs, charts, and orders table
    expect(await screen.findByRole('heading', { name: /Pedidos de Fantasias 2027/i })).toBeInTheDocument();
    expect(await screen.findByText('Maria Helena Santos')).toBeInTheDocument();
    expect(screen.queryByText('Receita Confirmada')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'Resumo' }));
    expect(await screen.findByText('Receita Confirmada')).toBeInTheDocument();
    expect(screen.getByText('Pedidos Ativos / Pagos')).toBeInTheDocument();
    expect(screen.getByText('Fantasias Vendidas')).toBeInTheDocument();
    expect(screen.getByText(/Ticket Médio/i)).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: /Por Forma de Pagamento/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Por Status do Pedido/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Evolução Diária de Vendas/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Desempenho & Estoque por Ala/i })).toBeInTheDocument();

    // Never persisted accessKey in localStorage or sessionStorage
    expect(JSON.stringify(localStorage)).not.toContain(secretKey);
    expect(JSON.stringify(sessionStorage)).not.toContain(secretKey);

    // O status escolhido no Resumo abre a lista já filtrada
    fireEvent.click(screen.getByRole('button', { name: /^Pendente/ }));
    expect(await screen.findByText('Carlos Eduardo Lima')).toBeInTheDocument();
    expect(screen.queryByText('Maria Helena Santos')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Limpar filtros/i }));

    // CPFs start masked; releasing "Ocultar CPFs" shows them
    expect(screen.getByText('Maria Helena Santos')).toBeInTheDocument();
    const cpfToggle = screen.getByRole('button', { name: /Ocultar CPFs/i });
    expect(cpfToggle).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('***.***.247-25')).toBeInTheDocument();
    expect(screen.getByText('***.***.777-35')).toBeInTheDocument();
    expect(screen.queryByText('529.982.247-25')).not.toBeInTheDocument();
    fireEvent.click(cpfToggle);
    expect(cpfToggle).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('529.982.247-25')).toBeInTheDocument();
    expect(screen.getByText('111.444.777-35')).toBeInTheDocument();

    // Expand order row details
    const detailButtons = screen.getAllByRole('button', { name: /Detalhes/i });
    expect(detailButtons[0]).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(detailButtons[0]);
    expect(detailButtons[0]).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Componente: Mariana Costa/i)).toBeInTheDocument();

    // Logout calls DELETE /api/admin/auth and returns to login gate
    fireEvent.click(screen.getByRole('button', { name: /^Sair$/i }));
    await waitFor(() => {
      expect(deleteCalled).toBe(true);
      expect(screen.getByRole('heading', { name: /Painel Administrativo de Pedidos/i })).toBeInTheDocument();
    });
  });

  it('shows Cancelar on unpaid orders, confirms before cancelling, refreshes and lists cancelled orders separately', async () => {
    const report = createSampleOrdersReport();
    const pendingOrder = createSampleOrder({
      orderId: 'NI-2027-ORD-03',
      protocol: 'NI-2027-E5F6',
      provider: 'asaas',
      method: 'PIX',
      status: 'PENDING',
      amountBrl: 200,
      subtotalBrl: 200,
      discountBrl: 0,
      couponCode: undefined,
      totalQuantity: 1,
      paidAt: undefined,
      buyer: {
        name: 'João Pedro',
        cpf: '39053344705',
        cpfFormatted: '390.533.447-05',
        cpfMasked: '***.***.447-05',
        whatsapp: '27993334444',
      },
    });
    const previousCancelled = createSampleOrder({
      orderId: 'NI-2027-ORD-04',
      protocol: 'NI-2027-G7H8',
      provider: 'infinitepay',
      method: 'CREDIT_CARD',
      status: 'CANCELLED',
      amountBrl: 200,
      subtotalBrl: 200,
      discountBrl: 0,
      couponCode: undefined,
      totalQuantity: 1,
      paidAt: undefined,
      buyer: {
        name: 'Ana Paula',
        cpf: '11144477735',
        cpfFormatted: '111.444.777-35',
        cpfMasked: '***.***.777-35',
        whatsapp: '27992223333',
      },
    });
    report.orders = [...report.orders, pendingOrder];
    report.cancelledOrders = [previousCancelled];
    report.summary.totalOrders = 4;
    report.summary.filteredOrders = 3;
    report.summary.cancelledFilteredOrders = 1;
    report.summary.activeOrders = 3;
    report.summary.pendingOrders = 1;

    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    globalThis.fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
      const target = String(url);
      const method = init?.method ?? 'GET';
      if (target.startsWith('/api/admin/auth')) {
        return jsonResponse({
          authenticated: true,
          operator: 'Diretoria',
          expiresAt: '2026-12-14T18:00:00.000Z',
        });
      }
      if (target.startsWith('/api/admin/orders')) {
        calls.push({ url: target, method });
        return jsonResponse(report);
      }
      if (target.startsWith('/api/admin/cancel-order')) {
        const payload = JSON.parse(String(init?.body ?? '{}')) as { orderId?: string };
        calls.push({ url: target, method, body: payload });
        // Simulate the server moving the order from the active list to the cancelled list.
        report.orders = report.orders.filter((order) => order.orderId !== payload.orderId);
        report.cancelledOrders = [...report.cancelledOrders, { ...pendingOrder, status: 'CANCELLED' }];
        report.summary.filteredOrders = 2;
        report.summary.cancelledFilteredOrders = 2;
        report.summary.activeOrders = 2;
        report.summary.pendingOrders = 0;
        report.summary.cancelledOrders = 2;
        return jsonResponse({
          orderId: pendingOrder.orderId,
          protocol: pendingOrder.protocol,
          status: 'CANCELLED',
          alreadyCancelled: false,
          providerCancelled: true,
          reservationReleased: false,
          updatedAt: '2026-12-14T16:05:00.000Z',
        });
      }
      return jsonResponse({ error: 'Not found' }, 404);
    }) as unknown as typeof fetch;

    render(<AdminApp />);

    expect(
      await screen.findByRole('heading', { name: /Pedidos de Fantasias 2027/i }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Maria Helena Santos')).toBeInTheDocument();

    // Cancelled transactions live in a separate section, apart from the active table.
    const cancelledRegion = await screen.findByRole('region', {
      name: /Tabela de transações canceladas/i,
    });
    expect(within(cancelledRegion).getByText('NI-2027-G7H8')).toBeInTheDocument();
    expect(within(cancelledRegion).queryByText('NI-2027-E5F6')).not.toBeInTheDocument();

    // Paid orders and already cancelled orders do not offer the cancel action.
    expect(
      screen.queryByRole('button', { name: 'Cancelar pedido NI-2027-A1B2' }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Cancelar pedido NI-2027-G7H8' }),
    ).not.toBeInTheDocument();

    const cancelButton = screen.getByRole('button', { name: 'Cancelar pedido NI-2027-E5F6' });
    expect(cancelButton).toHaveTextContent('Cancelar');
    fireEvent.click(cancelButton);

    // Two-step confirmation before persisting the cancellation.
    expect(calls.some((call) => call.url.includes('/api/admin/cancel-order'))).toBe(false);
    expect(screen.getByText('Cancelar este pedido?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Confirmar$/ }));

    await waitFor(() => {
      expect(calls.some((call) => call.url.includes('/api/admin/cancel-order'))).toBe(true);
    });
    const cancelCall = calls.find((call) => call.url.includes('/api/admin/cancel-order'));
    expect(cancelCall?.method).toBe('POST');
    expect(cancelCall?.body).toEqual({ orderId: 'NI-2027-ORD-03' });

    // Success notice + automatic refresh moving the order to the cancelled section.
    expect(await screen.findByRole('status')).toHaveTextContent(/NI-2027-E5F6/);
    await waitFor(() => {
      const updatedRegion = screen.getByRole('region', {
        name: /Tabela de transações canceladas/i,
      });
      expect(within(updatedRegion).getByText('NI-2027-E5F6')).toBeInTheDocument();
      expect(
        screen.queryByRole('button', { name: 'Cancelar pedido NI-2027-E5F6' }),
      ).not.toBeInTheDocument();
    });
    expect(calls.filter((call) => call.url.startsWith('/api/admin/orders')).length).toBeGreaterThanOrEqual(2);
  });

  it.each([
    ['#producao', 'Produção'],
    ['#endereco-que-nao-existe', 'Pedidos'],
  ])('abre a tela do endereço %s', async (hash, label) => {
    window.history.replaceState(null, '', `/admin/${hash}`);
    mockAdminApi({ '/api/admin/orders': () => jsonResponse(createSampleOrdersReport()) });
    render(<AdminApp />);
    expect(await screen.findByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
  });

  it('o menu conta os mesmos pedidos que a tela "Precisa de atenção", mesmo com período escolhido', async () => {
    const report = createSampleOrdersReport();
    report.orders[0] = createSampleOrder({ stockIssue: 'SHORTAGE' });
    mockAdminApi({
      '/api/admin/orders': (_init, url) =>
        jsonResponse(url.includes('from=') ? { ...report, orders: [] } : report),
    });
    render(<AdminApp />);
    const link = await screen.findByRole('link', { name: 'Precisa de atenção 2 pedidos' });

    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-12-25' } });
    expect(await screen.findByText(/Nenhum pedido/)).toBeInTheDocument();
    expect(link).toHaveAccessibleName('Precisa de atenção 2 pedidos');

    fireEvent.click(link);
    expect(await screen.findByText('2 pedidos.')).toBeInTheDocument();
  });

  it('exports the currently filtered and ordered list as PDF', async () => {
    const report = createSampleOrdersReport();
    const downloadSpy = vi
      .spyOn(pdfReportModule, 'downloadOrdersPdfReport')
      .mockResolvedValue(undefined);

    globalThis.fetch = vi.fn(async (url: unknown) => {
      const target = String(url);
      if (target.startsWith('/api/admin/auth')) {
        return jsonResponse({
          authenticated: true,
          operator: 'Diretoria',
          expiresAt: '2026-12-14T18:00:00.000Z',
        });
      }
      if (target.startsWith('/api/admin/orders')) {
        return jsonResponse(report);
      }
      return jsonResponse({ error: 'Not found' }, 404);
    }) as unknown as typeof fetch;

    render(<AdminApp />);

    expect(
      await screen.findByRole('heading', { name: /Pedidos de Fantasias 2027/i }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Maria Helena Santos')).toBeInTheDocument();

    const exportBtn = screen.getByRole('button', { name: /Exportar relatório/i });
    expect(exportBtn).toBeEnabled();

    // Sort by lowest amount first (order2 R$200 before order1 R$380); CPFs are masked by default
    fireEvent.change(screen.getByLabelText('Ordenação'), { target: { value: 'amount_asc' } });
    fireEvent.click(exportBtn);

    await waitFor(() => {
      expect(downloadSpy).toHaveBeenCalledTimes(1);
    });

    const [exportedOrders, exportedOptions] = downloadSpy.mock.calls[0]!;
    expect(exportedOrders.map((o) => o.protocol)).toEqual(['NI-2027-C3D4', 'NI-2027-A1B2']);
    expect(exportedOptions.maskCpf).toBe(true);
    expect(exportedOptions.filters?.sort).toBe('amount_asc');
  });
});
