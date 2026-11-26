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

type MediaChangeListener = (event: { matches: boolean }) => void;

const mediaListeners = new Set<MediaChangeListener>();
const mediaList = {
  matches: false,
  media: '(prefers-reduced-motion: reduce)',
  onchange: null,
  addListener: (fn: MediaChangeListener) => {
    mediaListeners.add(fn);
  },
  removeListener: (fn: MediaChangeListener) => {
    mediaListeners.delete(fn);
  },
  addEventListener: (_type: string, fn: MediaChangeListener) => {
    mediaListeners.add(fn);
  },
  removeEventListener: (_type: string, fn: MediaChangeListener) => {
    mediaListeners.delete(fn);
  },
  dispatchEvent: () => false,
};

function setReducedMotion(matches: boolean): void {
  mediaList.matches = matches;
  mediaListeners.forEach((fn) => fn({ matches }));
}

beforeAll(() => {
  vi.stubGlobal('matchMedia', vi.fn(() => mediaList as unknown as MediaQueryList));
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
  setReducedMotion(false);
});

describe('CHAMPIONSHIPS data (história das 7 estrelas)', () => {
  it('tem exatamente 7 títulos com ordens 01–07 e anos distintos', () => {
    expect(CHAMPIONSHIPS).toHaveLength(7);
    expect(orders).toEqual(['01', '02', '03', '04', '05', '06', '07']);
    expect(new Set(years).size).toBe(7);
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

  it('importa e respeita useReducedMotion()', () => {
    expect(STAR_SRC).toContain("import { m, useReducedMotion } from 'motion/react';");
    expect(STAR_SRC).toContain('const shouldReduceMotion = useReducedMotion();');
    expect(STAR_SRC).toMatch(/shouldReduceMotion\s*\?\s*\{ duration: 0 \}/);
    render(<PavilionStar active />);
    expect(document.querySelector('.pavilion-star--active')).not.toBeNull();
  });
});

describe('HistoryTimelineSection (baseline restaurada a0d9ad5 com PavilionStar)', () => {
  it('renderiza exatamente 7 linhas do campeonato com PavilionStar e ano 2022 expandido por padrão', () => {
    render(<HistoryTimelineSection />);

    const rows = screen.getAllByRole('button', { name: /“[^”]+”/ });
    expect(rows).toHaveLength(7);
    expect(document.querySelectorAll('.history-row')).toHaveLength(7);
    expect(document.querySelectorAll('.pavilion-star')).toHaveLength(7);
    expect(document.querySelectorAll('.pavilion-star--active')).toHaveLength(1);

    expect(
      screen.getByRole('button', { name: /“Santo Antônio, Olhai por Nós!”/ }),
    ).toHaveAttribute('aria-expanded', 'true');

    expect(
      screen.getByRole('button', { name: /“De Lá Pra Cá”/ }),
    ).toHaveAttribute('aria-expanded', 'false');
  });

  it('alterna aria-expanded e exibe o marco histórico ao clicar em outra estrela', () => {
    render(<HistoryTimelineSection />);

    const row1985 = screen.getByRole('button', { name: /“De Lá Pra Cá”/ });
    const row2022 = screen.getByRole('button', {
      name: /“Santo Antônio, Olhai por Nós!”/,
    });

    fireEvent.click(row1985);
    expect(row1985).toHaveAttribute('aria-expanded', 'true');
    expect(row2022).toHaveAttribute('aria-expanded', 'false');
    expect(document.querySelector('.history-row__detail')?.textContent).toBe(
      CHAMPIONSHIPS.find((item) => item.year === 1985)?.milestone,
    );

    fireEvent.click(row2022);
    expect(row2022).toHaveAttribute('aria-expanded', 'true');
    expect(row1985).toHaveAttribute('aria-expanded', 'false');
  });

  it('não renderiza .history-constellation nem coluna extra .history-row--indexed', () => {
    render(<HistoryTimelineSection />);
    expect(document.querySelector('.history-constellation')).toBeNull();
    expect(document.querySelector('.history-constellation-wrap')).toBeNull();
    expect(document.querySelector('.history-row--indexed')).toBeNull();

    expect(SECTION_SRC).not.toContain('history-constellation');
    expect(SECTION_SRC).not.toContain('history-row--indexed');
    expect(STARS_CSS).not.toContain('.history-constellation');
    expect(STARS_CSS).not.toContain('.history-row--indexed');
    expect(STARS_CSS).not.toContain('.quadra-institutional');
  });

  it('usa Rosa Choque nos títulos/estrelas e azul na tag ATUAL', () => {
    expect(STARS_CSS).toContain('--ni-rose-contrast');
    expect(STARS_CSS).toContain('#D11474');
    expect(STARS_CSS).toContain('var(--ni-rose)');
    expect(STARS_CSS).toContain('rgba(255, 105, 180');
    expect(STARS_CSS).toContain('var(--ni-royal)');
    expect(STARS_CSS).toContain('var(--ni-cerulean)');
    expect(STARS_CSS).toMatch(/#historia[^{]*\.history-row__badge[\s\S]{0,120}var\(--ni-royal\)/);
    expect(STARS_CSS).toMatch(/\[data-theme='dark'\][\s\S]{0,400}var\(--ni-cerulean\)/);
  });

  it('gira a estrela ativa 360° com scale 1.15 em 0.65s e mantém reduced-motion', () => {
    expect(STAR_SRC).toContain('rotate: active ? 360 : 0');
    expect(STAR_SRC).toContain('scale: active ? 1.15 : 1');
    expect(STAR_SRC).toContain('duration: 0.65');

    const { unmount } = render(<PavilionStar active />);
    expect(document.querySelector('.pavilion-star--active')).not.toBeNull();
    unmount();

    setReducedMotion(true);
    const { unmount: unmountReduced } = render(<PavilionStar active />);
    expect(document.querySelector('.pavilion-star--active')).not.toBeNull();
    unmountReduced();
  });

  it('importa e respeita useReducedMotion() (movimento normal e reduzido)', () => {
    expect(SECTION_SRC).toContain("import { useReducedMotion } from 'motion/react';");
    expect(SECTION_SRC).toContain('const shouldReduceMotion = useReducedMotion();');
    expect(SECTION_SRC).toMatch(/shouldReduceMotion\s*\?\s*'none'/);

    const { unmount } = render(<HistoryTimelineSection />);
    const normalChevron = document.querySelector('.history-row__chevron');
    expect(normalChevron?.getAttribute('style') ?? '').toContain('transform 160ms ease');
    unmount();

    setReducedMotion(true);
    const { unmount: unmountReduced } = render(<HistoryTimelineSection />);
    const reducedChevron = document.querySelector('.history-row__chevron');
    expect(reducedChevron?.getAttribute('style') ?? '').toContain('transition: none');
    expect(document.querySelector('.pavilion-star--active')).not.toBeNull();
    unmountReduced();
  });
});
