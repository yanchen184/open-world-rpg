import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: { target: 'es2022', assetsInlineLimit: 0, sourcemap: false },
  server: { port: 4519, strictPort: true },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
