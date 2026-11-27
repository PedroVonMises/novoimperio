import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { useSeniorMode } from '../src/hooks/useSeniorMode';

function SeniorHarness() {
  const {
    seniorMode,
    highContrastLight,
    toggleSeniorMode,
    toggleHighContrastLight,
  } = useSeniorMode();
  return (
    <>
      <button data-testid="toggle-senior" onClick={toggleSeniorMode}>
        {seniorMode ? 'Desativar Sênior' : 'Ativar Sênior'}
      </button>
      <button data-testid="toggle-light" onClick={toggleHighContrastLight}>
        {highContrastLight ? 'Desativar Alto Contraste' : 'Ativar Alto Contraste'}
      </button>
    </>
  );
}

beforeEach(() => {
  document.body.innerHTML = '';
  window.localStorage.clear();
});

describe('useSeniorMode (modo sênior da escola)', () => {
  it('ativa o modo sênior, altera dataset e persiste no localStorage', () => {
    render(<SeniorHarness />);
    expect(document.documentElement.dataset.senior).toBeUndefined();
    expect(window.localStorage.getItem('ni_senior_mode')).toBe('false');

    fireEvent.click(screen.getByTestId('toggle-senior'));
    expect(document.documentElement.dataset.senior).toBe('true');
    expect(window.localStorage.getItem('ni_senior_mode')).toBe('true');

    fireEvent.click(screen.getByTestId('toggle-senior'));
    expect(document.documentElement.dataset.senior).toBeUndefined();
    expect(window.localStorage.getItem('ni_senior_mode')).toBe('false');
  });

  it('ativa o fundo claro de alto contraste independentemente do modo sênior', () => {
    render(<SeniorHarness />);
    expect(document.documentElement.dataset.seniorLight).toBeUndefined();

    fireEvent.click(screen.getByTestId('toggle-light'));
    expect(document.documentElement.dataset.seniorLight).toBe('true');
    expect(window.localStorage.getItem('ni_senior_light')).toBe('true');
  });

  it('restaura o modo sênior salvo ao re-montar', () => {
    window.localStorage.setItem('ni_senior_mode', 'true');
    window.localStorage.setItem('ni_senior_light', 'true');
    render(<SeniorHarness />);
    expect(document.documentElement.dataset.senior).toBe('true');
    expect(document.documentElement.dataset.seniorLight).toBe('true');
  });

  it('desativar o modo sênior limpa também o fundo claro de alto contraste (data-senior-light e localStorage)', () => {
    render(<SeniorHarness />);
    fireEvent.click(screen.getByTestId('toggle-senior'));
    fireEvent.click(screen.getByTestId('toggle-light'));
    expect(document.documentElement.dataset.senior).toBe('true');
    expect(document.documentElement.dataset.seniorLight).toBe('true');
    expect(window.localStorage.getItem('ni_senior_light')).toBe('true');

    fireEvent.click(screen.getByTestId('toggle-senior'));
    expect(document.documentElement.dataset.senior).toBeUndefined();
    expect(document.documentElement.dataset.seniorLight).toBeUndefined();
    expect(window.localStorage.getItem('ni_senior_mode')).toBe('false');
    expect(window.localStorage.getItem('ni_senior_light')).toBe('false');
  });
});
