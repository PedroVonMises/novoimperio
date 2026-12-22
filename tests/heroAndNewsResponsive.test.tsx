import { statSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import '@testing-library/jest-dom';
import { HeroSection } from '../src/components/sections/HeroSection';
import { EditorialNewsSection } from '../src/components/sections/EditorialNewsSection';
import { ACTIVE_ALAS_2027 } from '../src/data/alas';
import { EDITORIAL_HIGHLIGHTS } from '../src/data/news';

vi.mock('motion/react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('motion/react')>();
  return {
    ...actual,
    useReducedMotion: () => false,
  };
});

describe('Responsive Images (HeroSection & EditorialNewsSection)', () => {
  it('HeroSection renders responsive hero image with srcSet, sizes and high fetchPriority', () => {
    const { container } = render(<HeroSection onOpenRegistration={vi.fn()} />);
    const heroImg = container.querySelector<HTMLImageElement>('.hero__media img');
    expect(heroImg).not.toBeNull();
    expect(heroImg?.getAttribute('src')).toBe('/assets/cinema/hero-v2.webp');
    expect(heroImg?.getAttribute('srcset')).toBe(
      '/assets/cinema/hero-v2-sm.webp 768w, /assets/cinema/hero-v2.webp 1122w',
    );
    expect(heroImg?.getAttribute('sizes')).toBe('100vw');
    expect(heroImg?.getAttribute('fetchpriority')).toBe('high');
  });

  it('EditorialNewsSection renders responsive image for all 3 highlight cards', () => {
    const { container } = render(<EditorialNewsSection onSelectArticle={vi.fn()} />);
    const cardImgs = container.querySelectorAll<HTMLImageElement>('.news-card__bg img');
    expect(cardImgs.length).toBeGreaterThanOrEqual(3);

    EDITORIAL_HIGHLIGHTS.slice(0, 3).forEach((highlight, idx) => {
      const img = cardImgs[idx];
      expect(img).toBeDefined();
      expect(img.getAttribute('src')).toBe(highlight.image);
      expect(img.getAttribute('srcset')).toBe(
        `${highlight.imageSm} 640w, ${highlight.image} 1200w`,
      );
      expect(img.getAttribute('sizes')).toBe('(max-width: 767px) 100vw, 33vw');
      expect(img.getAttribute('loading')).toBe('lazy');
      expect(img.getAttribute('decoding')).toBe('async');
    });
  });

  it('serves every ala and news image as an existing WebP of at most 250 KB', () => {
    const alaImages = ACTIVE_ALAS_2027.flatMap((ala) => [
      ala.image,
      ...(ala.gallery ?? []).map((photo) => photo.src),
    ]);
    const paths = [
      ...alaImages.flatMap((src) => [src, src.replace('.webp', '-sm.webp')]),
      ...EDITORIAL_HIGHLIGHTS.flatMap((item) => [item.image, item.imageSm]),
    ];

    expect(EDITORIAL_HIGHLIGHTS.length).toBeGreaterThanOrEqual(6);
    for (const path of paths) {
      expect(path).toMatch(/\.webp$/);
      expect(statSync(`public${path}`).size, path).toBeLessThanOrEqual(250_000);
    }
    for (const item of EDITORIAL_HIGHLIGHTS) {
      expect(item.imageSm).not.toBe(item.image);
    }
  });
});
