import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'jsdom',
    globals: true,
    // Testes que montam o site inteiro passam de 5 s quando a máquina está ocupada.
    testTimeout: 15_000,
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
