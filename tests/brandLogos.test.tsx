import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { BrandCrest } from '../src/components/ui/BrandCrest';
import { SiteHeader } from '../src/components/layout/SiteHeader';
import { SiteFooter } from '../src/components/layout/SiteFooter';
import { ThemeProvider } from '../src/hooks/useThemeMode';

beforeEach(() => {
  window.localStorage.clear();
});

describe('BrandCrest, SiteHeader e SiteFooter (logos 5:4)', () => {
  it('renderiza BrandCrest na variante header com dimensões 85x68 e classe brand-crest-img--header', () => {
    render(<BrandCrest variant="header" polarity="dark" />);
    const img = screen.getByRole('img', { name: /Novo Império/i });
    expect(img).toHaveAttribute('width', '85');
    expect(img).toHaveAttribute('height', '68');
    expect(img).toHaveClass('brand-crest-img', 'brand-crest-img--header', 'brand-crest-img--dark');
  });

  it('renderiza BrandCrest na variante compact com dimensões 70x56 e classe brand-crest-img--compact', () => {
    render(<BrandCrest variant="compact" polarity="light" />);
    const img = screen.getByRole('img', { name: /Novo Império/i });
    expect(img).toHaveAttribute('width', '70');
    expect(img).toHaveAttribute('height', '56');
    expect(img).toHaveClass('brand-crest-img', 'brand-crest-img--compact');
    expect(img).not.toHaveClass('brand-crest-img--dark');
  });

  it('renderiza BrandCrest na variante default com dimensões 100x80 e classe brand-crest-img--default', () => {
    render(<BrandCrest />);
    const img = screen.getByRole('img', { name: /Novo Império/i });
    expect(img).toHaveAttribute('width', '100');
    expect(img).toHaveAttribute('height', '80');
    expect(img).toHaveClass('brand-crest-img', 'brand-crest-img--default', 'brand-crest-img--dark');
  });

  it('renderiza SiteHeader com .site-header__brand contendo .brand-crest-img--header na barra principal', () => {
    const { container } = render(
      <SiteHeader
        onOpenCheckout={vi.fn()}
        seniorMode={false}
        highContrastLight={false}
        onToggleSeniorMode={vi.fn()}
        onToggleHighContrastLight={vi.fn()}
      />,
    );
    const brandLink = container.querySelector('header.site-header .site-header__brand');
    expect(brandLink).toBeInTheDocument();

    const headerLogo = brandLink?.querySelector('.brand-crest-img--header');
    expect(headerLogo).toBeInTheDocument();
    expect(headerLogo).toHaveAttribute('width', '85');
    expect(headerLogo).toHaveAttribute('height', '68');
  });

  it('renderiza SiteFooter com .site-footer__watermark acessível e proporção 600x480', () => {
    const { container } = render(
      <SiteFooter onOpenRegistration={vi.fn()} onScrollToVisitForm={vi.fn()} />,
    );
    const watermark = container.querySelector('img.site-footer__watermark');
    expect(watermark).toBeInTheDocument();
    expect(watermark).toHaveAttribute('alt', '');
    expect(watermark).toHaveAttribute('aria-hidden', 'true');
    expect(watermark).toHaveAttribute('width', '600');
    expect(watermark).toHaveAttribute('height', '480');
  });

  it('renderiza header e footer com polaridade clara por padrão', () => {
    const { container } = render(
      <>
        <SiteHeader
          onOpenCheckout={vi.fn()}
          seniorMode={false}
          highContrastLight={false}
          onToggleSeniorMode={vi.fn()}
          onToggleHighContrastLight={vi.fn()}
        />
        <SiteFooter onOpenRegistration={vi.fn()} onScrollToVisitForm={vi.fn()} />
      </>,
    );
    expect(container.querySelector('header.site-header')).toHaveAttribute(
      'data-polarity',
      'light',
    );
    expect(container.querySelector('footer.site-footer')).toHaveAttribute(
      'data-polarity',
      'light',
    );
    expect(
      container.querySelector('header.site-header .brand-crest-img--header'),
    ).not.toHaveClass('brand-crest-img--dark');
  });

  it('header e footer seguem o tema escuro persistido', () => {
    window.localStorage.setItem('ni_theme_mode', 'dark');
    const { container } = render(
      <ThemeProvider>
        <SiteHeader
          onOpenCheckout={vi.fn()}
          seniorMode={false}
          highContrastLight={false}
          onToggleSeniorMode={vi.fn()}
          onToggleHighContrastLight={vi.fn()}
        />
        <SiteFooter onOpenRegistration={vi.fn()} onScrollToVisitForm={vi.fn()} />
      </ThemeProvider>,
    );
    expect(container.querySelector('header.site-header')).toHaveAttribute(
      'data-polarity',
      'dark',
    );
    expect(container.querySelector('footer.site-footer')).toHaveAttribute(
      'data-polarity',
      'dark',
    );
    expect(
      container.querySelector('header.site-header .brand-crest-img--header'),
    ).toHaveClass('brand-crest-img--dark');
  });
});
