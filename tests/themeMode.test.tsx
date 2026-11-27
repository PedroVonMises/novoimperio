import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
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

type ThemeListener = (event: { matches: boolean }) => void;
let darkDeviceMatches = false;
let themeListeners: ThemeListener[] = [];

function changeDeviceTheme(matches: boolean) {
  darkDeviceMatches = matches;
  act(() => {
    themeListeners.forEach((listener) => listener({ matches }));
  });
}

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
  darkDeviceMatches = false;
  themeListeners = [];
  delete document.documentElement.dataset.theme;
  delete document.documentElement.dataset.senior;

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches: query === '(prefers-color-scheme: dark)' ? darkDeviceMatches : false,
      media: query,
      onchange: null,
      addEventListener: (_type: string, listener: ThemeListener) => {
        themeListeners.push(listener);
      },
      removeEventListener: (_type: string, listener: ThemeListener) => {
        themeListeners = themeListeners.filter((item) => item !== listener);
      },
      addListener: (listener: ThemeListener) => {
        themeListeners.push(listener);
      },
      removeListener: (listener: ThemeListener) => {
        themeListeners = themeListeners.filter((item) => item !== listener);
      },
      dispatchEvent: () => true,
    }),
  });

  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = '#FFFFFF';
});

describe('useThemeMode / ThemeProvider', () => {
  it('starts light on a light device with no saved preference and does not write localStorage', () => {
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
    expect(window.localStorage.getItem('ni_theme_mode')).toBeNull();
  });

  it('starts dark on a dark device with no saved preference', () => {
    darkDeviceMatches = true;
    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('toggle')).toHaveTextContent('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute(
      'content',
      '#121212',
    );
    expect(window.localStorage.getItem('ni_theme_mode')).toBeNull();
  });

  it('follows live device changes while no manual override exists', () => {
    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );

    changeDeviceTheme(true);
    expect(screen.getByTestId('toggle')).toHaveTextContent('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem('ni_theme_mode')).toBeNull();

    changeDeviceTheme(false);
    expect(screen.getByTestId('toggle')).toHaveTextContent('light');
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('persists on toggle and ignores later device changes', () => {
    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByTestId('toggle'));
    expect(window.localStorage.getItem('ni_theme_mode')).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');

    changeDeviceTheme(false);
    expect(screen.getByTestId('toggle')).toHaveTextContent('dark');
  });

  it('saved light beats a dark device and saved dark beats a light device', () => {
    window.localStorage.setItem('ni_theme_mode', 'light');
    darkDeviceMatches = true;
    const light = render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('toggle')).toHaveTextContent('light');
    light.unmount();

    window.localStorage.clear();
    window.localStorage.setItem('ni_theme_mode', 'dark');
    darkDeviceMatches = false;
    render(
      <ThemeProvider>
        <ThemeHarness />
      </ThemeProvider>,
    );
    expect(screen.getByTestId('toggle')).toHaveTextContent('dark');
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
    expect(window.localStorage.getItem('ni_theme_mode')).toBe('dark');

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
