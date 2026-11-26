import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ThemeProvider, useTheme } from '../src/hooks/useThemeMode';
import { ThemeToggle } from '../src/components/ui/ThemeToggle';
import { SiteHeader } from '../src/components/layout/SiteHeader';

const { reducedMotionState } = vi.hoisted(() => ({ reducedMotionState: { value: false } }));

vi.mock('motion/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('motion/react')>();
  return { ...actual, useReducedMotion: () => reducedMotionState.value };
});

function ThemeHarness() {
  const { theme, isDark, toggleTheme, setTheme } = useTheme();
  return (
    <>
      <button type="button" data-testid="toggle" onClick={toggleTheme}>
        {theme}
      </button>
      <button type="button" data-testid="set-dark" onClick={() => setTheme('dark')}>
        set dark
      </button>
      <span data-testid="is-dark">{String(isDark)}</span>
    </>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  reducedMotionState.value = false;
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.senior;

  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = '#FFFFFF';
});

describe('useThemeMode / ThemeProvider', () => {
  it('starts in light mode on first access and never auto-enables dark', () => {
    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('toggle')).toHaveTextContent('light');
    expect(screen.getByTestId('is-dark')).toHaveTextContent('false');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      'content',
      '#FFFFFF',
    );
    expect(window.localStorage.getItem('ni_theme_mode')).toBe('light');
  });

  it('toggles dark -> light and updates dataset, theme-color and localStorage', () => {
    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByTestId('toggle'));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      'content',
      '#121212',
    );
    expect(window.localStorage.getItem('ni_theme_mode')).toBe('dark');

    fireEvent.click(screen.getByTestId('toggle'));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      'content',
      '#FFFFFF',
    );
    expect(window.localStorage.getItem('ni_theme_mode')).toBe('light');
  });

  it('restores a persisted dark preference and supports setTheme', () => {
    window.localStorage.setItem('ni_theme_mode', 'dark');
    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByTestId('toggle')).toHaveTextContent('dark');

    fireEvent.click(screen.getByTestId('set-dark'));
    expect(screen.getByTestId('is-dark')).toHaveTextContent('true');
  });
});

describe('ThemeToggle', () => {
  it('exposes aria-pressed and an accessible label that flip on click', () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const button = screen.getByRole('button', { name: 'Ativar modo escuro' });
    expect(button).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(button);
    expect(screen.getByRole('button', { name: 'Ativar modo claro' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ativar modo claro' }));
    expect(screen.getByRole('button', { name: 'Ativar modo escuro' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('respects useReducedMotion with an instant swap', () => {
    reducedMotionState.value = true;
    const { container } = render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    expect(container.querySelector('.theme-toggle-btn')).toHaveAttribute(
      'data-reduced-motion',
      'true',
    );
  });

  it('sits immediately to the left of the senior toggle in the header', () => {
    const { container } = render(
      <SiteHeader
        onOpenCheckout={vi.fn()}
        seniorMode={false}
        highContrastLight={false}
        onToggleSeniorMode={vi.fn()}
        onToggleHighContrastLight={vi.fn()}
      />,
    );

    const actions = container.querySelector('.site-header__actions');
    expect(actions?.children[0]).toHaveClass('theme-toggle-btn');
    expect(actions?.children[1]).toHaveClass('senior-toggle-btn');
  });
});
