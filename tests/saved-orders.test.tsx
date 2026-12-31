import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { App } from '../src/App';
import { CostumeCheckoutModal } from '../src/components/flows/CostumeCheckoutModal';
import {
  getCheckoutSession,
  listCheckoutSessions,
  storeCheckoutSession,
  type StoredCheckoutData,
} from '../src/utils/referral';

vi.mock('../src/utils/celebrate', () => ({
  fireImperialConfetti: vi.fn(),
}));

const originalFetch = globalThis.fetch;

class MockObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function savedOrder(overrides: Partial<StoredCheckoutData> = {}): StoredCheckoutData {
  return {
    orderId: 'order_1',
    protocol: 'NI2027-TESTE1',
    statusToken: 'tok_1',
    status: 'PAID',
    provider: 'asaas',
    method: 'PIX',
    amountBrl: 100,
    buyerName: 'Maria da Silva',
    items: [
      {
        alaId: 'ala-03',
        alaCode: 'ALA 03',
        alaTitle: 'Título na compra',
        size: 'G',
        unitPriceBrl: 100,
      },
    ],
    timestamp: Date.now(),
    ...overrides,
  };
}

function mockStatus(status: string, ok = true): void {
  globalThis.fetch = vi.fn(async (url: RequestInfo | URL) => ({
    ok: String(url).includes('/api/checkout/status') ? ok : false,
    status: ok ? 200 : 503,
    json: async () => ({ status, amountBrl: 100, method: 'PIX', provider: 'asaas' }),
  })) as unknown as typeof fetch;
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
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Pedido salvo no aparelho', () => {
  it('compra paga continua salva depois de fechar, sem CPF nem e-mail', async () => {
    globalThis.fetch = vi.fn(async (url: RequestInfo | URL) => ({
      ok: true,
      status: 200,
      json: async () =>
        String(url).includes('/create')
          ? {
              orderId: 'order_9',
              protocol: 'NI2027-NOVE99',
              statusToken: 'tok_9',
              provider: 'asaas',
              method: 'PIX',
              amountBrl: 200,
              status: 'PENDING',
              pixPayload: 'pix-copia-e-cola',
              expiresInMinutes: 30,
            }
          : { status: 'PAID', paidAt: '2026-12-26' },
    })) as unknown as typeof fetch;
    const onClose = vi.fn();
    render(<CostumeCheckoutModal isOpen initialAlaId="nos-do-morro" onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: /Avançar para Dados/ }));
    fireEvent.change(screen.getByLabelText(/seu nome completo/i), {
      target: { value: 'Maria da Silva' },
    });
    fireEvent.change(screen.getByLabelText(/cpf \(apenas números\)/i), {
      target: { value: '11144477735' },
    });
    fireEvent.change(screen.getByLabelText(/whatsapp com ddd/i), {
      target: { value: '27999990000' },
    });
    fireEvent.change(screen.getByLabelText(/e-mail/i), {
      target: { value: 'maria@teste.example' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Avançar para Pagamento/ }));
    fireEvent.click(screen.getByRole('button', { name: /Gerar Pix/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Verificar pagamento agora/ }));
    await screen.findByText(/Pagamento Confirmado!/);
    fireEvent.click(screen.getByRole('button', { name: /Concluir e Voltar ao Site/ }));

    expect(onClose).toHaveBeenCalled();
    const saved = getCheckoutSession('NI2027-NOVE99');
    expect(saved).toMatchObject({ status: 'PAID', amountBrl: 200 });
    expect(saved?.items).toHaveLength(1);
    expect(saved?.items[0].unitPriceBrl).toBe(200);
    const raw = JSON.stringify({ ...window.localStorage });
    expect(raw).toContain('NI2027-NOVE99');
    expect(raw).not.toMatch(/11144477735|111\.444\.777-35|maria@teste/);
  });

  it('comprovante mostra ala, tamanho e preço cobrados, não os do catálogo atual', async () => {
    storeCheckoutSession(savedOrder());
    mockStatus('PAID');
    render(<CostumeCheckoutModal isOpen initialProtocol="NI2027-TESTE1" onClose={vi.fn()} />);

    expect(await screen.findByText(/ALA 03 - Título na compra/)).toBeInTheDocument();
    expect(screen.getByText('G')).toBeInTheDocument();
    expect(screen.getAllByText(/R\$\s*100,00/)).toHaveLength(2);
    expect(screen.queryByText(/R\$\s*200,00/)).toBeNull();
  });

  it('comprovante pago abre mesmo quando a consulta falha', async () => {
    storeCheckoutSession(savedOrder());
    mockStatus('PAID', false);
    render(<CostumeCheckoutModal isOpen initialProtocol="NI2027-TESTE1" onClose={vi.fn()} />);

    expect(await screen.findByText(/Pagamento Confirmado!/)).toBeInTheDocument();
  });

  it('pedido estornado mostra o aviso e deixa de ser oferecido', async () => {
    storeCheckoutSession(savedOrder());
    mockStatus('CANCELLED');
    render(<CostumeCheckoutModal isOpen initialProtocol="NI2027-TESTE1" onClose={vi.fn()} />);

    expect(await screen.findByText(/cancelada ou estornada/)).toBeInTheDocument();
    await waitFor(() => expect(getCheckoutSession('NI2027-TESTE1')).toBeNull());
  });

  it('guarda até uma semana depois do desfile e apaga o registro vencido', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-26T12:00:00-03:00'));
    storeCheckoutSession(savedOrder({ timestamp: Date.now() }));

    vi.setSystemTime(new Date('2027-01-31T12:00:00-03:00'));
    expect(listCheckoutSessions()).toHaveLength(1);

    vi.setSystemTime(new Date('2027-02-07T00:00:00-03:00'));
    expect(listCheckoutSessions()).toHaveLength(0);
    expect(JSON.stringify({ ...window.localStorage })).not.toContain('NI2027-TESTE1');
  });

  it('ignora registro corrompido sem perder os demais', () => {
    window.localStorage.setItem('ni_checkout_NI2027-RUIM', '{"protocol":"NI2027-RUIM"}');
    window.localStorage.setItem('ni_checkout_NI2027-RUIM2', 'nao-e-json');
    storeCheckoutSession(savedOrder());
    expect(listCheckoutSessions().map((order) => order.protocol)).toEqual(['NI2027-TESTE1']);
  });
});

