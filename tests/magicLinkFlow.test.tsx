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

describe('Fluxo de Link Mágico no App (Ala Amigos do Império)', () => {
  it('valida ?acesso=<token>, limpa a URL, abre o checkout exclusivo da Ala Amigos do Império e mantém a vitrine #alas sem ela', async () => {
    window.history.replaceState({}, '', '/?acesso=token-valido-amigos');

    let receivedHeader: string | undefined;
    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/api/checkout/magic-access')) {
        receivedHeader = (init?.headers as Record<string, string> | undefined)?.['x-magic-token'];
        return {
          ok: true,
          status: 200,
          json: async () => ({ ok: true, alaId: 'amigos-do-imperio' }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }) as unknown as typeof fetch;

    render(<App />);

    await waitFor(
      () =>
        expect(screen.getByText(/1\. Escolha o Tamanho — Amigos do Império/)).toBeInTheDocument(),
      { timeout: 12_000 },
    );

    expect(receivedHeader).toBe('token-valido-amigos');
    expect(window.location.search).toBe('');

    const alasSection = document.getElementById('alas');
    expect(alasSection).not.toBeNull();
    expect(within(alasSection!).queryByText(/Amigos do Império/i)).toBeNull();
    expect(within(alasSection!).queryByText(/ALA AMIGOS/i)).toBeNull();
  });

  it('exibe aviso com CTA do WhatsApp oficial quando ?acesso é inválido (403) e não abre checkout', async () => {
    window.history.replaceState({}, '', '/?acesso=token-invalido');

    globalThis.fetch = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes('/api/checkout/magic-access')) {
        return {
          ok: false,
          status: 403,
          json: async () => ({
            ok: false,
            error: 'Link exclusivo inválido ou renovado. Solicite o link oficial pelo WhatsApp.',
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }) as unknown as typeof fetch;

    render(<App />);

    await waitFor(() =>
      expect(screen.getByRole('heading', { name: /Link exclusivo indisponível/i })).toBeInTheDocument(),
    );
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
