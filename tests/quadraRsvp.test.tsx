import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { QuadraCommunitySection } from '../src/components/sections/QuadraCommunitySection';
import { QuadraRsvpModal } from '../src/components/flows/QuadraRsvpModal';

// canvas-confetti não roda com confiança no jsdom; o RSVP não depende dele.
vi.mock('../src/utils/celebrate', () => ({
  fireImperialConfetti: vi.fn(),
}));

beforeEach(() => {
  document.body.innerHTML = '';
  window.localStorage.clear();
  window.__niAnalytics = [];
});

describe('QuadraCommunitySection (formulário inline restaurado da a0d9ad5)', () => {
  it('renderiza informações da quadra, formulário inline .quadra-visit-form e galeria de 3 fotos', () => {
    const onInspectPhoto = vi.fn();
    render(<QuadraCommunitySection onInspectPhoto={onInspectPhoto} />);

    expect(screen.getByRole('heading', { name: /A Quadra em Caratoíra/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Agendar Visita à Quadra/ })).toBeInTheDocument();
    expect(document.querySelector('.quadra-grid')).not.toBeNull();
    expect(document.querySelector('.quadra-visit-form')).not.toBeNull();
    expect(screen.getByLabelText(/seu nome completo/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/whatsapp com ddd/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Agendar Visita na Quadra/ })).toBeInTheDocument();

    // Sem elementos fora da baseline (projetos-sociais / Contratar Show)
    expect(document.getElementById('projetos-sociais')).toBeNull();
    expect(screen.queryByText(/Contratar Show/i)).toBeNull();

    // Galeria de fotos da quadra (abre o lightbox via onInspectPhoto)
    const galeria = screen.getAllByRole('button', { name: /Ampliar/ });
    expect(galeria).toHaveLength(3);
    fireEvent.click(galeria[0]);
    expect(onInspectPhoto).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'quadra-noite-caratoira' }),
    );
  });

  it('mantém um dia e um horário selecionados e centraliza o CTA em .quadra-visit-form__actions', () => {
    const { container } = render(<QuadraCommunitySection onInspectPhoto={vi.fn()} />);

    const cta = screen.getByRole('button', { name: /Agendar Visita na Quadra/ });
    expect(cta.closest('.quadra-visit-form__actions')).not.toBeNull();

    const dateInput = container.querySelector<HTMLInputElement>('#quadra-custom-date');
    expect(dateInput).not.toBeNull();
    const initialDate = dateInput?.value;

    const days = container.querySelectorAll<HTMLButtonElement>('.quadra-cal-day');
    expect(days.length).toBeGreaterThan(1);
    const anotherDay = Array.from(days).find(
      (day) => day.getAttribute('aria-pressed') === 'false',
    );
    expect(anotherDay).toBeDefined();
    fireEvent.click(anotherDay!);
    expect(anotherDay).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelectorAll('.quadra-cal-day[aria-pressed="true"]')).toHaveLength(1);
    expect(dateInput?.value).not.toBe(initialDate);

    const slots = container.querySelectorAll<HTMLButtonElement>('.quadra-time-slot');
    expect(slots.length).toBeGreaterThan(1);
    const anotherSlot = Array.from(slots).find(
      (slot) => slot.getAttribute('aria-pressed') === 'false',
    );
    expect(anotherSlot).toBeDefined();
    fireEvent.click(anotherSlot!);
    expect(anotherSlot).toHaveAttribute('aria-pressed', 'true');
    expect(container.querySelectorAll('.quadra-time-slot[aria-pressed="true"]')).toHaveLength(1);
  });

  it('valida dados incompletos e confirma agendamento inline salvando em localStorage', () => {
    render(<QuadraCommunitySection onInspectPhoto={vi.fn()} />);

    // WhatsApp incompleto gera alerta
    fireEvent.change(screen.getByLabelText(/seu nome completo/i), {
      target: { value: 'Maria das Graças' },
    });
    fireEvent.change(screen.getByLabelText(/whatsapp com ddd/i), {
      target: { value: '27' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Agendar Visita na Quadra/ }));
    expect(screen.getByRole('alert')).toHaveTextContent(/WhatsApp com DDD/i);

    // Preenchimento válido gera protocolo QUADRA-XXX
    fireEvent.change(screen.getByLabelText(/whatsapp com ddd/i), {
      target: { value: '27999990000' },
    });
    fireEvent.click(screen.getByRole('button', { name: '20h30' }));
    fireEvent.click(screen.getByRole('button', { name: /Agendar Visita na Quadra/ }));

    expect(screen.getByRole('status')).toHaveTextContent(/VISITA AGENDADA · QUADRA-\d{3}/);
    expect(screen.getByRole('link', { name: /Enviar no WhatsApp/ })).toBeInTheDocument();

    const leads = JSON.parse(window.localStorage.getItem('ni_quadra_leads') ?? '[]');
    expect(leads).toHaveLength(1);
    expect(leads[0].protocol).toMatch(/^QUADRA-\d{3}$/);
    expect(leads[0].name).toBe('Maria das Graças');
    expect(leads[0].whatsapp).toBe('(27) 99999-0000');
    expect(leads[0].hour).toBe('20h30');

    // Reset para agendar outra data
    fireEvent.click(screen.getByRole('button', { name: /Agendar outra data/ }));
    expect(screen.getByRole('button', { name: /Agendar Visita na Quadra/ })).toBeInTheDocument();
  });
});