describe('Meu comprovante no site', () => {
  it('rodapé não oferece comprovante sem pedido salvo', () => {
    mockStatus('PENDING', false);
    render(<App />);
    expect(screen.queryByRole('button', { name: /Meu comprovante/ })).toBeNull();
  });

  it('rodapé abre o comprovante e remove do aparelho só após confirmar', async () => {
    storeCheckoutSession(savedOrder());
    mockStatus('PAID');
    render(<App />);
    const footer = within(screen.getByRole('contentinfo'));

    fireEvent.click(footer.getByRole('button', { name: /Meu comprovante/ }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(await dialog.findByText(/Título na compra/)).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('button', { name: /Concluir e Voltar ao Site/ }));

    fireEvent.click(footer.getByRole('button', { name: /Remover deste aparelho/ }));
    expect(getCheckoutSession('NI2027-TESTE1')).not.toBeNull();
    fireEvent.click(footer.getByRole('button', { name: /Sim, remover/ }));

    expect(getCheckoutSession('NI2027-TESTE1')).toBeNull();
    expect(footer.queryByRole('button', { name: /Meu comprovante/ })).toBeNull();
  });

  it('pedido ainda não pago aparece como pedido, não como comprovante', () => {
    storeCheckoutSession(savedOrder({ status: 'PENDING' }));
    mockStatus('PENDING');
    render(<App />);
    const footer = within(screen.getByRole('contentinfo'));
    expect(footer.getByRole('button', { name: /Meu pedido/ })).toBeInTheDocument();
    expect(footer.queryByRole('button', { name: /Meu comprovante/ })).toBeNull();
  });

  it('?pedido= sem pedido salvo explica o que fazer e oferece o WhatsApp', async () => {
    window.history.replaceState({}, '', '/?pedido=NI2027-OUTRO1');
    mockStatus('PENDING', false);
    render(<App />);

    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByRole('heading', { name: /Pedido não encontrado neste aparelho/ })).toBeInTheDocument();
    expect(dialog.getByRole('link', { name: /WhatsApp/ })).toHaveAttribute(
      'href',
      expect.stringContaining('NI2027-OUTRO1'),
    );
    await waitFor(() => expect(window.location.search).toBe(''));
  });

  it('?pedido= com texto que não é protocolo não repete o texto na tela nem no WhatsApp', async () => {
    window.history.replaceState({}, '', '/?pedido=pague-no-pix-falso');
    mockStatus('PENDING', false);
    render(<App />);

    const dialog = await screen.findByRole('dialog');
    expect(dialog.innerHTML).not.toContain('pague-no-pix-falso');
  });
});
