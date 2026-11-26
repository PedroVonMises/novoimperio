import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import '@testing-library/jest-dom';
import { FestiveMarquee } from '../src/components/ui/MotionPrimitives';

const CANONICAL_PHRASES = [
  'O IMPÉRIO DA ARTE DESCE O MORRO',
  '70 ANOS DE NOVO IMPÉRIO',
  '7× CAMPEÃ DO GRUPO ESPECIAL',
  'ORQUESTRA CAPIXABA DE PERCUSSÃO',
  'CARATOÍRA, VITÓRIA',
] as const;

describe('FestiveMarquee (faixa animada horária)', () => {
  it('renderiza as 5 frases canônicas na ordem exata na sequência principal', () => {
    const { container } = render(<FestiveMarquee />);
    const primaryGroup = container.querySelector('.festive-marquee__group:not([aria-hidden="true"])');
    expect(primaryGroup).not.toBeNull();

    const texts = Array.from(primaryGroup!.querySelectorAll('.festive-marquee__item > span:first-child')).map(
      (node) => node.textContent,
    );
    expect(texts).toEqual(CANONICAL_PHRASES);
  });

  it('renderiza exatamente 1 lista principal e 3 listas duplicadas com aria-hidden="true" (total 4)', () => {
    const { container } = render(<FestiveMarquee />);
    const allGroups = container.querySelectorAll('.festive-marquee__group');
    const primaryGroups = container.querySelectorAll('.festive-marquee__group:not([aria-hidden="true"])');
    const duplicateGroups = container.querySelectorAll('.festive-marquee__group[aria-hidden="true"]');

    expect(allGroups).toHaveLength(4);
    expect(primaryGroups).toHaveLength(1);
    expect(duplicateGroups).toHaveLength(3);
  });

  it('não tem botão de pausa nem atributo data-paused', () => {
    const { container } = render(<FestiveMarquee />);
    const region = container.querySelector('.festive-marquee');

    expect(region).toHaveAttribute('role', 'region');
    expect(region).not.toHaveAttribute('data-paused');
    expect(region).not.toHaveAttribute('data-polarity');
    expect(region).toHaveAttribute('aria-label', 'Destaques dos 70 anos da Novo Império');
    expect(container.querySelector('.festive-marquee__pause')).toBeNull();
  });

  it('renderiza 20 estrelas com exatamente 10 rosas e 10 azuis em alternância estrita', () => {
    const { container } = render(<FestiveMarquee />);
    const stars = container.querySelectorAll('.festive-marquee__star');

    expect(stars).toHaveLength(20);
    expect(container.querySelectorAll('.festive-marquee__star--rose')).toHaveLength(10);
    expect(container.querySelectorAll('.festive-marquee__star--cerulean')).toHaveLength(10);

    const accents = Array.from(stars).map((star) =>
      star.classList.contains('festive-marquee__star--rose') ? 'rose' : 'cerulean',
    );
    const expected = Array.from({ length: 20 }, (_, i) => {
      const groupIndex = Math.floor(i / CANONICAL_PHRASES.length);
      const idx = i % CANONICAL_PHRASES.length;
      return (groupIndex * CANONICAL_PHRASES.length + idx) % 2 === 1
        ? 'rose'
        : 'cerulean';
    });
    expect(accents).toEqual(expected);

    stars.forEach((star) => {
      expect(star).toHaveAttribute('aria-hidden', 'true');
    });

    const groups = container.querySelectorAll('.festive-marquee__group');
    const lastOfFirst = groups[0].querySelectorAll('.festive-marquee__star')[4];
    const firstOfSecond = groups[1].querySelectorAll('.festive-marquee__star')[0];
    expect(lastOfFirst?.className).not.toBe(firstOfSecond?.className);
  });
});
