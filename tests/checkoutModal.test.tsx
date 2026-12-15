import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { CostumeCheckoutModal } from '../src/components/flows/CostumeCheckoutModal';
import { storeCheckoutSession } from '../src/utils/referral';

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

  it('renderiza Pix, Cartão de Crédito/Débito (até 3×) e Dinheiro (na retirada), sem opção antiga', () => {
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
    expect(screen.getByRole('radio', { name: /Cartão de Crédito\/Débito \(1× a 3×\)/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Dinheiro \(na retirada na quadra\)/ })).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(['bol', 'eto'].join(''), 'i'))).toBeNull();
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

    fireEvent.click(screen.getByRole('radio', { name: /Cartão de Crédito\/Débito \(1× a 3×\)/ }));
    fireEvent.click(screen.getByRole('button', { name: /Gerar Pagamento/ }));

    // O charge de demonstração é criado de forma assíncrona (fallback sem /api)
    await waitFor(() =>
      expect(screen.getByText(/Cobrança segura no Cartão de Crédito\/Débito/)).toBeInTheDocument(),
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

  it('confirma reserva em Dinheiro (na retirada) exibindo comprovante de reserva com QR escaneável', async () => {
    globalThis.fetch = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes('/api/checkout/create')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            orderId: 'order_cash_99',
            protocol: 'NI2027-CASH99',
            statusToken: 'tok_cash_123',
            provider: 'quadra',
            method: 'CASH',
            amountBrl: 200,
            status: 'RESERVED',
            expiresInMinutes: 0,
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

    fireEvent.click(screen.getByRole('radio', { name: /Dinheiro \(na retirada na quadra\)/ }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Reserva \(Dinheiro\)/ }));

    await waitFor(() => expect(screen.getByText(/Reserva Confirmada!/)).toBeInTheDocument());
    expect(screen.getByText(/Valor a pagar em dinheiro na retirada/i)).toBeInTheDocument();
    expect(screen.getByText(/NI2027-CASH99/)).toBeInTheDocument();
    expect(document.querySelector('svg')).not.toBeNull();
  });

  it('oculta Amigos do Império do checkout e faz fallback seguro quando initialAlaId="amigos-do-imperio"', () => {
    render(<CostumeCheckoutModal isOpen initialAlaId="amigos-do-imperio" onClose={vi.fn()} />);

    const select = screen.getByLabelText(/qual fantasia você deseja comprar/i) as HTMLSelectElement;
    const optionValues = Array.from(select.options).map((opt) => opt.value);
    expect(optionValues).not.toContain('amigos-do-imperio');
    expect(select.value).toBe('migrantes-da-esperanca');

    expect(screen.queryByRole('button', { name: 'PP' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'P' })).toBeNull();
    for (const size of ['M', 'G', 'GG', 'EXG']) {
      expect(screen.getByRole('button', { name: size })).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'M' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('aplica cupom OBRIGADO25 na Etapa 1 em ala numerada, persiste na Etapa 3 e envia no POST /api/checkout/create', async () => {
    let sentBody: Record<string, unknown> | undefined;
    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/api/checkout/create')) {
        sentBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            orderId: 'order_cupom_1',
            protocol: 'NI2027-CUPOM1',
            statusToken: 'tok_cupom_1',
            provider: 'asaas',
            method: 'PIX',
            amountBrl: 175,
            subtotalBrl: 200,
            discountBrl: 25,
            couponCode: 'OBRIGADO25',
            status: 'PENDING',
            pixPayload: '000201PIXCUPOM',
            expiresInMinutes: 30,
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }) as unknown as typeof fetch;

    render(<CostumeCheckoutModal isOpen initialAlaId="olodum" onClose={vi.fn()} />);

    const couponInput = screen.getByLabelText(/cupom de desconto/i);
    fireEvent.change(couponInput, { target: { value: '  obrigado25 ' } });
    fireEvent.click(screen.getByRole('button', { name: /^Aplicar$/i }));

    expect(screen.getByRole('status')).toHaveTextContent(/OBRIGADO25/);
    expect(screen.getByText(/Total a pagar \(1 fantasia\):.*R\$\s*175,00/)).toBeInTheDocument();

    // Advance to Step 2 and Step 3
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

    expect(screen.getByText(/Total \(1 fantasia\):.*R\$\s*175,00/)).toBeInTheDocument();

    // Card installments reflect R$ 175,00
    fireEvent.click(screen.getByRole('radio', { name: /Cartão de Crédito\/Débito/ }));
    expect(screen.getByRole('option', { name: /1× de R\$\s*175,00/ })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /2× de R\$\s*87,50/ })).toBeInTheDocument();

    // Back to Pix and generate charge
    fireEvent.click(screen.getByRole('radio', { name: /Pix: Aprovação na hora/ }));
    fireEvent.click(screen.getByRole('button', { name: /Gerar Pix/ }));

    await waitFor(() => expect(screen.getByText(/NI2027-CUPOM1/)).toBeInTheDocument());
    expect(sentBody?.couponCode).toBe('OBRIGADO25');
  });

  it('aplica desconto fixo de R$ 25 com 2 alas numeradas no carrinho e permite remover o cupom', () => {
    render(<CostumeCheckoutModal isOpen initialAlaId="olodum" onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /Adicionar outra fantasia/i }));
    expect(screen.getByText(/Total a pagar \(2 fantasias\):.*R\$\s*400,00/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/cupom de desconto/i), {
      target: { value: 'OBRIGADO25' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Aplicar$/i }));

    expect(screen.getByText(/Total a pagar \(2 fantasias\):.*R\$\s*375,00/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Remover cupom de desconto/i }));
    expect(screen.getByText(/Total a pagar \(2 fantasias\):.*R\$\s*400,00/)).toBeInTheDocument();
  });

  it('rejeita cupom inválido exibindo alerta e mantendo o valor original', () => {
    render(<CostumeCheckoutModal isOpen initialAlaId="olodum" onClose={vi.fn()} />);

    fireEvent.change(screen.getByLabelText(/cupom de desconto/i), {
      target: { value: 'CUPOMFAKE' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Aplicar$/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/Cupom de desconto inválido/i);
    expect(screen.getByText(/Total a pagar \(1 fantasia\):.*R\$\s*200,00/)).toBeInTheDocument();
  });

  it('permite aplicar OBRIGADO25 diretamente na Etapa 3 (Resumo e Pagamento)', () => {
    render(<CostumeCheckoutModal isOpen initialAlaId="olodum" onClose={vi.fn()} />);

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

    expect(screen.getByText(/Total \(1 fantasia\):.*R\$\s*200,00/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/cupom de desconto/i), {
      target: { value: 'OBRIGADO25' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Aplicar$/i }));

    expect(screen.getByText(/Total \(1 fantasia\):.*R\$\s*175,00/)).toBeInTheDocument();
  });

  it('permite verificar Pix manualmente ("Já fiz o Pix") e exibe banner "Pix recebido e confirmado!" quando pago', async () => {
    let statusResponse = 'PENDING';
    globalThis.fetch = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes('/api/checkout/create')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            orderId: 'order_pix_manual_1',
            protocol: 'NI2027-PIXMAN1',
            statusToken: 'tok_pix_manual',
            provider: 'asaas',
            method: 'PIX',
            amountBrl: 200,
            status: 'PENDING',
            pixPayload: '000201PIXMANUAL',
            expiresInMinutes: 30,
          }),
        };
      }
      if (u.includes('/api/checkout/status')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ status: statusResponse, paidAt: '2026-12-07' }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }) as unknown as typeof fetch;

    render(<CostumeCheckoutModal isOpen initialAlaId="olodum" onClose={vi.fn()} />);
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

    const verifyBtn = await screen.findByRole('button', {
      name: /Já fiz o Pix — Verificar pagamento agora/i,
    });
    fireEvent.click(verifyBtn);

    await waitFor(() =>
      expect(screen.getByText(/Pagamento ainda não confirmado pelo banco/i)).toBeInTheDocument(),
    );

    // Now bank confirms Pix -> manual click immediately transitions to PAID banner + voucher
    statusResponse = 'PAID';
    fireEvent.click(
      screen.getByRole('button', { name: /Já fiz o Pix — Verificar pagamento agora/i }),
    );

    await waitFor(() =>
      expect(screen.getByText(/Pix recebido e confirmado!/i)).toBeInTheDocument(),
    );
    expect(screen.getByText(/NI2027-PIXMAN1/)).toBeInTheDocument();
  });

  it('verifica status imediatamente ao retornar para a aba (visibilitychange) confirmando o Pix', async () => {
    globalThis.fetch = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes('/api/checkout/create')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            orderId: 'order_pix_vis_1',
            protocol: 'NI2027-PIXVIS1',
            statusToken: 'tok_pix_vis',
            provider: 'asaas',
            method: 'PIX',
            amountBrl: 200,
            status: 'PENDING',
            pixPayload: '000201PIXVIS',
            expiresInMinutes: 30,
          }),
        };
      }
      if (u.includes('/api/checkout/status')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ status: 'PAID', paidAt: '2026-12-07' }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }) as unknown as typeof fetch;

    render(<CostumeCheckoutModal isOpen initialAlaId="olodum" onClose={vi.fn()} />);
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

    await screen.findByRole('button', { name: /Já fiz o Pix — Verificar pagamento agora/i });

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });
    fireEvent(document, new Event('visibilitychange'));

    await waitFor(() =>
      expect(screen.getByText(/Pix recebido e confirmado!/i)).toBeInTheDocument(),
    );
    expect(screen.getByText(/NI2027-PIXVIS1/)).toBeInTheDocument();
  });

  it('modo link mágico: exibe prévia da Ala Amigos do Império, oculta select da loja, oferece tamanhos PP-EXG e envia x-magic-token em Pix, Cartão e Dinheiro', async () => {
    const sentRequests: Array<{ headers?: Record<string, string>; body: Record<string, unknown> }> = [];
    globalThis.fetch = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      if (u.includes('/api/checkout/create')) {
        const parsed = JSON.parse(String(init?.body)) as Record<string, unknown>;
        sentRequests.push({
          headers: init?.headers as Record<string, string>,
          body: parsed,
        });
        const method = parsed.paymentMethod as 'PIX' | 'CREDIT_CARD' | 'CASH';
        return {
          ok: true,
          status: 200,
          json: async () => ({
            orderId: `order_magic_${method}`,
            protocol: `NI2027-MGC${method}`,
            statusToken: 'tok_magic_1',
            provider: method === 'CASH' ? 'quadra' : 'asaas',
            method,
            amountBrl: method === 'PIX' ? 360 : 180,
            status: method === 'CASH' ? 'RESERVED' : 'PENDING',
            pixPayload: method === 'PIX' ? '000201PIXMAGIC' : undefined,
            checkoutUrl:
              method === 'CASH' ? undefined : `https://sandbox.asaas.com/i/magic_${method}`,
            expiresInMinutes: method === 'CASH' ? 0 : 30,
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    }) as unknown as typeof fetch;

    const { unmount } = render(
      <CostumeCheckoutModal
        isOpen
        initialAlaId="amigos-do-imperio"
        magicAccessToken="token-magico-teste"
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText(/1\. Escolha o Tamanho — Amigos do Império/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/qual fantasia você deseja comprar/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'Ilustração' })).toHaveClass('magic-ala-preview__tab-btn');
    expect(screen.getByRole('button', { name: 'Frente' })).toHaveClass('magic-ala-preview__tab-btn');
    expect(screen.getByRole('button', { name: 'Verso' })).toHaveClass('magic-ala-preview__tab-btn');

    for (const size of ['PP', 'P', 'M', 'G', 'GG', 'EXG']) {
      expect(screen.getByRole('button', { name: size })).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole('button', { name: 'PP' }));
    expect(screen.getByText(/Total a pagar \(1 fantasia\):.*R\$\s*180,00/)).toBeInTheDocument();

    // OBRIGADO25 rejected cleanly
    fireEvent.change(screen.getByLabelText(/cupom de desconto/i), {
      target: { value: 'OBRIGADO25' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Aplicar$/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Amigos do Império/i);
    expect(screen.getByText(/Total a pagar \(1 fantasia\):.*R\$\s*180,00/)).toBeInTheDocument();

    // Add 2nd Amigos do Império costume -> R$ 360,00
    fireEvent.click(screen.getByRole('button', { name: /Adicionar outra fantasia/i }));
    expect(screen.getByText(/Total a pagar \(2 fantasias\):.*R\$\s*360,00/)).toBeInTheDocument();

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

    // Generate PIX charge
    fireEvent.click(screen.getByRole('button', { name: /Gerar Pix/ }));
    await waitFor(() => expect(screen.getByText(/NI2027-MGCPIX/)).toBeInTheDocument());
    expect(screen.getByRole('link', { name: /Abrir fatura segura no gateway/i })).toHaveAttribute(
      'href',
      'https://sandbox.asaas.com/i/magic_PIX',
    );
    expect(sentRequests[0].headers?.['x-magic-token']).toBe('token-magico-teste');
    expect(sentRequests[0].body.alaId).toBe('amigos-do-imperio');
    unmount();

    // Credit Card 3x via magic link
    const cardRender = render(
      <CostumeCheckoutModal
        isOpen
        initialAlaId="amigos-do-imperio"
        magicAccessToken="token-magico-teste"
        onClose={vi.fn()}
      />,
    );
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
    fireEvent.click(screen.getByRole('radio', { name: /Cartão de Crédito\/Débito \(1× a 3×\)/ }));
    expect(screen.getByRole('option', { name: /3× de R\$\s*60,00/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/quantas vezes no cartão/i), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: /Gerar Pagamento/ }));
    await waitFor(() =>
      expect(screen.getByRole('link', { name: /Abrir Tela Segura de Cartão/i })).toHaveAttribute(
        'href',
        'https://sandbox.asaas.com/i/magic_CREDIT_CARD',
      ),
    );
    expect(sentRequests[1].headers?.['x-magic-token']).toBe('token-magico-teste');
    expect(sentRequests[1].body.installments).toBe(3);
    cardRender.unmount();

    // Cash reservation via magic link
    render(
      <CostumeCheckoutModal
        isOpen
        initialAlaId="amigos-do-imperio"
        magicAccessToken="token-magico-teste"
        onClose={vi.fn()}
      />,
    );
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
    fireEvent.click(screen.getByRole('radio', { name: /Dinheiro \(na retirada na quadra\)/ }));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Reserva \(Dinheiro\)/ }));
    await waitFor(() => expect(screen.getByText(/Reserva Confirmada!/)).toBeInTheDocument());
    expect(screen.getByText(/ALA AMIGOS - Amigos do Império/)).toBeInTheDocument();
    expect(sentRequests[2].headers?.['x-magic-token']).toBe('token-magico-teste');
  });

  it('aplica cupom DESCONTO50 (R$ 50) tanto em ala numerada quanto na Ala Amigos do Império', () => {
    // 1) Ala numerada: R$ 200 -> R$ 150 (3× de R$ 50,00)
    const numbered = render(
      <CostumeCheckoutModal isOpen initialAlaId="olodum" onClose={vi.fn()} />,
    );
    fireEvent.change(screen.getByLabelText(/cupom de desconto/i), {
      target: { value: 'desconto50' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Aplicar$/i }));
    expect(screen.getByText(/Total a pagar \(1 fantasia\):.*R\$\s*150,00/)).toBeInTheDocument();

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
    fireEvent.click(screen.getByRole('radio', { name: /Cartão de Crédito\/Débito/ }));
    expect(screen.getByRole('option', { name: /3× de R\$\s*50,00/ })).toBeInTheDocument();
    numbered.unmount();

    // 2) Ala Amigos do Império (via link mágico): R$ 180 -> R$ 130 (2× de R$ 65,00)
    render(
      <CostumeCheckoutModal
        isOpen
        initialAlaId="amigos-do-imperio"
        magicAccessToken="token-magico-teste"
        onClose={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText(/cupom de desconto/i), {
      target: { value: 'DESCONTO50' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Aplicar$/i }));
    expect(screen.getByText(/Total a pagar \(1 fantasia\):.*R\$\s*130,00/)).toBeInTheDocument();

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
    fireEvent.click(screen.getByRole('radio', { name: /Cartão de Crédito\/Débito/ }));
    expect(screen.getByRole('option', { name: /2× de R\$\s*65,00/ })).toBeInTheDocument();
  });

  it('recupera pedido salvo da Ala Amigos do Império via initialProtocol preservando ala, tamanho PP e valor R$ 180,00', async () => {
    storeCheckoutSession({
      orderId: 'order_amigos_rec_1',
      protocol: 'NI2027-AMIGOS1',
      statusToken: 'tok_amigos_rec',
      provider: 'asaas',
      method: 'CREDIT_CARD',
      amountBrl: 180,
      buyerName: 'Carlos Alberto',
      buyerWhatsapp: '27999990000',
      items: [{ alaId: 'amigos-do-imperio', size: 'PP', participantName: 'Carlos' }],
      timestamp: Date.now(),
    });

    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        status: 'PAID',
        paidAt: '2026-12-15',
        provider: 'asaas',
        method: 'CREDIT_CARD',
        amountBrl: 180,
      }),
    })) as unknown as typeof fetch;

    render(
      <CostumeCheckoutModal
        isOpen
        initialAlaId="amigos-do-imperio"
        initialProtocol="NI2027-AMIGOS1"
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => expect(screen.getByText(/Pagamento Confirmado!/)).toBeInTheDocument());
    expect(screen.getByText(/ALA AMIGOS - Amigos do Império/)).toBeInTheDocument();
    expect(screen.getByText('PP')).toBeInTheDocument();
    expect(screen.getAllByText(/R\$\s*180,00/).length).toBeGreaterThanOrEqual(2);
  });
});
