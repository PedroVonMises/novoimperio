/**
 * Código QR de verdade (escaneável por qualquer app de câmera/carteira),
 * gerado com a biblioteca `qrcode` (padrão ISO/IEC 18004).
 *
 * Substitui os padrões "desenhados à mão" (hash aleatório sem dados) que
 * existiam no comprovante de retirada e na prévia Pix do modo demo.
 */

import * as QRCode from 'qrcode';

export interface QrCodeRenderOptions {
  margin?: number;
  sizePx?: number;
  darkColor?: string;
  lightColor?: string;
}

const DEFAULTS: Required<QrCodeRenderOptions> = {
  margin: 0,
  sizePx: 156,
  darkColor: '#121212',
  lightColor: '#FFFFFF',
};

/**
 * Renderiza um código QR em markup SVG pronto para injetar no DOM.
 * Resolve após o SVG estar pronto (gera fora da síncrona para não travar a renderização).
 */
export async function qrCodeSvg(
  text: string,
  opts: QrCodeRenderOptions = {},
): Promise<string> {
  const { margin, sizePx, darkColor, lightColor } = { ...DEFAULTS, ...opts };
  return QRCode.toString(text, {
    type: 'svg',
    margin,
    width: sizePx,
    color: { dark: darkColor, light: lightColor },
  });
}
