declare module 'qrcode' {
  interface QrCodeOptions {
    type?: 'svg' | 'terminal' | 'utf8';
    margin?: number;
    width?: number;
    color?: { dark?: string; light?: string };
  }

  interface QrCodeModule {
    (text: string, opts?: QrCodeOptions): string;
    toString(text: string, opts?: QrCodeOptions): Promise<string>;
  }

  declare const qrcode: QrCodeModule;
  export = qrcode;
}
