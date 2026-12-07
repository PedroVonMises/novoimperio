import { describe, expect, it, beforeAll, beforeEach, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AlasShowcaseSection } from '../src/components/sections/AlasShowcaseSection';
import { EditorialNewsSection } from '../src/components/sections/EditorialNewsSection';
import { HeroSection } from '../src/components/sections/HeroSection';
import { SiteFooter } from '../src/components/layout/SiteFooter';
import { BackToTopFloat } from '../src/components/ui/BackToTopFloat';
import { SCHOOL_IDENTITY } from '../src/data/heritage';

beforeAll(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    vi.fn(() => ({ observe: () => {}, unobserve: () => {}, disconnect: () => {} })),
  );
  vi.stubGlobal(
    'ResizeObserver',
    vi.fn(() => ({ observe: () => {}, unobserve: () => {}, disconnect: () => {} })),
  );
});

describe('AlasShowcaseSection — ícones de pagamento', () => {
  it('exibe 3 ícones acessíveis de pagamento (Pix, Cartão de Crédito/Débito e Dinheiro)', () => {
    const { container } = render(
      <AlasShowcaseSection onInspectAla={() => {}} onReserveAla={() => {}} />,
    );

    expect(screen.queryByText(new RegExp(['bol', 'eto'].join(''), 'i'))).toBeNull();

    const list = container.querySelector('.payment-icons');
    expect(list).not.toBeNull();
    expect(list).toHaveAttribute(
      'aria-label',
      'Formas de pagamento aceitas: Pix, Cartão e Dinheiro',
    );

    const items = list!.querySelectorAll('.payment-icons__item');
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveAttribute('title', 'Pix');
    expect(items[1]).toHaveAttribute('title', 'Cartão de Crédito/Débito');
    expect(items[2]).toHaveAttribute('title', 'Dinheiro (na retirada)');
    expect(Array.from(items).map((item) => item.querySelector('.sr-only')?.textContent)).toEqual([
      'Pix',
      'Cartão de Crédito/Débito',
      'Dinheiro',
    ]);
    expect(list!.querySelectorAll('svg')).toHaveLength(3);
  });

  it('não exibe a Ala Amigos do Império enquanto estiver temporariamente desativada', () => {
    render(<AlasShowcaseSection onInspectAla={() => {}} onReserveAla={() => {}} />);
    expect(screen.queryByText(/Amigos do Império/i)).toBeNull();
    expect(screen.queryByText(/ALA AMIGOS/i)).toBeNull();
  });
});

describe('EditorialNewsSection — Instagram dentro do cabeçalho', () => {
  it('exibe o CTA dentro de .section-head, antes da grade, com ícone e texto corretos', () => {
    const { container } = render(<EditorialNewsSection onSelectArticle={() => {}} />);

    const head = container.querySelector('.section-head.section-head--news');
    expect(head).not.toBeNull();

    const cta = head!.querySelector('.editorial-instagram-cta');
    expect(cta).not.toBeNull();
    expect(cta).toHaveAttribute('href', SCHOOL_IDENTITY.instagramUrl);
    expect(cta).toHaveAttribute('target', '_blank');
    expect(cta).toHaveAttribute('rel', 'noopener noreferrer');

    const grid = container.querySelector('.grid-3');
    expect(grid).not.toBeNull();
    expect(grid!.querySelector('.editorial-instagram-cta')).toBeNull();
    expect(container.querySelector('.editorial-instagram-wrap')).toBeNull();

    const icon = cta!.querySelector('.editorial-instagram-cta__icon');
    expect(icon).not.toBeNull();
    const label = cta!.querySelector('.editorial-instagram-cta__label');
    expect(label).not.toBeNull();
    expect(label!.textContent).toContain(
      `Seguir ${SCHOOL_IDENTITY.instagramHandle} no Instagram`,
    );
    expect(
      cta!.compareDocumentPosition(icon!) & Node.DOCUMENT_POSITION_CONTAINED_BY,
    ).toBeTruthy();
  });
});

describe('HeroSection — sobrancelha em rosa choque', () => {
  it('destaca VITÓRIA e HISTÓRIA mantendo o texto completo', () => {
    const { container } = render(<HeroSection onOpenRegistration={() => {}} />);
    const eyebrow = container.querySelector('.hero .t-eyebrow--accent');
    expect(eyebrow).not.toBeNull();
    expect(eyebrow!.textContent).toBe('CARATOÍRA, VITÓRIA · 70 ANOS DE HISTÓRIA');

    const rose = eyebrow!.querySelectorAll('.hero__eyebrow-rose');
    expect(Array.from(rose).map((node) => node.textContent)).toEqual(['VITÓRIA', 'HISTÓRIA']);
  });
});

describe('SiteFooter — sem botão Voltar ao Topo', () => {
  it('não renderiza mais .footer-top-btn', () => {
    const { container } = render(
      <SiteFooter onOpenRegistration={() => {}} onOpenRsvp={() => {}} />,
    );
    expect(container.querySelector('.footer-top-btn')).toBeNull();
    expect(screen.queryByText('Voltar ao Topo')).toBeNull();
  });
});

describe('BackToTopFloat — botão flutuante reativo', () => {
  beforeEach(() => {
    Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
    vi.stubGlobal('scrollTo', vi.fn());
  });

  it('oculto no topo e visível após scroll de 400px', () => {
    const { container, unmount } = render(<BackToTopFloat />);
    expect(container.querySelector('.back-to-top-float--visible')).toBeNull();
    expect(screen.getByRole('button', { name: 'Voltar ao topo' })).toHaveAttribute('tabindex', '-1');
    unmount();

    Object.defineProperty(window, 'scrollY', { value: 400, writable: true, configurable: true });
    const visible = render(<BackToTopFloat />);
    expect(visible.container.querySelector('.back-to-top-float--visible')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Voltar ao topo' })).toHaveAttribute('tabindex', '0');
  });

  it('mostra a tag no hover, foco e toque e a esconde ao sair', () => {
    vi.useFakeTimers();
    Object.defineProperty(window, 'scrollY', { value: 400, writable: true, configurable: true });
    const { container } = render(<BackToTopFloat />);
    const float = container.querySelector('.back-to-top-float')!;
    const btn = screen.getByRole('button', { name: 'Voltar ao topo' });

    fireEvent.mouseEnter(btn);
    expect(float.className).toContain('back-to-top-float--tag-visible');
    fireEvent.mouseLeave(btn);
    expect(float.className).not.toContain('back-to-top-float--tag-visible');

    fireEvent.focus(btn);
    expect(float.className).toContain('back-to-top-float--tag-visible');
    fireEvent.blur(btn);
    expect(float.className).not.toContain('back-to-top-float--tag-visible');

    fireEvent.touchStart(btn);
    expect(float.className).toContain('back-to-top-float--tag-visible');
    fireEvent.touchEnd(btn);
    act(() => {
      vi.advanceTimersByTime(1401);
    });
    expect(float.className).not.toContain('back-to-top-float--tag-visible');
    vi.useRealTimers();
  });

  it('some quando suppressed e chama scrollTo ao clicar', () => {
    Object.defineProperty(window, 'scrollY', { value: 400, writable: true, configurable: true });
    const suppressed = render(<BackToTopFloat suppressed />);
    expect(suppressed.container.querySelector('.back-to-top-float')).toBeNull();
    suppressed.unmount();

    render(<BackToTopFloat />);
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao topo' }));
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
  });
});
