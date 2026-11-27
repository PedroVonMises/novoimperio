import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useDialogFocusTrap } from '../src/hooks/useDialogFocusTrap';

function FocusTrapHarness({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose?: () => void;
}) {
  const ref = useDialogFocusTrap(isOpen, onClose ?? (() => {}));
  return (
    <div ref={ref}>
      <button data-testid="focus-first">Primeiro</button>
      <input data-testid="focus-middle" />
      <button data-testid="focus-last">Último</button>
    </div>
  );
}

beforeEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('useDialogFocusTrap (armadilha de foco dos modais)', () => {
  it('foca o primeiro elemento focável ao abrir o diálogo', () => {
    render(<FocusTrapHarness isOpen />);
    expect(screen.getByTestId('focus-first')).toBe(document.activeElement);
  });

  it('não rouba o foco nem fecha quando está fechado', () => {
    const onClose = vi.fn();
    const { container } = render(<FocusTrapHarness isOpen={false} onClose={onClose} />);
    const first = container.querySelector('[data-testid="focus-first"]') as HTMLElement;
    first.focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(first);
  });

  it('fecha o diálogo ao pressionar Escape', () => {
    const onClose = vi.fn();
    render(<FocusTrapHarness isOpen onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('cicla o Tab do último elemento de volta ao primeiro', () => {
    render(<FocusTrapHarness isOpen />);
    const last = screen.getByTestId('focus-last');
    const first = screen.getByTestId('focus-first');
    fireEvent.focus(last);
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(first);
  });

  it('cicla o Shift+Tab do primeiro elemento para o último', () => {
    render(<FocusTrapHarness isOpen />);
    const first = screen.getByTestId('focus-first');
    const last = screen.getByTestId('focus-last');
    fireEvent.focus(first);
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(last);
  });

  it('mantém o foco no campo atual quando a referência de onClose muda com o diálogo aberto e usa o callback mais recente no Escape', () => {
    const firstOnClose = vi.fn();
    const updatedOnClose = vi.fn();
    const { rerender } = render(<FocusTrapHarness isOpen onClose={firstOnClose} />);

    const middle = screen.getByTestId('focus-middle');
    middle.focus();
    expect(document.activeElement).toBe(middle);

    rerender(<FocusTrapHarness isOpen onClose={updatedOnClose} />);
    expect(document.activeElement).toBe(middle);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(firstOnClose).not.toHaveBeenCalled();
    expect(updatedOnClose).toHaveBeenCalledTimes(1);
  });
});
