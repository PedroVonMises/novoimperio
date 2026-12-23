import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { App } from '../src/App';

vi.mock('../src/utils/celebrate', () => ({
  fireImperialConfetti: vi.fn(),
}));

const originalFetch = globalThis.fetch;

class MockObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeAll(() => {
  vi.stubGlobal('IntersectionObserver', MockObserver);
  vi.stubGlobal('ResizeObserver', MockObserver);
  vi.stubGlobal('scrollTo', vi.fn());
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

beforeEach(() => {
  document.body.innerHTML = '';
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/');
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('Fluxo de Link Mágico no App (Ala Amigos do Império — pausado)', () => {
  it('bloqueia ?acesso=<token> quando os links mágicos estão pausados, limpa a URL, não abre checkout e mantém a vitrine #alas sem a ala', async () => {
    window.history.replaceState({}, '', '/?acesso=ni70-amigos-imperio-2027-oficial');

    const fetchSpy = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    }));
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    render(<App />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /Link exclusivo indisponível/i })).toBeInTheDocument(),
    );

    expect(screen.getByText(/pausados no momento/i)).toBeInTheDocument();
    expect(screen.queryByText(/1\. Escolha o Tamanho — Amigos do Império/)).toBeNull();
    expect(window.location.search).toBe('');
    expect(
      fetchSpy.mock.calls.some(([url]) => String(url).includes('/api/checkout/magic-access')),
    ).toBe(false);

    const alasSection = document.getElementById('alas');
    expect(alasSection).not.toBeNull();
    expect(within(alasSection!).queryByText(/Amigos do Império/i)).toBeNull();
    expect(within(alasSection!).queryByText(/ALA AMIGOS/i)).toBeNull();
  });

  it('exibe aviso de pausa com CTA do WhatsApp oficial ao acessar /amigos-do-imperio sem abrir checkout', async () => {
    window.history.replaceState({}, '', '/amigos-do-imperio');

    render(<App />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /Link exclusivo indisponível/i })).toBeInTheDocument(),
    );
    expect(screen.getByText(/pausados no momento/i)).toBeInTheDocument();
    expect(screen.queryByText(/1\. Escolha o Tamanho — Amigos do Império/)).toBeNull();

    const waCta = screen.getByRole('link', { name: /Solicitar link no WhatsApp oficial/i });
    expect(waCta.getAttribute('href')).toMatch(/^https:\/\/wa\.me\//);
    expect(decodeURIComponent(waCta.getAttribute('href') ?? '')).toContain('Ala Amigos do Império');
  });

  it('não abre o checkout da Ala Amigos do Império via ?ala=amigos-do-imperio&checkout=1 sem ?acesso', async () => {
    window.history.replaceState({}, '', '/?ala=amigos-do-imperio&checkout=1');

    render(<App />);

    await waitFor(() => expect(document.getElementById('alas')).not.toBeNull());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByText(/1\. Escolha o Tamanho — Amigos do Império/)).toBeNull();
  });
});
