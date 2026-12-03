import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { CostumeCheckoutModal } from '../src/components/flows/CostumeCheckoutModal';

// canvas-confetti não roda com confiança no jsdom; o fluxo de checkout não depende dele.
vi.mock('../src/utils/celebrate', () => ({
  fireImperialConfetti: vi.fn(),
}));

const originalFetch = globalThis.fetch;

beforeEach(() => {
  document.body.innerHTML = '';
  window.localStorage.clear();
  window.sessionStorage.clear();
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('CostumeCheckoutModal (fluxo de compra da fantasia)', () => {
  it('renderiza a etapa 1: escolha da fantasia e tamanho', () => {
    render(<CostumeCheckoutModal isOpen onClose={vi.fn()} />);
    expect(screen.getByText(/1\. Escolha sua Fantasia e Tamanho/)).toBeInTheDocument();
    expect(screen.getByLabelText(/qual fantasia você deseja comprar/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'M', hidden: false })).toBeInTheDocument();
  });

  it('avança para a etapa de dados e depois para pagamento', () => {
    render(<CostumeCheckoutModal isOpen onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Avançar para Dados/ }));

    expect(screen.getByText(/2\. Seus Dados para Retirada/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/seu nome completo/i), {
      target: { value: 'Maria da Silva' },
    });
    fireEvent.change(screen.getByLabelText(/cpf \(apenas números\)/i), {
      target: { value: '11144477735' },
    });
    fireEvent.change(screen.getByLabelText(/whatsapp com ddd/i), {
      target: { value: '27999990000' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Avançar para Pagamento/ }));
    expect(screen.getByText(/3\. Escolha Como Prefere Pagar/)).toBeInTheDocument();
  });

  it('bloqueia o avanço com CPF inválido', () => {
    render(<CostumeCheckoutModal isOpen onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Avançar para Dados/ }));

    fireEvent.change(screen.getByLabelText(/seu nome completo/i), {
      target: { value: 'Maria da Silva' },
    });
    fireEvent.change(screen.getByLabelText(/cpf \(apenas números\)/i), {
      target: { value: '000.000.000-00' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Avançar para Pagamento/ }));

    expect(screen.getByText(/CPF inválido/)).toBeInTheDocument();
    expect(screen.getByText(/2\. Seus Dados para Retirada/)).toBeInTheDocument();
  });

  it('renderiza Pix, cartão (até 3×) e boleto com vencimento de 3 dias corridos', () => {
    render(<CostumeCheckoutModal isOpen onClose={vi.fn()} />);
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
    fireEvent.click(screen.getByRole('button', { name: /Avançar para Pagamento/ }));

    expect(screen.getByText(/3\. Escolha Como Prefere Pagar/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Pix: Aprovação na hora/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Cartão de Crédito \(1× a 3×\)/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Boleto Bancário/ })).toBeInTheDocument();
    expect(screen.getByText(/Vencimento em até 3 dias corridos/)).toBeInTheDocument();
  });

  it('gerar Pix em modo demo avança para a etapa 4 com QR code escaneável do protocolo', async () => {
    render(<CostumeCheckoutModal isOpen onClose={vi.fn()} />);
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
    fireEvent.click(screen.getByRole('button', { name: /Avançar para Pagamento/ }));

    // Sem servidor /api rodando no jsdom → fallback de demonstração (NI2027-DEMO....)
    fireEvent.click(screen.getByRole('button', { name: /Gerar Pix/ }));

    await waitFor(() =>
      expect(screen.getByText(/NI2027-DEMO\d{4}/)).toBeInTheDocument(),
    );
    await waitFor(() => expect(document.querySelector('svg')).not.toBeNull());
    const qr = document.querySelector('svg')!;
    expect(qr.getAttribute('viewBox')).toMatch(/^0 0 \d+ \d+$/);
    expect(screen.getByRole('button', { name: /Copiar Código Pix/ })).toBeInTheDocument();
  });

  it('confirmação do cartão em demonstração marca o pagamento como pago e mostra o comprovante', async () => {
    render(<CostumeCheckoutModal isOpen onClose={vi.fn()} />);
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
    fireEvent.click(screen.getByRole('button', { name: /Avançar para Pagamento/ }));

    fireEvent.click(screen.getByRole('radio', { name: /Cartão de Crédito \(1× a 3×\)/ }));
    fireEvent.click(screen.getByRole('button', { name: /Gerar Pagamento/ }));

    // O charge de demonstração é criado de forma assíncrona (fallback sem /api)
    await waitFor(() =>
      expect(screen.getByText(/Cobrança segura no Cartão/)).toBeInTheDocument(),
    );

    fireEvent.click(
      screen.getByRole('button', {
        name: /Confirmar Pagamento no Cartão \(Demonstração\)/,
      }),
    );

    await waitFor(() =>
      expect(screen.getByText(/Pagamento Confirmado!/)).toBeInTheDocument(),
    );
    expect(screen.getByText(/NI2027-DEMO\d{4}/)).toBeInTheDocument();
  });

  it('mantém o foco em #buyer-name ao digitar "Ana Maria" tecla por tecla sem abrir .discard-guard', () => {
    render(<CostumeCheckoutModal isOpen onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Avançar para Dados/ }));

    const nameInput = document.getElementById('buyer-name') as HTMLInputElement;
    expect(nameInput).not.toBeNull();
    nameInput.focus();
    expect(document.activeElement).toBe(nameInput);

    for (const ch of 'Ana Maria') {
      const active = document.activeElement as HTMLElement;
      fireEvent.keyDown(active, { key: ch });
      if (active === nameInput) {
        fireEvent.change(nameInput, { target: { value: nameInput.value + ch } });
      } else if (ch === ' ' && active.tagName === 'BUTTON') {
        fireEvent.click(active);
      }
      fireEvent.keyUp(active, { key: ch });
    }

    expect(document.activeElement).toBe(nameInput);
    expect(nameInput.value).toBe('Ana Maria');
    expect(document.querySelector('.discard-guard')).toBeNull();
  });

  it('renderiza QR base64 da Asaas no Pix e transiciona para comprovante ou aviso de cancelamento via polling', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let polledStatus = 'PAID';

    globalThis.fetch = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes('/api/checkout/create')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            orderId: 'order_asaas_pix_1',
            protocol: 'NI2027-ASAAS1',
            statusToken: 'tok_status_123',
            provider: 'asaas',
            method: 'PIX',
            amountBrl: 200,
            status: 'PENDING',
            pixPayload: '000201PIXASAAS',
            pixQrCodeBase64: 'iVBORw0KGgoAAAANSUhEUg==',
            expiresInMinutes: 30,
          }),
        };
      }
      if (u.includes('/api/checkout/status')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ status: polledStatus, paidAt: '2026-12-03' }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }) as unknown as typeof fetch;

    render(<CostumeCheckoutModal isOpen onClose={vi.fn()} />);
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
    fireEvent.click(screen.getByRole('button', { name: /Avançar para Pagamento/ }));
    fireEvent.click(screen.getByRole('button', { name: /Gerar Pix/ }));

    const qrImg = await screen.findByAltText(/Código QR Pix oficial/i);
    expect(qrImg).toHaveAttribute('src', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5100);
    });

    await waitFor(() =>
      expect(screen.getByText(/Pagamento Confirmado!/)).toBeInTheDocument(),
    );
    expect(screen.getByText(/NI2027-ASAAS1/)).toBeInTheDocument();

    // Segundo fluxo verificando polling -> CANCELLED
    polledStatus = 'CANCELLED';
    const onClose2 = vi.fn();
    render(<CostumeCheckoutModal isOpen onClose={onClose2} />);
    const advanceButtons = screen.getAllByRole('button', { name: /Avançar para Dados/ });
    fireEvent.click(advanceButtons[advanceButtons.length - 1]);
    const nameInputs = screen.getAllByLabelText(/seu nome completo/i);
    fireEvent.change(nameInputs[nameInputs.length - 1], { target: { value: 'João Souza' } });
    const cpfInputs = screen.getAllByLabelText(/cpf \(apenas números\)/i);
    fireEvent.change(cpfInputs[cpfInputs.length - 1], { target: { value: '11144477735' } });
    const waInputs = screen.getAllByLabelText(/whatsapp com ddd/i);
    fireEvent.change(waInputs[waInputs.length - 1], { target: { value: '27999990000' } });
    const toPayBtns = screen.getAllByRole('button', { name: /Avançar para Pagamento/ });
    fireEvent.click(toPayBtns[toPayBtns.length - 1]);
    const genPixBtns = screen.getAllByRole('button', { name: /Gerar Pix/ });
    fireEvent.click(genPixBtns[genPixBtns.length - 1]);

    await waitFor(() => expect(screen.getAllByAltText(/Código QR Pix oficial/i)).toHaveLength(1));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5100);
    });
    await waitFor(() =>
      expect(screen.getByText(/Esta cobrança foi cancelada ou estornada/i)).toBeInTheDocument(),
    );
  });

  it('renderiza linha digitável e link PDF no Boleto Asaas', async () => {
    globalThis.fetch = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes('/api/checkout/create')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            orderId: 'order_asaas_bol_1',
            protocol: 'NI2027-BOL99',
            statusToken: 'tok_bol_123',
            provider: 'asaas',
            method: 'BOLETO',
            amountBrl: 200,
            status: 'PENDING',
            boletoLine: '46191.11000 00000.202704 00000.123456 1 99990000020000',
            checkoutUrl: 'https://www.asaas.com/b/pdf/pay_bol_99',
            expiresInMinutes: 30,
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }) as unknown as typeof fetch;

    render(<CostumeCheckoutModal isOpen onClose={vi.fn()} />);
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
    fireEvent.click(screen.getByRole('button', { name: /Avançar para Pagamento/ }));

    fireEvent.click(screen.getByRole('radio', { name: /Boleto Bancário/ }));
    fireEvent.click(screen.getByRole('button', { name: /Gerar Boleto/ }));

    await waitFor(() =>
      expect(screen.getByText(/46191\.11000 00000\.202704 00000\.123456 1 99990000020000/)).toBeInTheDocument(),
    );
    const pdfLink = screen.getByRole('link', { name: /Abrir \/ Imprimir Boleto \(PDF\)/i });
    expect(pdfLink).toHaveAttribute('href', 'https://www.asaas.com/b/pdf/pay_bol_99');
  });
});
