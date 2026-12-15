import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { MotionProvider } from '../src/components/ui/MotionPrimitives';
import { WhatsAppFloat } from '../src/components/ui/WhatsAppFloat';

describe('WhatsAppFloat (atendimento oficial no WhatsApp)', () => {
  beforeEach(() => {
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

  it('exibe a primeira opção "Estou interessado na Ala Amigos do Império" e mantém os demais atalhos', () => {
    render(
      <MotionProvider>
        <WhatsAppFloat />
      </MotionProvider>,
    );

    const floatButton = screen.getByRole('button', {
      name: /Abrir atendimento oficial no WhatsApp/i,
    });
    fireEvent.click(floatButton);

    expect(screen.getByRole('heading', { name: 'Atendimento Oficial' })).toBeInTheDocument();

    const intentLinks = screen.getAllByRole('link');
    expect(intentLinks[0]).toHaveAccessibleName('Estou interessado na Ala Amigos do Império');

    const amigosLink = screen.getByRole('link', {
      name: 'Estou interessado na Ala Amigos do Império',
    });
    expect(amigosLink).toBeInTheDocument();

    const href = amigosLink.getAttribute('href') ?? '';
    expect(href.startsWith('https://wa.me/')).toBe(true);
    expect(decodeURIComponent(href)).toContain('Ala Amigos do Império');
    expect(decodeURIComponent(href)).toContain('link exclusivo');

    expect(
      screen.queryByText(/Quero ajuda para escolher qual Ala devo comprar/i),
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole('link', {
        name: 'Preciso de ajuda para pagar no Pix, Cartão ou Dinheiro',
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', {
        name: 'Quero saber horários da quadra e ensaios em Caratoíra',
      }),
    ).toBeInTheDocument();
  });
});
