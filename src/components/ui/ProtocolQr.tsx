import { useEffect, useState } from 'react';
import * as QRCode from 'qrcode';
import { qrCodeSvg } from '../../utils/qrcode';

interface ProtocolQrProps {
  /** Texto a ser codificado no QR (ex.: protocolo NI2027-1234). */
  value: string;
  /** Tamanho em px do SVG gerado. */
  sizePx?: number;
  /** Margem em módulos ao redor do QR. */
  margin?: number;
}

/**
 * Renderiza um código QR escaneável de um protocolo/texto.
 * Carrega o SVG de forma assíncrona; enquanto não está pronto, não renderiza nada visível.
 */
export function ProtocolQr({ value, sizePx = 156, margin = 0 }: ProtocolQrProps) {
  const [svg, setSvg] = useState<string | null>(null);

  useEffect(() => {
    if (!value.trim()) {
      setSvg(null);
      return;
    }

    let cancelled = false;
    qrCodeSvg(value, { sizePx, margin })
      .then((markup) => {
        if (!cancelled) {
          setSvg(markup);
        }
      })
      // QR de protocolo curto (NI2027-XXXX) sempre cabe na versão 1; falha apenas em erro de uso.
      .catch((err) => {
        if (!cancelled) {
          console.error('Falha ao gerar código QR:', err);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [value, sizePx, margin]);

  // eslint-disable-next-line no-empty
  if (!svg) return null;

  return (
    <span
      style={{ display: 'inline-block', lineHeight: 0 }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

// Mantido para compatibilidade com imports diretos da biblioteca em outros módulos.
export { QRCode };
