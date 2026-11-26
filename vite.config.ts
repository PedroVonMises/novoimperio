import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    assetsInlineLimit: 4096,
    rollupOptions: {
      output: {
        // Chunks estáveis por biblioteca para cache de longa duração do navegador.
        // O próprio app (src/) fica no chunk principal da entry.
        manualChunks: {
          vendor: ['react', 'react-dom', 'lucide-react', 'motion'],
          libs: ['canvas-confetti', 'qrcode', '@formkit/auto-animate'],
        },
      },
    },
  },
});
