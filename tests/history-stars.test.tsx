import { describe, expect, it, beforeAll, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { readFileSync } from 'fs';
import { join } from 'path';
import { CHAMPIONSHIPS } from '../src/data/heritage';
import { HistoryTimelineSection } from '../src/components/sections/HistoryTimelineSection';
import { PavilionStar } from '../src/components/ui/PavilionStar';

const SECTION_SRC = readFileSync(
  join(process.cwd(), 'src/components/sections/HistoryTimelineSection.tsx'),
  'utf8',
);
const STAR_SRC = readFileSync(
  join(process.cwd(), 'src/components/ui/PavilionStar.tsx'),
  'utf8',
);
const STARS_CSS = readFileSync(
  join(process.cwd(), 'src/styles/history-stars.css'),
  'utf8',
);

const orders = CHAMPIONSHIPS.map((c) => c.order);
const years = CHAMPIONSHIPS.map((c) => c.year);

const mediaList = { matches: false, addEventListener: () => {}, removeEventListener: () => {} };

beforeAll(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => mediaList));
  vi.stubGlobal(
    'IntersectionObserver',
    vi.fn(() => ({ observe: () => {}, unobserve: () => {}, disconnect: () => {} })),
  );
  vi.stubGlobal(
    'ResizeObserver',
    vi.fn(() => ({ observe: () => {}, unobserve: () => {}, disconnect: () => {} })),
  );
});

beforeEach(() => {
  (mediaList as any).matches = false;
  vi.mocked(matchMedia).mockReturnValue(mediaList as MediaList);
});

describe('CHAMPIONSHIPS data (história das 7 estrelas)', () => {
  it('tem exatamente 7 títulos com índices monospace 01–07 em sequência', () => {
    expect(CHAMPIONSHIPS).toHaveLength(7);
    expect(orders).toEqual(['01', '02', '03', '04', '05', '06', '07']);
    expect(new Set(years).size).toBe(7);
  });

  it('CSS aplica fonte monospace aos índices 01–07', () => {
    const css = STARS_CSS.replace(/\s+/g, ' ');
    expect(css).toContain('.history-constellation__idx { font-family: var(--font-mono);');
    expect(css).toContain('.history-row__order { font-family: var(--font-mono);');
  });
});

describe('PavilionStar', () => {
  it('renderiza o vetor da estrela de 5 pontas com o span aria-hidden', () => {
    render(<PavilionStar />);
    expect(document.querySelector('span[aria-hidden="true"]')).not.toBeNull();
    expect(document.querySelector('path[d^="M16 3.3"]')).not.toBeNull();
  });

  it('marca a estrela ativa com a classe pavilion-star--active', () => {
    const { unmount } = render(<PavilionStar active />);
    expect(document.querySelector('.pavilion-star--active')).not.toBeNull();
    unmount();
    render(<PavilionStar />);
    expect(document.querySelector('.pavilion-star--active')).toBeNull();
  });
});

describe('HistoryTimelineSection: constelação sincronizada com a lista', () => {
  it('renderiza 7 botões de constelação e 7 linhas; ano ativo 2022 (estrela 07)', () => {
    render(<HistoryTimelineSection />);
    const btns = screen.getAllByRole('button', { name: /Estrela \d+ de 07:/ });
    expect(btns).toHaveLength(7);
    const rows = screen.getAllByRole('button', { name: /“[^”]+”/ });
    expect(rows).toHaveLength(7);

    expect(screen.getByRole('button', { name: /Estrela 07 de 07: 2022/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(
      screen.getByRole('button', { name: /“Santo Antônio, Olhai por Nós!”/ }),
    ).toHaveAttribute('aria-expanded', 'true');

    orders.forEach((order) =>
      expect(screen.getAllByText(order).length).toBeGreaterThanOrEqual(2),
    );
  });

  it('sincroniza constelação ↔ lista ao clicar numa estrela (aria-pressed / aria-expanded)', () => {
    render(<HistoryTimelineSection />);

    const btn1985 = screen.getByRole('button', {
      name: /Estrela 03 de 07: 1985, De Lá Pra Cá/,
    });
    fireEvent.click(btn1985);

    expect(btn1985).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Estrela 07 de 07: 2022/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    expect(screen.getByRole('button', { name: /“De Lá Pra Cá”/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(
      screen.getByText(/Estrela 03 · 1985 — “De Lá Pra Cá”/),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Estrela 07 de 07: 2022/ }));
    expect(screen.getByRole('button', { name: /“De Lá Pra Cá”/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(
      screen.getByText(/Estrela 07 · 2022 — “Santo Antônio, Olhai por Nós!”/),
    ).toBeInTheDocument();
  });

  it('não contém giro de 360° nem rotate: 360 na animação', () => {
    expect(SECTION_SRC).not.toMatch(/360deg/);
    expect(SECTION_SRC).not.toMatch(/rotate:\s*360/);
    expect(STAR_SRC).not.toMatch(/360deg/);
    expect(STAR_SRC).not.toMatch(/rotate:\s*360/);
    render(<HistoryTimelineSection />);
    const chevron = document.querySelector('.history-row__chevron');
    expect(chevron?.getAttribute('style') ?? '').not.toContain('rotate(360');
  });

  it('importa e respeita useReducedMotion() (movimento normal e reduzido)', () => {
    expect(SECTION_SRC).toContain("import { useReducedMotion } from 'motion/react';");
    expect(SECTION_SRC).toContain('const shouldReduceMotion = useReducedMotion();');
    expect(SECTION_SRC).toMatch(/shouldReduceMotion\s*\?\s*'none'/);

    const { unmount } = render(<HistoryTimelineSection />);
    expect(
      screen.getByRole('button', { name: /Estrela 07 de 07: 2022/ }),
    ).toBeInTheDocument();
    unmount();

    vi.mocked(matchMedia).mockReturnValue({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    } as MediaList);
    render(<HistoryTimelineSection />);
    expect(
      screen.getByRole('button', { name: /Estrela 07 de 07: 2022/ }),
    ).toBeInTheDocument();
    expect(document.querySelector('.pavilion-star--active')).not.toBeNull();
    unmount();
  });

  it('PavilionStar também importa e respeita useReducedMotion()', () => {
    expect(STAR_SRC).toContain("import { m, useReducedMotion } from 'motion/react';");
    expect(STAR_SRC).toContain('const shouldReduceMotion = useReducedMotion();');
    expect(STAR_SRC).toMatch(/shouldReduceMotion\s*\?\s*\{ duration: 0 \}/);
    render(<PavilionStar active />);
    expect(document.querySelector('.pavilion-star--active')).not.toBeNull();
  });
});
