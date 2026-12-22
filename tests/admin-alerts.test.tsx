import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AdminApp } from '../src/admin/AdminApp';
import {
  createSampleOrder,
  createSampleOrdersReport,
  jsonResponse,
  mockAdminApi,
  stubBrowserApis,
} from './helpers/adminFixtures';

vi.mock('motion/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('motion/react')>();
  return { ...actual, useReducedMotion: () => true };
});

describe('avisos do painel', () => {
  beforeEach(stubBrowserApis);
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('mostra pedido pago sem estoque e avisa quando os dados estão incompletos', async () => {
    const report = createSampleOrdersReport();
    report.dataComplete = false;
    report.orders[0] = createSampleOrder({ stockIssue: 'SHORTAGE', paidAfterCancel: true });
    mockAdminApi({ '/api/admin/orders': () => jsonResponse(report) });
    render(<AdminApp />);

    expect(await screen.findByText('Pago sem estoque')).toBeInTheDocument();
    expect(screen.getByText('Pago após cancelamento')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Dados parciais');
  });

  it('não diz que deu certo quando o Asaas falhou, e deixa tentar de novo', async () => {
    const report = createSampleOrdersReport();
    const pending = createSampleOrder({
      orderId: 'ORD-9',
      protocol: 'NI-2027-ZZ99',
      status: 'PENDING',
      paidAt: undefined,
    });
    report.orders.push(pending);
    let asaasUp = false;
    const cancelRoute = vi.fn(() => {
      report.orders = report.orders.filter((order) => order.orderId !== 'ORD-9');
      report.cancelledOrders = [
        { ...pending, status: 'CANCELLED', chargeCancelPending: asaasUp ? undefined : true },
      ];
      return jsonResponse({
        orderId: 'ORD-9',
        protocol: 'NI-2027-ZZ99',
        status: 'CANCELLED',
        alreadyCancelled: asaasUp,
        chargeOutcome: asaasUp ? 'cancelled' : 'failed',
        stockReturnFailed: false,
        updatedAt: '2026-12-14T16:05:00.000Z',
      });
    });
    mockAdminApi({
      '/api/admin/orders': () => jsonResponse(report),
      '/api/admin/cancel-order': cancelRoute,
    });
    render(<AdminApp />);

    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar pedido NI-2027-ZZ99' }));
    fireEvent.click(screen.getByRole('button', { name: /^Confirmar$/ }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/ainda pode ser paga/);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    const cancelled = await screen.findByRole('region', {
      name: /^Tabela de transações canceladas/,
    });
    expect(within(cancelled).getByText('Cobrança ainda aberta')).toBeInTheDocument();

    asaasUp = true;
    fireEvent.click(within(cancelled).getByRole('button', { name: /Tentar de novo/ }));
    expect(await screen.findByRole('status')).toHaveTextContent('NI-2027-ZZ99 cancelado');
    expect(cancelRoute).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Cobrança ainda aberta')).not.toBeInTheDocument();
  });
});
