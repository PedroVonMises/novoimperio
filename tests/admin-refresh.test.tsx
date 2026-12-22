import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AdminApp } from '../src/admin/AdminApp';
import type { AdminOrdersResponseDto } from '../src/admin/types';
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

function reportFor(name: string): AdminOrdersResponseDto {
  const report = createSampleOrdersReport();
  const sample = createSampleOrder();
  report.orders = [{ ...sample, buyer: { ...sample.buyer, name } }];
  return report;
}

const flush = () => act(async () => vi.advanceTimersByTimeAsync(0));

describe('atualização dos pedidos', () => {
  let visibility: DocumentVisibilityState = 'visible';

  beforeEach(() => {
    stubBrowserApis();
    vi.useFakeTimers();
    visibility = 'visible';
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('busca de novo a cada minuto só com a aba visível, sem perder a busca digitada', async () => {
    let name = 'Primeira Versão';
    const orders = vi.fn(() => jsonResponse(reportFor(name)));
    mockAdminApi({ '/api/admin/orders': orders });
    render(<AdminApp />);
    await flush();
    await flush();
    expect(screen.getByText('Primeira Versão')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Buscar pedido'), { target: { value: 'versao' } });

    name = 'Segunda Versão';
    visibility = 'hidden';
    await act(async () => vi.advanceTimersByTimeAsync(180_000));
    expect(orders).toHaveBeenCalledTimes(1);

    visibility = 'visible';
    fireEvent(document, new Event('visibilitychange'));
    await flush();
    expect(orders).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Segunda Versão')).toBeInTheDocument();
    expect(screen.getByLabelText('Buscar pedido')).toHaveValue('versao');

    await act(async () => vi.advanceTimersByTimeAsync(120_000));
    expect(orders.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it('descarta a resposta atrasada do período anterior', async () => {
    const pending: Array<{ url: string; resolve: (response: Response) => void }> = [];
    mockAdminApi({
      '/api/admin/orders': (_init, url) =>
        new Promise<Response>((resolve) => pending.push({ url, resolve })),
    });
    render(<AdminApp />);
    await flush();
    pending[0].resolve(jsonResponse(reportFor('Inicial')));
    await flush();

    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-12-01' } });
    fireEvent.change(screen.getByLabelText('De'), { target: { value: '2026-12-10' } });
    expect(pending).toHaveLength(3);
    pending[2].resolve(jsonResponse(reportFor('Período Novo')));
    await flush();
    pending[1].resolve(jsonResponse(reportFor('Período Antigo')));
    await flush();

    expect(screen.getByText('Período Novo')).toBeInTheDocument();
    expect(screen.queryByText('Período Antigo')).not.toBeInTheDocument();
  });
});
