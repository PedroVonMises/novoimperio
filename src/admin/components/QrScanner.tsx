import { useEffect, useRef, useState } from 'react';

interface QrScannerProps {
  onRead: (text: string) => void;
}

const SCAN_INTERVAL_MS = 200;
const MAX_FRAME_WIDTH = 640;

/** Lê QR pela câmera traseira. O leitor só é baixado quando a pessoa abre a câmera. */
export function QrScanner({ onRead }: QrScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onReadRef = useRef(onRead);
  onReadRef.current = onRead;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;

    const start = async (): Promise<void> => {
      try {
        if (!navigator.mediaDevices) throw new Error('sem câmera');
        const [{ default: jsQR }, media] = await Promise.all([
          import('jsqr'),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }),
        ]);
        stream = media;
        const video = videoRef.current;
        if (stopped || !video) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        video.srcObject = media;
        await video.play();

        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d', { willReadFrequently: true });
        timer = window.setInterval(() => {
          if (!context || video.videoWidth === 0) return;
          const scale = Math.min(1, MAX_FRAME_WIDTH / video.videoWidth);
          canvas.width = Math.round(video.videoWidth * scale);
          canvas.height = Math.round(video.videoHeight * scale);
          context.drawImage(video, 0, 0, canvas.width, canvas.height);
          const frame = context.getImageData(0, 0, canvas.width, canvas.height);
          const text = jsQR(frame.data, frame.width, frame.height)?.data.trim();
          if (!text) return;
          window.clearInterval(timer);
          onReadRef.current(text);
        }, SCAN_INTERVAL_MS);
      } catch {
        if (!stopped) {
          setError('Não foi possível abrir a câmera. Libere o acesso no navegador ou digite o protocolo.');
        }
      }
    };
    void start();

    return () => {
      stopped = true;
      window.clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  if (error) {
    return (
      <p className="admin-alert admin-alert--warning" role="alert">
        {error}
      </p>
    );
  }
  return (
    <video
      ref={videoRef}
      className="admin-qr-video"
      aria-label="Imagem da câmera: aponte para o QR do comprovante"
      muted
      playsInline
    />
  );
}
