import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useRef, useState } from 'react';
import { CostumeLightbox } from '../src/components/flows/CostumeLightbox';
import type { GalleryInspectItem } from '../src/components/sections/Enredo2027Section';

const ITEMS: readonly GalleryInspectItem[] = [
  {
    id: 'ala-01',
    code: 'ALA 01 · COMUNIDADE',
    title: 'Grafite do Morro - R$150,00',
    subtitle: 'Setor 02 · A Arte das Escadarias',
    image: '/assets/cinema/ala-morro-grafite.webp',
    description: 'Descrição da ala. Acabamento: materiais.',
    detailNote: 'Guia de tamanhos.',
    alaId: 'grafite-do-morro',
  },
  {
    id: 'ala-03',
    code: 'ALA 03 · TRADICIONAIS',
    title: 'Baianas - Guardiãs da Arte - R$120,00',
    subtitle: 'Setor 01 · Raízes da Vila Rubim a Caratoíra',
    image: '/assets/cinema/ala-baianas-atelier.webp',
    description: 'Descrição da ala. Acabamento: materiais.',
    detailNote: 'Ajuste sob medida na quadra.',
    documentaryImage: '/assets/official/quadra-doc-imperial.webp',
  },
];

describe('CostumeLightbox (galeria de inspeção das fantasias)', () => {
  it('renderiza a imagem em destaque do item atual e fecha ao clicar em Fechar', () => {
    const onClose = vi.fn();
    const onChangeIndex = vi.fn();
    render(
      <CostumeLightbox
        items={ITEMS}
        currentIndex={0}
        onChangeIndex={onChangeIndex}
        onClose={onClose}
        onReserveAla={vi.fn()}
      />,
    );

    expect(screen.getByAltText('Grafite do Morro - R$150,00')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Fechar galeria/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Fechar galeria/ }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('navega entre os itens com as setas do teclado (estado controlado)', async () => {
    function NavHarness({ startIndex }: { startIndex: number }) {
      const [index, setIndex] = useState(startIndex);
      const calls = useRef<number[]>([]);
      const onChangeIndex = (next: number) => {
        calls.current.push(next);
        setIndex(next);
      };
      return (
        <>
          <CostumeLightbox
            items={ITEMS}
            currentIndex={index}
            onChangeIndex={onChangeIndex}
            onClose={vi.fn()}
            onReserveAla={vi.fn()}
          />
          <button data-testid="calls">{calls.current.join(',')}</button>
        </>
      );
    }
    render(<NavHarness startIndex={0} />);

    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(screen.getByTestId('calls').textContent).toBe('1');
    fireEvent.keyDown(document, { key: 'ArrowLeft' });
    expect(screen.getByTestId('calls').textContent).toBe('1,0');
  });

  it('alterna entre protótipo de estúdio e registro real da quadra quando há foto documental', () => {
    render(
      <CostumeLightbox
        items={ITEMS}
        currentIndex={1}
        onChangeIndex={vi.fn()}
        onClose={vi.fn()}
        onReserveAla={vi.fn()}
      />,
    );

    const quadraTab = screen.getByRole('tab', { name: /Registro Real na Quadra/ });
    expect(quadraTab).toBeInTheDocument();
    fireEvent.click(quadraTab);
    expect(screen.getByAltText(/Registro Real/)).toBeInTheDocument();
    const studioTab = screen.getByRole('tab', { name: /Protótipo de Estúdio/ });
    fireEvent.click(studioTab);
    expect(screen.getByAltText('Baianas - Guardiãs da Arte - R$120,00')).toBeInTheDocument();
  });
});
