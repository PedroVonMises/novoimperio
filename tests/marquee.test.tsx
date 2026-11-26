import { describe, expect, it } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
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

  it('não aplica a classe --rose em nenhuma estrela separadora ✦', () => {
    const { container } = render(<FestiveMarquee />);
    const stars = container.querySelectorAll('.festive-marquee__star');
    expect(stars).toHaveLength(20);
    expect(container.querySelectorAll('[class*="--rose"]')).toHaveLength(0);
    stars.forEach((star) => {
      expect(star).toHaveAttribute('aria-hidden', 'true');
      expect(star.className).toBe('festive-marquee__star');
    });
  });

  it('alterna aria-pressed, data-paused e aria-label ao clicar no botão de pausa', () => {
    const { container } = render(<FestiveMarquee />);
    const region = container.querySelector('.festive-marquee');
    const button = container.querySelector('.festive-marquee__pause');

    expect(region).toHaveAttribute('role', 'region');
    expect(region).toHaveAttribute('data-polarity', 'dark');
    expect(region).toHaveAttribute('data-paused', 'false');
    expect(region).toHaveAttribute('aria-label', 'Destaques dos 70 anos da Novo Império');

    expect(button).not.toBeNull();
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveAttribute('aria-label', 'Pausar movimento da faixa');

    fireEvent.click(button!);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button).toHaveAttribute('aria-label', 'Retomar movimento da faixa');
    expect(region).toHaveAttribute('data-paused', 'true');

    fireEvent.click(button!);
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button).toHaveAttribute('aria-label', 'Pausar movimento da faixa');
    expect(region).toHaveAttribute('data-paused', 'false');
  });
});
