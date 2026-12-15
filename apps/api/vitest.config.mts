import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      // Los tests usan el código fuente de shared: no hace falta compilarlo antes.
      '@estudioya/shared': fileURLToPath(
        new URL('../../packages/shared/src/index.ts', import.meta.url),
      ),
    },
  },
  test: {
    include: ['src/**/*.spec.ts'],
    // argon2 tarda unas decenas de ms por hash: margen para máquinas lentas del CI.
    testTimeout: 15_000,
  },
});
