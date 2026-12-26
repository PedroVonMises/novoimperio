import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { QuadraCommunitySection } from '../src/components/sections/QuadraCommunitySection';


beforeEach(() => {
  document.body.innerHTML = '';
  window.localStorage.clear();
  window.__niAnalytics = [];
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('QuadraCommunitySection', () => {
  it('renderiza informações da quadra, formulário inline .quadra-visit-form e galeria de 3 fotos', () => {
    const onInspectPhoto = vi.fn();
    render(<QuadraCommunitySection onInspectPhoto={onInspectPhoto} />);

    expect(screen.getByRole('heading', { name: /A Quadra em Caratoíra/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Agendar Visita à Quadra/ })).toBeInTheDocument();
    expect(document.querySelector('.quadra-grid')).not.toBeNull();
    expect(document.querySelector('.quadra-visit-form')).not.toBeNull();
    expect(screen.getByLabelText(/seu nome completo/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/whatsapp com ddd/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pedir visita pelo WhatsApp/ })).toBeInTheDocument();

    // Sem elementos fora da baseline (projetos-sociais / Contratar Show)
    expect(document.getElementById('projetos-sociais')).toBeNull();
    expect(screen.queryByText(/Contratar Show/i)).toBeNull();

    // Galeria de fotos da quadra (abre o lightbox via onInspectPhoto)
    const galeria = screen.getAllByRole('button', { name: /Ampliar/ });
    expect(galeria).toHaveLength(3);
    fireEvent.click(galeria[0]);
    expect(onInspectPhoto).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'quadra-titulo-2022' }),
    );
  });

  it('mantém um dia e um horário selecionados e centraliza o CTA em .quadra-visit-form__actions', () => {
    const { container } = render(<QuadraCommunitySection onInspectPhoto={vi.fn()} />);

    const cta = screen.getByRole('button', { name: /Pedir visita pelo WhatsApp/ });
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

  it('valida os dados e abre o WhatsApp da escola com o pedido, sem dizer que está agendado', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    render(<QuadraCommunitySection onInspectPhoto={vi.fn()} />);
    const submit = screen.getByRole('button', { name: /Pedir visita pelo WhatsApp/ });

    fireEvent.change(screen.getByLabelText(/seu nome completo/i), {
      target: { value: 'Maria das Graças' },
    });
    fireEvent.change(screen.getByLabelText(/whatsapp com ddd/i), { target: { value: '27' } });
    fireEvent.click(submit);
    expect(screen.getByRole('alert')).toHaveTextContent(/WhatsApp com DDD/i);
    expect(open).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/whatsapp com ddd/i), {
      target: { value: '27999990000' },
    });
    fireEvent.click(screen.getByRole('button', { name: '20h30' }));
    fireEvent.click(submit);

    const url = new URL(String(open.mock.calls[0]?.[0]));
    expect(url.origin + url.pathname).toBe('https://wa.me/5527997030982');
    expect(url.searchParams.get('text')).toMatch(/Maria das Graças.*20h30/);

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('Envie a mensagem no WhatsApp para confirmar');
    expect(status).not.toHaveTextContent(/agendada/i);
    expect(screen.getByRole('link', { name: /Abrir o WhatsApp de novo/ })).toHaveAttribute(
      'href',
      url.href,
    );

    const saved = fetchMock.mock.calls.find(([target]) => target === '/api/quadra-visit');
    expect(JSON.parse(String(saved?.[1].body)).visit).toMatchObject({
      name: 'Maria das Graças',
      whatsapp: '27999990000',
      hour: '20h30',
    });
    expect(window.localStorage.getItem('ni_quadra_leads')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Mudar os dados/ }));
    expect(screen.getByLabelText(/seu nome completo/i)).toHaveValue('Maria das Graças');
  });
});