describe('QuadraRsvpModal (modal de 3 etapas restaurado da a0d9ad5 com e-mail)', () => {
  it('passa pelas três etapas com confirmação por e-mail e gera protocolo QUADRA-XXX', () => {
    const onClose = vi.fn();
    render(<QuadraRsvpModal isOpen onClose={onClose} />);

    // Etapa 1: seleção de encontro
    expect(screen.getByText(/QUADRA EM CARATOÍRA · ETAPA 1 DE 3/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ensaio Geral da Família Imperiana/ }));
    fireEvent.click(screen.getByRole('button', { name: /Avançar Etapa/ }));

    // Etapa 2: nome, e-mail e número de pessoas
    expect(screen.getByText(/ETAPA 2 DE 3/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/seu nome completo/i), {
      target: { value: 'Carlos Henrique' },
    });
    fireEvent.change(screen.getByLabelText(/e-mail para confirmação/i), {
      target: { value: 'carlos@imperio.org' },
    });
    fireEvent.change(screen.getByLabelText(/número de pessoas/i), {
      target: { value: '2' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Avançar Etapa/ }));

    // Etapa 3: revisão
    expect(screen.getByText(/Revise os dados antes de confirmar sua presença/)).toBeInTheDocument();
    expect(screen.getByText(/Carlos Henrique \(carlos@imperio\.org\) · 2 pessoas/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Confirmar Presença/ }));

    // Confirmação com protocolo QUADRA-XXX (sem botão extra de WhatsApp da regressão)
    expect(screen.getByText(/PRESENÇA CONFIRMADA/)).toBeInTheDocument();
    expect(screen.getByText(/CÓDIGO QUADRA-\d{3}/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Concluir Agendamento/ })).toBeInTheDocument();
    expect(screen.queryByText(/Enviar Confirmação no WhatsApp/i)).toBeNull();

    // Validação de persistência em localStorage (ni_quadra_leads com source: 'modal')
    const leads = JSON.parse(window.localStorage.getItem('ni_quadra_leads') ?? '[]');
    expect(leads).toHaveLength(1);
    expect(leads[0].protocol).toMatch(/^QUADRA-\d{3}$/);
    expect(leads[0].source).toBe('modal');
    expect(leads[0].name).toBe('Carlos Henrique');
    expect(leads[0].email).toBe('carlos@imperio.org');
    expect(leads[0].guests).toBe(2);
    expect(leads[0].eventId).toBe('ensaio-quadra-sabado');
    expect(leads[0].eventTitle).toBe('Ensaio Geral da Família Imperiana & O.C.P.');
    expect(leads[0].createdAt).toBeDefined();

    // Validação de telemetria window.__niAnalytics
    expect(window.__niAnalytics).toBeDefined();
    const event = window.__niAnalytics?.find((e) => e.event === 'quadra_lead_submitted');
    expect(event).toBeDefined();
    expect(event?.payload).toEqual(
      expect.objectContaining({
        source: 'modal',
        eventId: 'ensaio-quadra-sabado',
        guests: 2,
      }),
    );
  });

  it('não avança com e-mail inválido na etapa 2', () => {
    render(<QuadraRsvpModal isOpen onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Avançar Etapa/ }));
    fireEvent.change(screen.getByLabelText(/seu nome completo/i), {
      target: { value: 'Ana Clara' },
    });
    fireEvent.change(screen.getByLabelText(/e-mail para confirmação/i), {
      target: { value: 'invalido' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Avançar Etapa/ }));
    expect(screen.getByRole('alert')).toHaveTextContent(/e-mail válido/i);
  });
});
