import { describe, expect, it, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import '@testing-library/jest-dom';
import { waitFor } from '@testing-library/dom';
import { ProtocolQr } from '../src/components/ui/ProtocolQr';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('ProtocolQr (código QR escaneável do protocolo)', () => {
  it('renderiza um SVG de QR code com o viewBox padrão para um protocolo NI2027-....', async () => {
    render(<ProtocolQr value="NI2027-1234" />);

    await waitFor(() => expect(document.querySelector('svg')).not.toBeNull());
    const svg = document.querySelector('svg')!;
    expect(svg).toHaveAttribute('viewBox', '0 0 21 21');
    expect(svg.innerHTML).toContain('path');
  });

  it('não quebra ao renderizar com valor vazio enquanto o QR é gerado', () => {
    render(<ProtocolQr value="" />);
    expect(document.querySelector('svg')).toBeNull();
  });
});
